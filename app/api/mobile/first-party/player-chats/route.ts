import { accountClient,accountResponse,readAccountJson,verifiedAccount } from '@/lib/mobile-account-auth'
import {
  playerChatAction,playerChatReadParams,readPlayerChatInbox,readPlayerChatInvitation,readPlayerChatRematch,readPlayerChatRoom,type PlayerChatAction,
} from '@/lib/player-chats-contract'
import { teamChatMessageId } from '@/lib/team-chat-cursor'
import {partnerTimesHeader,readPartnerTimes} from '@/lib/partner-times'
import {isScoreCheckState,scoreCheckPrefix} from '@/lib/captain-score-check'
import { updateTimestamp } from '@/lib/native-updates-contract'
import { loadTeamLogoUrls } from '@/lib/team-branding-storage'
import { chatIconModeHeader, chatIconModePresets } from '@/lib/chat-icon-presets'
import { chatHitChangesHeader, chatHitsHeader, readChatHit } from '@/lib/chat-hit-contract'
import { hittingPlanStart } from '@/lib/hitting-plan'
import { listedHittingClub } from '@/lib/hitting-clubs'
import {partnerPracticeHeader,partnerFormatsHeader,partnerSkill,partnerTarget,readPartnerOffer,readPartnerSessions} from '@/lib/partner-practice'
import { exhibitionHeader,exhibitionScore } from '@/lib/chat-exhibition'
import {weeklyPracticeHeader} from '@/lib/group-practice-contract'
import { after } from 'next/server'
import { nativeHitPushConfigured,sendDueNativeHitPush,sendDueGroupPracticePush } from '@/lib/native-hit-push'

export const runtime = 'nodejs'
export const maxDuration = 30

const json = (body: object,status = 200) => accountResponse({releaseScope:'first-party',...body},status,{
  'Referrer-Policy':'no-referrer',
})
const failure = (message: string,status: number) => json({ok:false,message},status)
const errors = {
  forbidden:[403,'This chat or player is unavailable.'],
  invalid:[400,'Check the chat details.'],
  full:[409,'This list, group, or invite account limit has been reached.'],
  capacity:[409,'Keep enough spots for everyone who has joined.'],
  stale:[409,'The practice changed. Refresh the group and try again.'],
  hit_stale:[409,'The hitting plan changed. Review the latest plan.'],
  shared_time_changed:[409,'This time is no longer shared. Compare again in Contacts.'],
  hit_unchanged:[400,'Choose a different time or club.'],
  unavailable:[404,'This invite is unavailable. Ask for a fresh link.'],
  cooldown:[429,'Wait 24 hours between invitation links for this player.'],
} as const
const service = () => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!key) throw Error('Chat unavailable')
  return accountClient(key)
}

// One scoped check after a spot can open. Timed handoffs and retries use
// the existing reminder job, with the same per-device receipts.
function checkPracticeOffers(practice:string) {
  after(async()=>{
    try { await sendDueGroupPracticePush(service(),practice) }
    catch { console.warn('Practice offer delivery will retry') }
  })
}

export async function GET(request: Request) {
  const account = await verifiedAccount(request)
  if (!account) return failure('Sign in and confirm your email to open Chats.',401)
  let selection: ReturnType<typeof playerChatReadParams>
  try { selection = playerChatReadParams(new URL(request.url).searchParams) }
  catch { return failure('Choose a chat.',400) }
  try {
    const owner = account.user.id
    const {room,before,rematch} = selection
    const db = service()
    const presetsOnly = request.headers.get(chatIconModeHeader) === chatIconModePresets
    if (rematch) {
      const {data,error} = await db.rpc('native_chat_hit_rematch',{p_owner:owner,p_hit:rematch}).retry(false)
      if (error) throw Error()
      if (!data) return failure('This hitting partner is no longer available in Chats.',404)
      return json({ok:true,owner,rematch:readPlayerChatRematch(data)})
    }
    const withMatches=room&&!before&&request.headers.get(exhibitionHeader)==='1'
    const lookup=withMatches?'native_chat_with_exhibitions':room?'native_player_chat_room_with_practice':'native_player_chats_read'
    const args={
      p_owner:owner,p_room:room,p_before_at:before?.createdAt??null,p_before_id:before?.id??null,
    }
    const extended=!room&&request.headers.get('X-TiQ-Connections')==='1'
    const matching=extended&&request.headers.get(partnerTimesHeader)==='1'
    let response=extended
      ? await db.rpc(matching?'native_partner_times':'native_player_connections',{p_owner:owner,p_action:'inbox'}).retry(false)
      : withMatches&&request.headers.get(weeklyPracticeHeader)==='1'
      ? await db.rpc('native_chat_with_practice_dates',{p_owner:owner,p_room:room}).retry(false)
      : await db.rpc(lookup,args).retry(false)
    // Keep conversations available if the schema cache is behind the client.
    if(matching&&response.error?.code==='PGRST202'){
      response=await db.rpc('native_player_connections',{p_owner:owner,p_action:'inbox'}).retry(false)
    }
    if(withMatches&&request.headers.get(weeklyPracticeHeader)==='1'&&response.error?.code==='PGRST202'){
      response=await db.rpc(lookup,args).retry(false)
    }
    const {data,error}=withMatches&&response.error?.code==='PGRST202'
      ? await db.rpc('native_player_chat_room_with_practice',args).retry(false)
      : extended && response.error?.code==='PGRST202' ? await db.rpc(lookup,args).retry(false) : response
    if (error) throw Error()
    if (data?.code === 'forbidden') return failure(errors.forbidden[1],errors.forbidden[0])
    if (data?.code !== 'ok') throw Error()
    if (room) {
      const selected = readPlayerChatRoom(data.room,room)
      if (selected.group) {
        const logos = await loadTeamLogoUrls(db, [selected.id], 'player_group', presetsOnly).catch(()=>new Map<string,string>())
        return json({ok:true,owner,room:{...selected,logo:logos.get(selected.id)}})
      }
      // Scope this additional lookup to clients that can display the card.
      const wantsChanges = request.headers.get(chatHitChangesHeader)==='1'
      if (!before && wantsChanges) {
        const withPartner=request.headers.get(partnerPracticeHeader)==='1'
        const expanded=request.headers.get(partnerFormatsHeader)==='1'
        const params={p_owner:owner,p_room:room}
        let state = await db.rpc(withPartner?'native_partner_day_state':'native_chat_hit_state_for_room',params).retry(false)
        if(withPartner&&state.error?.code==='PGRST202')state=await db.rpc('native_partner_chat_state',params).retry(false)
        if(withPartner&&state.error?.code==='PGRST202')state=await db.rpc('native_chat_hit_state_for_room',params).retry(false)
        if (!state.error) {
          if(withPartner&&state.data?.partnerSessions!==undefined){
            try{selected.partnerSessions=readPartnerSessions(state.data.partnerSessions,expanded)
              .filter(session=>expanded||session.cardId!=='crosscourt-consistency')}
            catch{ /* A retired practice must not break the conversation. */ }
          }
          if(withPartner&&state.data?.partnerOffer!==undefined){
            try{
              const offer=state.data.partnerOffer===null?null:readPartnerOffer(state.data.partnerOffer)
              selected.partnerOffer=!expanded&&offer?.cardId==='crosscourt-consistency'?null:offer
            }
            catch{ /* Keep the conversation readable if a club or drill is retired. */ }
          }
          selected.hit=state.data?.hit ? readChatHit(state.data.hit) : null
          selected.confirmedHit=state.data?.confirmedHit ? readChatHit(state.data.confirmedHit) : undefined
          selected.canSuggestHit=true
          selected.canOfferTimes=state.data?.canOfferTimes===true
        }
      }
      if (!before && selected.hit===undefined && request.headers.get(chatHitsHeader)==='1') {
        const hit = await db.rpc('native_chat_hit_for_room',{p_owner:owner,p_room:room}).retry(false)
        if (!hit.error) selected.hit=hit.data ? readChatHit(hit.data) : null
      }
      // Message text only narrows the lookup. Only a server-side check can enable a reply.
      for(const post of selected.messages)delete post.scoreCheck
      const ids=selected.messages.filter(post=>post.body.startsWith(scoreCheckPrefix)).map(post=>post.id)
      if(ids.length){
        const checks=await db.rpc('native_captain_score_check',{p_owner:owner,p_action:'messages',p_input:{room,ids}}).retry(false)
        if(!checks.error&&checks.data?.code==='ok')for(const post of selected.messages){
          const state=checks.data.states?.[post.id]
          if(isScoreCheckState(state))post.scoreCheck=state
        }
      }
      return json({ok:true,owner,room:selected})
    }
    const inbox = readPlayerChatInbox(data)
    const logos = await loadTeamLogoUrls(db,inbox.rooms.filter(item=>item.group).map(item=>item.id),'player_group',presetsOnly)
      .catch(()=>new Map<string,string>())
    return json({ok:true,owner,...inbox,rooms:inbox.rooms.map(item=>({...item,logo:logos.get(item.id)}))})
  } catch { return failure('Chats couldn’t load. Refresh to try again.',503) }
}

export async function POST(request: Request) {
  const account = await verifiedAccount(request)
  if (!account) return failure('Sign in and confirm your email to continue.',401)
  let input: PlayerChatAction
  try {
    if (new URL(request.url).search) throw Error()
    input = playerChatAction(await readAccountJson(request,15000))
  } catch { return failure('Check the chat details.',400) }
  try {
    const owner = account.user.id
    if(input.action==='time_pick'||input.action==='time_check'||input.action==='time_stop'){
      if(input.id===owner)return failure('Choose another player.',400)
      const {data,error}=await service().rpc('native_partner_times',{
        p_owner:owner,p_action:input.action,p_player:input.id,p_revision:'revision' in input?input.revision:null,
        p_picks:input.action==='time_pick'?input.picks:null,
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='forbidden')return failure('Matching is unavailable for this connection.',403)
      if(data?.code==='stale')return failure('Your choices changed. Refresh before trying again.',409)
      if(data?.code==='invalid')return failure('Choose up to three future starts in the next seven days.',400)
      if(data?.code==='cooldown')return failure('You can choose new times once a day for this player.',429)
      if(data?.code!=='ok')throw Error()
      return json({ok:true,owner,times:readPartnerTimes(data.times,input.id)})
    }
    if(input.action==='partner_arrival'||input.action==='partner_reminder'||input.action==='partner_recap'||input.action==='partner_again'){
      const {room,id,...payload}=input
      const club=payload.action==='partner_again'?listedHittingClub(payload.clubId):undefined
      const {data,error}=await service().rpc('native_partner_session',{p_owner:owner,p_room:room,p_id:id,
        p_input:club?{...payload,location:club.name+' — '+club.destination}:payload}).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner,...(input.action==='partner_reminder'?{revision:id}:{messageId:id})})
      if(data?.code==='forbidden')return failure('This practice is no longer available.',403)
      if(data?.code==='paused')return failure('Enable app notifications and unmute this chat to get practice reminders.',409)
      if(data?.code==='busy')return failure('Review the open invitation before sending another.',409)
      if(data?.code==='invalid'&&input.action==='partner_again')return failure('Choose a future practice in the next year.',400)
      if(data?.code==='stale')return failure('Practice details changed. Review the latest schedule before trying again.',409)
      if(data?.code==='invalid')return failure('Check your practice update.',400)
      throw Error()
    }
    if(input.action==='partner_reply'||input.action==='send'&&input.practice){
      let payload
      if(input.action==='partner_reply'){
        payload={offer:input.offer,response:input.response,...(input.response==='suggest'?{date:input.date,time:input.time}:{})}
      }else{
        const share=input.practice!
        const skill=partnerSkill(share.cardId),club=listedHittingClub(share.clubId)
        payload={...share,response:'invite',text:input.text,goal:partnerTarget(share),drill:skill.drill.title,
          ...(club?{location:club.name+' — '+club.destination}:{})}
      }
      const {data,error}=await service().rpc('native_partner_practice',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_input:payload,
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner,messageId:input.id})
      if(data?.code==='forbidden')return failure('Practice invitations need two eligible saved contacts.',403)
      if(data?.code==='busy')return failure('There’s already a practice invitation. Review it before sending another.',409)
      if(data?.code==='duplicate')return failure('Couldn’t add this practice twice. Review the time with your partner.',409)
      if(data?.code==='stale')return failure('That invitation changed or expired. Check the latest time in Chats.',409)
      if(data?.code==='invalid')return failure('Choose a different future time in the next year.',400)
      throw Error()
    }
    if(input.action==='score_check_reply'){
      const {data,error}=await service().rpc('native_captain_score_check',{
        p_owner:owner,p_action:'reply',p_input:{room:input.room,id:input.id,decision:input.decision,text:input.text??null},
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure('This score check is no longer available to you.',403)
      if(data?.code==='stale')return failure('This score check has closed. Refresh the chat for the latest result.',409)
      if(data?.code==='invalid')return failure('Describe what needs correcting in up to 200 characters.',400)
      throw Error()
    }
    if (input.action==='report_block' || (input.action==='report' && input.text==='youth_safety')) {
      const {data,error}=await service().rpc('native_player_message_safety',{
        p_owner:owner,p_room:input.room,p_message:input.id,p_reason:input.text,p_block:input.action==='report_block',
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure('This message is no longer available to report.',403)
      if(data?.code==='invalid')return failure('Choose a message and a reason.',400)
      throw Error()
    }
    if (input.action==='exhibition_sub') {
      const {data,error}=await service().rpc('native_request_exhibition_sub',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_opening:input.opening,
      }).retry(false)
      if (error) throw Error()
      if (data?.code==='ok') return json({ok:true,owner})
      if (data?.code==='forbidden') return failure(errors.forbidden[1],errors.forbidden[0])
      if (data?.code==='none') return failure('No one else can be alerted. You can invite a player to the group.',409)
      if (data?.code==='stale') return failure('That opening changed. Check the latest lineup.',409)
      throw Error()
    }
    if (input.action==='exhibition_create'||input.action==='exhibition_reply'||input.action==='exhibition_cancel'||
        input.action==='exhibition_score'||input.action==='exhibition_clear') {
      const plan=input.action==='exhibition_create'?input:null
      const result=input.action==='exhibition_score'?input:null
      const {data,error}=await service().rpc('native_chat_exhibition_action',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_action:input.action,
        p_starts:plan?hittingPlanStart(plan)!.toISOString():null,p_club:plan?.clubId??null,p_spots:plan?.spots??null,
        p_playing:input.action==='exhibition_reply'?input.playing:null,p_partner:result?.partner??null,
        p_score:result?.score??null,p_won:result?exhibitionScore(result.score)!.won:null,
      }).retry(false)
      if (error) throw Error()
      if (data?.code==='ok') return json({ok:true,owner})
      if (data?.code==='full') return failure('The last spot was just taken. Check back for an opening.',409)
      if (data?.code==='stale'||data?.code==='unavailable') return failure('That match is no longer available. Check the latest card.',409)
      if (data?.code==='invalid') return failure('Check the start time, players and score.',400)
      if (data?.code==='forbidden') return failure(errors.forbidden[1],errors.forbidden[0])
      throw Error()
    }
    if (input.action==='hit_propose' || input.action==='hit_suggest' || input.action==='hit_reply' || input.action==='hit_cancel') {
      const schedule = input.action==='hit_propose' || input.action==='hit_suggest' ? input : null
      const parameters = {
        p_owner:owner,p_room:input.room,p_hit:input.id,
        p_club:schedule?.clubId??null,p_date:schedule?.date??null,p_time:schedule?.time??null,
        p_starts:schedule?hittingPlanStart(schedule)!.toISOString():null,
      }
      const db = service()
      const starts=input.action==='hit_propose'?input.offeredStarts:input.action==='hit_reply'&&input.choice?[input.choice]:undefined
      if(input.action==='hit_propose'&&input.matchedPlayer===owner)return failure('Choose another player.',400)
      const {data,error} = input.action==='hit_propose'&&input.matchedPlayer
        ? await db.rpc('native_propose_shared_hit',{p_owner:owner,p_room:input.room,p_hit:input.id,
          p_player:input.matchedPlayer,p_club:input.clubId,p_starts:parameters.p_starts,p_court:input.courtNumber??null}).retry(false)
        : starts
        ? await db.rpc('native_chat_hit_options',{p_owner:owner,p_room:input.room,p_hit:input.id,
          p_action:input.action,p_club:schedule?.clubId??null,p_starts:starts}).retry(false)
        : input.action==='hit_suggest'
        ? await db.rpc('native_suggest_chat_hit',{...parameters,p_replaces:input.replaces}).retry(false)
        : await db.rpc('native_write_chat_hit',{
          ...parameters,p_action:input.action,p_response:input.action==='hit_reply'?input.response:null,
        }).retry(false)
      if (error) throw Error()
      if (data?.code==='ok') {
        if (input.action==='hit_reply' && input.response==='accepted' && nativeHitPushConfigured()) after(async()=>{
          try { await sendDueNativeHitPush(db,input.id) }
          catch { console.warn('Confirmed hit reminder will retry') }
        })
        return json({ok:true,owner})
      }
      if (typeof data?.code!=='string' || !Object.hasOwn(errors,data.code)) throw Error()
      const [status,message] = errors[data.code as keyof typeof errors]
      return failure(message,status)
    }
    if (input.action==='poll_create'||input.action==='poll_vote'||input.action==='poll_post'||input.action==='poll_cancel') {
      const {data,error}=await service().rpc('native_group_practice_poll',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_action:input.action,
        p_starts:input.action==='poll_post'?[input.choice]:input.action==='poll_cancel'?[]:input.starts,
        p_court:input.action==='poll_create'?listedHittingClub(input.clubId)!.name:null,
        p_capacity:input.action==='poll_create'?input.capacity:null,
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure(errors.forbidden[1],403)
      if(data?.code==='invalid')return failure('Choose two or three different times in the next year.',400)
      if(data?.code==='stale')return failure('That poll or time is no longer available. Check the latest practice.',409)
      throw Error()
    }
    if(input.action==='practice_join_dates'){
      const {data,error}=await service().rpc('native_join_practice_dates',{
        p_owner:owner,p_room:input.room,p_ids:input.dates.map(date=>date.id),p_revisions:input.dates.map(date=>date.revision),
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure(errors.forbidden[1],403)
      if(data?.code==='invalid')return failure('Choose up to six different practices.',400)
      if(data?.code==='full')return failure('A practice filled up. No new dates were added. Check the openings and pick again.',409)
      if(data?.code==='stale')return failure('A practice or reply changed. No new dates were added. Review the latest dates.',409)
      throw Error()
    }
    if(input.action==='practice_weeks'||input.action==='practice_attendance'){
      const target={p_owner:owner,p_room:input.room,p_id:input.id}
      const {data,error}=input.action==='practice_weeks'
        ?await service().rpc('native_group_practice_weeks',{...target,p_starts:input.starts,p_zone:input.zone,
          p_court:input.court,p_capacity:input.capacity}).retry(false)
        :await service().rpc('native_group_practice_attendance',{...target,p_player:input.player,
          p_previous:input.previous,p_attended:input.attended}).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure(errors.forbidden[1],403)
      if(data?.code==='stale')return failure(input.action==='practice_weeks'?'Another practice or poll is open. Check the latest dates.':'Attendance changed. Check the updated list.',409)
      if(data?.code==='invalid')return failure('Check the weekly start time, dates and court.',400)
      throw Error()
    }
    if(input.action==='practice_reminder'){
      const {data,error}=await service().rpc('native_group_practice_reminder',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_revision:input.revision,p_version:input.version,p_minutes:input.minutes,
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok')return json({ok:true,owner})
      if(data?.code==='forbidden')return failure(errors.forbidden[1],403)
      if(data?.code==='stale')return failure('Practice or reminder changed. Review the latest details.',409)
      if(data?.code==='invalid')return failure('Choose a reminder time.',400)
      throw Error()
    }
    if(input.action==='practice_wait'||input.action==='practice_claim'||input.action==='practice_leave_queue'){
      const {data,error}=await service().rpc('native_group_practice_waitlist',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_action:input.action,p_revision:input.revision,
        p_ticket:input.action==='practice_wait'?null:input.ticket,
      }).retry(false)
      if(error)throw Error()
      if(data?.code==='ok'){
        if(input.action==='practice_leave_queue')checkPracticeOffers(input.id)
        return json({ok:true,owner})
      }
      if(data?.code==='forbidden')return failure(errors.forbidden[1],403)
      if(data?.code==='open')return failure('A spot just opened. You can join practice now.',409)
      if(data?.code==='stale'||data?.code==='full')return failure('Availability changed. Check the latest practice.',409)
      throw Error()
    }
    if (input.action === 'practice_edit') {
      const {data,error} = await service().rpc('native_edit_group_practice',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_revision:input.revision,p_request:input.request,
        p_starts_at:input.startsAt,p_court:input.court,p_capacity:input.capacity,
      }).retry(false)
      if (error?.code==='23505') return failure('A practice is already scheduled at that time. Choose another start.',409)
      if (error) throw Error()
      if (data?.code === 'ok') {
        checkPracticeOffers(input.id)
        return json({ok:true,owner})
      }
      if (typeof data?.code !== 'string' || !Object.hasOwn(errors,data.code)) throw Error()
      const [status,message] = errors[data.code as keyof typeof errors]
      return failure(message,status)
    }
    if (input.action === 'practice_create' || input.action === 'practice_reply' || input.action === 'practice_cancel') {
      const {data,error} = await service().rpc('native_group_practice_action',{
        p_owner:owner,p_room:input.room,p_id:input.id,p_action:input.action,
        p_starts_at:input.action==='practice_create'?input.startsAt:null,p_court:input.action==='practice_create'?input.court:null,
        p_capacity:input.action==='practice_create'?input.capacity:null,p_response:input.action==='practice_reply'?input.response:null,
      }).retry(false)
      if (error) throw Error()
      if (data?.code === 'ok') {
        if(input.action==='practice_reply'&&input.response==='out')checkPracticeOffers(input.id)
        return json({ok:true,owner})
      }
      if (data?.code === 'full') return failure('This practice is full. Check back for an opening.',409)
      if (typeof data?.code !== 'string' || !Object.hasOwn(errors,data.code)) throw Error()
      const [status,message] = errors[data.code as keyof typeof errors]
      return failure(message,status)
    }
    const connectionAction=['renew_link','seen_connection','favorite','unfavorite','share_rating','hide_rating'].includes(input.action)
    const {data,error} = connectionAction && 'id' in input ? await service().rpc('native_player_connections',{
      p_owner:owner,p_action:input.action,p_id:input.id,p_token:input.action==='renew_link'?input.token:null,
      p_rating:input.action==='share_rating'?input.rating:null,
    }).retry(false) : await service().rpc('native_player_chats_action',{
      p_owner:owner,p_action:input.action,p_room:'room' in input?input.room??null:null,
      p_id:'id' in input?input.id:null,p_target:'target' in input?input.target:null,
      p_members:'members' in input?input.members:null,p_text:'text' in input?input.text:null,
      p_token:'token' in input?input.token:null,
    }).retry(false)
    if (error) throw Error()
    if (data?.code !== 'ok') {
      if (typeof data?.code !== 'string' || !Object.hasOwn(errors,data.code)) throw Error()
      const [status,message] = errors[data.code as keyof typeof errors]
      return failure(message,status)
    }
    const reply = {ok:true,owner}
    if (input.action === 'preview') return json({...reply,invite:readPlayerChatInvitation(data)})
    if (input.action === 'personal_invite' || input.action==='renew_link') {
      if (!teamChatMessageId(data.inviteId) || !updateTimestamp(data.expiresAt)) throw Error()
      return json({...reply,inviteId:data.inviteId,expiresAt:data.expiresAt})
    }
    if (input.action === 'invite' && updateTimestamp(data.expiresAt)) return json({...reply,expiresAt:data.expiresAt})
    if (['join','group','direct'].includes(input.action) && teamChatMessageId(data.roomId)) return json({...reply,roomId:data.roomId})
    if (input.action === 'join' && teamChatMessageId(data.contact)) return json({...reply,contact:data.contact})
    if (input.action === 'send' && data.messageId === input.id) return json({...reply,messageId:input.id})
    if (['invite','join','group','direct','send'].includes(input.action)) throw Error()
    return json(reply)
  } catch { return failure('The change couldn’t be confirmed. Try the same action again.',503) }
}
