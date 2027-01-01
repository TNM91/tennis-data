import {strengthHeader,readStrength,type StrengthChange} from '../../lib/match-strengths'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readLineupRoster,readTeamMatchReplies,type TeamMatchReplies,type TeamMatchReplyChange} from '../../lib/team-match-replies-contract'
import {readSavedTeamLineup,readTeamLineupReply,type TeamLineupChange,type TeamLineupReplyChange} from '../../lib/team-match-lineup-contract'
import {sameTacticalBoardReference} from '../../lib/tactical/board-reference'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import {firstPartyBuild} from './build-scope'
import {lineupAccessHeader,readLineupAccess,type LineupAccessChange,type LineupAccess} from '../../lib/match-lineup-access'
import {readCaptainBackups,type BackupChange} from '../../lib/match-lineup-backups'
import type {TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {SavedTeamLineup} from '../../lib/team-match-lineup-contract'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'
import {readCourtCheckInSnapshot,type CourtCheckInChange,type CourtCheckInTarget} from '../../lib/native-team-court-check-in'

async function matchRequest(client:SupabaseClient,owner:string,current:()=>boolean,room:TeamMatchRoom,revision:string,
 unavailable:()=>TeamNextMatchError,conflict:string,body?:Record<string,unknown>,withAccess=false){
 const {data,error}=await client.auth.getSession()
 if(!room.manualFixture||error||data.session?.user.id!==owner||!current())throw new TeamNextMatchError('Your team access could not be confirmed.')
 const {teamName,leagueName,flight}=room
 const headers={Authorization:'Bearer '+data.session.access_token,...(firstPartyBuild&&!body?{[strengthHeader]:'1'}:{}),...(firstPartyBuild&&withAccess?{[lineupAccessHeader]:'1'}:{})}
 const options={responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:15000}
 const query=new URLSearchParams({op:'match-replies',team:teamName,league:leagueName,flight,revision,arrivals:'1'})
 let response
 try{
  response=body
   ?await CapacitorHttp.post({...options,url:firstPartyTeamRooms,headers:{...headers,'Content-Type':'application/json'},
    data:{teamName,leagueName,flight,roomId:room.id,...body}})
   :await CapacitorHttp.get({...options,url:firstPartyTeamRooms+'?'+query,headers})
 }catch{throw unavailable()}
 if(!current())throw unavailable()
 if(response.status===409)throw new TeamNextMatchError(conflict,false,409)
 if(response.status===412&&body?.action==='save_match_lineup'&&body.reviewedReplies)
  throw new TeamNextMatchError('A reply changed as you published. Check the latest replies. Nothing was published.',false,412)
 if(response.status===401||response.status===403)throw new TeamNextMatchError('Your team access could not be confirmed.',false,403)
 const reply=response.data
 if(response.status!==200||reply?.ok!==true||reply.roomId!==room.id||reply.revision!==revision||
    !matchesTeamReleaseScope(reply,owner))throw unavailable()
 return reply
}

export async function captainBackupsRequest(client:SupabaseClient,owner:string,current:()=>boolean,
 room:TeamMatchRoom,revision:string,change:BackupChange={kind:'read'}){
 const unavailable=()=>new TeamNextMatchError('Reopen Backup lineup to check the latest shared plan.',change.kind!=='read'&&change.kind!=='status')
 const reply=await matchRequest(client,owner,current,room,revision,unavailable,
  'The shared plan, lineup or replies changed. Reload before trying again.',{action:'lineup_backups',revision,change})
 const plan=readCaptainBackups(reply.plan)
 if(change.kind==='review'||change.kind==='status'||change.kind==='remind'){
  const own=plan.review?.captains.find(c=>c.id===owner)
  if(!own||plan.review?.lineup!==change.lineup||change.kind==='review'&&
    (change.stamp!==plan.stamp||!own.reviewedAt))throw unavailable()
  if(change.kind==='remind'){
   const target=plan.review.captains.find(c=>c.id===change.recipient)
   if(!target||target.id===owner||change.stamp!==plan.stamp||!target.reviewedAt&&target.reminder!=='sent')throw unavailable()
  }
 }
 if(change.kind==='save'){
  const stored=new Map(plan.pairs)
  if(!plan.stamp||stored.size!==change.pairs.length||
     change.pairs.some(([player,reserve])=>stored.get(player)!==reserve))throw unavailable()
 }
 return plan
}

export type MatchDesk={grant:LineupAccess;roster:TeamLineupPlayer[];draft?:SavedTeamLineup}
export async function matchDeskRequest(client:SupabaseClient,owner:string,current:()=>boolean,
 room:TeamMatchRoom,revision:string,change?:LineupAccessChange):Promise<{replies:TeamMatchReplies;desk?:MatchDesk}>{
 const failure=()=>new TeamNextMatchError(change?'Reopen the lineup to check if your change saved.':'Availability couldn’t load. Reload the match.',!!change)
 if(change)await matchRequest(client,owner,current,room,revision,failure,
  'This draft, match or access changed. Check the latest lineup.',{action:'lineup_access',revision,change})
 const result=await matchRequest(client,owner,current,room,revision,failure,'The match changed. Reload the match.',undefined,true)
 try{
  const replies=readTeamMatchReplies(result.replies,owner)
  if(result.captainPlan==='free'||result.captainPlan==='pro')room.captainPlan=result.captainPlan
  if(!result.collaboration)return {replies}
  const grant=readLineupAccess(result.collaboration.grant)
  if(grant.mode!=='editor'){
   if(!replies.lineupRoster)throw Error()
   return {replies,desk:{grant,roster:replies.lineupRoster,draft:replies.savedLineup}}
  }
  if(grant.editor!==owner||replies.lineupRoster)throw Error()
  const roster=readLineupRoster(result.collaboration.roster)
  const draft=readSavedTeamLineup(result.collaboration.draft)??undefined
  if(draft?.tactics)throw Error()
  return {replies,desk:{grant,roster,draft}}
 }catch{throw failure()}
}

export async function saveMatchStrength(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,revision:string,change:StrengthChange){
 const unavailable=()=>new TeamNextMatchError('Couldn’t confirm your strength. Reload to check.')
 const receipt=await matchRequest(client,owner,active,room,revision,unavailable,'Your reply changed. Reopen the match to check.',
  {action:'share_match_strength',revision,change})
 const note=readStrength(receipt.strength,change.reply)
 if(!note||note.version!==change.id||note.skill!==change.skill)throw unavailable()
 return note
}

export async function teamMatchRepliesRequest(client:SupabaseClient,owner:string,current:()=>boolean,
 room:TeamMatchRoom,revision:string,change?:TeamMatchReplyChange):Promise<TeamMatchReplies>{
 const unavailable=()=>new TeamNextMatchError(change?'Your reply could not be confirmed. Retry the same reply.':'Availability couldn’t load. Reload the match.',Boolean(change))
 const reply=await matchRequest(client,owner,current,room,revision,unavailable,'The match or your reply changed. Reload the match.',
  change?{action:'reply_next_match',...change}:undefined)
 try{
  if(!change)return readTeamMatchReplies(reply.replies,owner)
  const result=readTeamMatchReplies({own:reply.reply})
  if(result.own?.id!==change.id||result.own.choice!==change.choice)throw Error()
  return result
 }catch{throw unavailable()}
}

export async function courtCheckInRequest(client:SupabaseClient,owner:string,current:()=>boolean,room:TeamMatchRoom,
 target?:Pick<CourtCheckInTarget,'revision'|'lineupVersion'>,change?:CourtCheckInChange){
 const {data,error}=await client.auth.getSession()
 if(!room.manualFixture||error||data.session?.user.id!==owner||!current())throw new TeamNextMatchError('Your team access could not be confirmed.',false,403)
 const {teamName,leagueName,flight}=room
 const headers={Authorization:'Bearer '+data.session.access_token}
 const options={responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:15000}
 const query=new URLSearchParams({op:'match-check-in',team:teamName,league:leagueName,flight,
  ...(target?{revision:target.revision,lineupVersion:target.lineupVersion}:{})})
 const unavailable=()=>new TeamNextMatchError(change?'Your check-in could not be confirmed. Retry the same update.':'Couldn’t load court check-in. Try again.',Boolean(change))
 let response
 try {
  response=change?await CapacitorHttp.post({...options,url:firstPartyTeamRooms,headers:{...headers,'Content-Type':'application/json'},
   data:{action:'check_in_match',teamName,leagueName,flight,roomId:room.id,...change}})
   :await CapacitorHttp.get({...options,url:firstPartyTeamRooms+'?'+query,headers})
 }catch{throw unavailable()}
 if(!current())throw unavailable()
 if(response.status===409)throw new TeamNextMatchError('The match or lineup changed. Reload check-ins to see your current court.',false,409)
 if(response.status===401||response.status===403)throw new TeamNextMatchError('Your team access could not be confirmed.',false,403)
 const reply=response.data
 if(response.status!==200||reply?.ok!==true||reply.roomId!==room.id||!matchesTeamReleaseScope(reply,owner))throw unavailable()
 try{
  const snapshot=readCourtCheckInSnapshot(reply.snapshot,owner)
  const exact=change??target
  if(exact&&(snapshot?.revision!==exact.revision||snapshot?.lineup.version!==exact.lineupVersion))throw Error()
  if(change&&(snapshot?.arrivals.own?.id!==change.id||snapshot.arrivals.own.status!==change.status))throw Error()
  return snapshot
 }catch{throw unavailable()}
}

export async function saveTeamMatchLineupRequest(client:SupabaseClient,owner:string,current:()=>boolean,room:TeamMatchRoom,change:TeamLineupChange){
 const unavailable=()=>new TeamNextMatchError('The lineup save could not be confirmed. Retry the same lineup.',true)
 const reply=await matchRequest(client,owner,current,room,change.revision,unavailable,
  'The match, saved lineup, or availability changed. Reload the match before editing again.',{action:'save_match_lineup',...change})
 try{
  const saved=readSavedTeamLineup(reply.lineup)
  if(saved?.version!==change.version||JSON.stringify(saved.courts)!==JSON.stringify(change.courts))throw Error()
  if(change.tactics!==undefined&&!sameTacticalBoardReference(change.tactics,saved.tactics?.reference??null))throw Error()
  const sharedLineup=readSavedTeamLineup(reply.sharedLineup)
  if(change.publish&&sharedLineup?.version!==saved.version)throw Error()
  return {savedLineup:saved,sharedLineup:sharedLineup??undefined}
 }catch{throw unavailable()}
}

export async function saveTeamLineupReplyRequest(client:SupabaseClient,owner:string,current:()=>boolean,room:TeamMatchRoom,change:TeamLineupReplyChange){
 const unavailable=()=>new TeamNextMatchError('Your confirmation could not be confirmed. Retry the same confirmation.',true)
 const reply=await matchRequest(client,owner,current,room,change.revision,unavailable,
  'The match, published lineup, or your reply changed. Reload the match.',{action:'reply_match_lineup',...change})
 try{
  const saved=readTeamLineupReply(reply.lineupReply)
  if(saved.id!==change.id||saved.version!==change.version||saved.choice!==change.choice)throw Error()
  return saved
 }catch{throw unavailable()}
}
