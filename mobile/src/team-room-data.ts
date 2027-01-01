import {namedChatRoomId,namedChatRoomName,type NamedChatRoom} from '../../lib/named-team-chat-rooms'
import {readChatMentions,type ChatMention} from '../../lib/team-chat-mentions'
import {readTeamChatCursor,teamChatMessageId} from '../../lib/team-chat-cursor'
import {captainChatSetupMessages,type CaptainChatSetupStatus} from '../../lib/setup-trophies'
import {fixtureId,readReviewedNextMatch,type ReviewedNextMatch,type TeamNextMatchChange} from '../../lib/team-fixtures-contract'
import {parseChatReactions,type ChatReaction} from './chat-reactions'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {chatIconHeaders,firstPartyBuild} from './build-scope'
import {readTeamChatDisplayName} from '../../lib/team-chat-display-name'
import {firstPartyTeamRooms,matchesTeamReleaseScope,readTeamLogoUrl} from './first-party-team-transport'
import {updateTimestamp} from '../../lib/native-updates-contract'
export class TeamRoomAccessError extends Error {}
export type TeamScope={teamName:string;leagueName:string;leagueLabel?:string;flight:string;chatRoomId?:string}
export type CaptainChatSetup={freeTeam?:'available'|'in-use';status:CaptainChatSetupStatus;inviteTeams:TeamScope[]}
export type TeamChatDestination=TeamScope & {messageId?:string;joinedRoomId?:string}
export type ReplacementRequest={courtLabel:string;outgoingPlayerName:string;replacementPlayerName:string;afterPlayers:string[];response:'accepted'|'declined'|'';deadlineAt:string;token:string;canRespond:boolean}
export function parseReplacement(value:unknown):ReplacementRequest|null{const row=record(value);if(!str(row.courtLabel)||!str(row.replacementPlayerName)||!Array.isArray(row.afterPlayers)||!/^[a-f0-9]{64}$/.test(str(row.token)))return null;const response=row.response==='accepted'||row.response==='declined'?row.response:'';return {courtLabel:str(row.courtLabel).slice(0,80),outgoingPlayerName:str(row.outgoingPlayerName).slice(0,120),replacementPlayerName:str(row.replacementPlayerName).slice(0,120),afterPlayers:row.afterPlayers.filter((v):v is string=>typeof v==='string').slice(0,4).map(v=>v.slice(0,120)),response,deadlineAt:str(row.deadlineAt).slice(0,40),token:str(row.token),canRespond:row.canRespond===true&&!response}}
export type TeamMessage={mentions?:ChatMention[];editedAt?:string;canManageOwn?:boolean;response?:string;hasPhoto?:boolean;isGif?:boolean;reactions?:ChatReaction[];id:string;senderUserId:string;senderName:string;body:string;kind:string;createdAt:string;deletedAt:string;isMine:boolean;replyToMessageId:string;hasAttachment:boolean;card:{availabilityReady?:boolean;replacement?:ReplacementRequest|null;cardType?:string;lineupVersion?:number;acknowledged?:boolean;completed?:boolean;published?:boolean;arrivals?:{profileId:string;status:string;playerName:string;courtLabel:string}[];matchDate:string;opponent:string;facility:string;matchTime:string;state:string;lineup:{label:string;players:string[];defaulted:boolean}[]}|null}
export type TeamChatOption=TeamScope & {teamLogoUrl?:string;activityAt?:string}
export type NativeTeamRoom={captainPlan?:'free'|'pro'}&TeamChatOption & {chatLogoUrl?:string;teamPractices?:boolean;canPlanPractice?:boolean;canManageTeamLogo?:boolean;chatRoom?:NamedChatRoom;canManage?:boolean;canInviteTeammates?:boolean;scheduleLinked?:boolean;manualFixture?:boolean;canScheduleMatch?:boolean;chatDisplayName?:string;id:string;subject:string;messages:TeamMessage[];members:{id?:string;playerName?:string;name:string;roles:string[]}[];finalLineupReview?:{announcementMessageId:string;currentUserRequired:boolean;currentUserSeen:boolean}|null;nextMatch:{matchDate:string;matchTime:string;opponent:string;facility:string}|null;activeCardId:string;activeCard:TeamMessage|null;muted:boolean;chatReady:boolean;lastReadAt:string;blockedMembers:{id:string;name:string}[]}
export type NativeTeamData={teams:TeamChatOption[];room:NativeTeamRoom|null;nextCursor?:string}
export type TeamMatchRoom=Pick<NativeTeamRoom,'id'|'teamName'|'leagueName'|'leagueLabel'|'flight'|'scheduleLinked'|'manualFixture'|'canScheduleMatch'|'captainPlan'>
export function canImportTeamSeason(room:TeamMatchRoom & Partial<Pick<NativeTeamRoom,'chatReady'|'chatRoom'>>){
 return Boolean(firstPartyBuild&&room.chatReady&&room.canScheduleMatch&&room.manualFixture&&!room.chatRoom&&!room.scheduleLinked)
}
const record=(value:unknown):Record<string,unknown>=>value && typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{}
const str=(value:unknown)=>typeof value==='string'?value:''
const array=(value:unknown)=>Array.isArray(value)?value:[]
const scope=(value:unknown):TeamScope=>{
 const row=record(value),leagueLabel=str(row.leagueLabel).slice(0,100)
 return {teamName:str(row.teamName),leagueName:str(row.leagueName),...(leagueLabel?{leagueLabel}:{}),flight:str(row.flight)}
}
export function parseTeamData(value:unknown):NativeTeamData {
 const root=record(value)
 if(root.ok!==true || !Array.isArray(root.teams) || (root.room!==null && !root.room))throw Error('Invalid team response')
 const teams=root.teams.map(value=>{
  const row=record(value)
  return {...scope(row),teamLogoUrl:readTeamLogoUrl(row.teamLogoUrl),activityAt:updateTimestamp(row.activityAt)?row.activityAt:undefined}
 }).filter(team=>team.teamName && team.leagueName).slice(0,50)
 if(root.room===null)return {teams,room:null}
 const row=record(root.room),roomScope=scope(row)
 if(!str(row.id) || !roomScope.teamName || !roomScope.leagueName || !Array.isArray(row.messages) || !Array.isArray(row.members))throw Error('Invalid team room')
 const named=record(row.chatRoom)
 if(row.chatRoom!==undefined&&(!namedChatRoomId(named.id)||!namedChatRoomId(named.parentId)||!namedChatRoomName(named.name)||typeof named.teamMuted!=='boolean'||named.id!==row.id))throw Error('Invalid named room')
 const chatRoom=row.chatRoom?{id:String(named.id),name:String(named.name),parentId:String(named.parentId),teamMuted:named.teamMuted as boolean}:undefined
 const messages:TeamMessage[]=row.messages.slice(-300).map(value=>{
  const item=record(value),card=record(item.card)
  return {mentions:str(item.deletedAt)?[]:readChatMentions(item.mentions,str(item.body)),isGif:!str(item.deletedAt) && str(record(item.attachment).mimeType)==='image/gif',editedAt:str(item.editedAt),canManageOwn:item.canManageOwn===true && item.isMine===true && !str(item.deletedAt),response:['yes','maybe','no'].includes(str(item.response))?str(item.response):'',hasPhoto:!str(item.deletedAt) && Number(record(item.attachment).size)>0 && Number(record(item.attachment).size)<=2097152 && ['image/jpeg','image/png','image/webp','image/gif'].includes(str(record(item.attachment).mimeType)),reactions:str(item.deletedAt)?[]:parseChatReactions(item.reactions),id:str(item.id),senderUserId:str(item.senderUserId),senderName:str(item.senderName)||'Team member',body:str(item.deletedAt)?'Message removed.':str(item.body),kind:str(item.kind),createdAt:str(item.createdAt),deletedAt:str(item.deletedAt),isMine:item.isMine===true,replyToMessageId:str(item.replyToMessageId),hasAttachment:Boolean(item.attachment),card:item.card && !str(item.deletedAt)?{availabilityReady:card.cardType==='availability'&&/^[a-f0-9-]{36}$/.test(str(card.matchId))&&/^[a-f0-9-]{36}$/.test(str(record(card.nativeAvailabilityRequest).id)),replacement:parseReplacement(card.nativeReplacement),cardType:str(card.cardType),lineupVersion:Math.max(0,Math.floor(Number(card.lineupVersion)||0)),acknowledged:card.acknowledged===true,completed:Boolean(str(card.matchCompletedAt)),published:Boolean(card.finalLineup),arrivals:array(card.arrivalCheckIns).slice(0,100).map(value=>{const arrival=record(value);return {profileId:str(arrival.profileId),status:str(arrival.status),playerName:str(arrival.playerName),courtLabel:str(arrival.courtLabel)}}),matchDate:str(card.matchDate),opponent:str(card.opponent),facility:str(card.facility),matchTime:str(card.matchTime),state:str(card.state),lineup:array(card.lineup).slice(0,12).map(value=>{const court=record(value);return {label:str(court.label),players:array(court.players).filter((name):name is string=>typeof name==='string').slice(0,8),defaulted:court.defaulted===true}})}:null}
 }).filter(message=>message.id)
 const next=record(row.nextScheduledMatch)
 return {teams,room:{chatRoom,chatLogoUrl:readTeamLogoUrl(row.chatLogoUrl),teamLogoUrl:readTeamLogoUrl(row.teamLogoUrl),teamPractices:row.teamPractices===true,canPlanPractice:row.canPlanPractice===true,canManageTeamLogo:row.canManageTeamLogo===true,canManage:row.canManage===true,canInviteTeammates:firstPartyBuild&&row.canInviteTeammates===true,finalLineupReview:row.finalLineupReview?{announcementMessageId:str(record(row.finalLineupReview).announcementMessageId),currentUserRequired:record(row.finalLineupReview).currentUserRequired===true,currentUserSeen:record(row.finalLineupReview).currentUserSeen===true}:null,...roomScope,id:str(row.id),chatReady:row.chatReady===true,lastReadAt:str(row.lastReadAt),blockedMembers:array(row.blockedMembers).slice(0,1000).map(value=>{const member=record(value);return {id:str(member.id),name:str(member.name)||'Team member'}}).filter(member=>member.id),subject:str(row.subject)||roomScope.teamName,activeCardId:str(row.activeCardId),muted:row.muted===true,activeCard:messages.find(message=>message.id===str(row.activeCardId)) || null,messages:messages.slice(-75),members:row.members.slice(0,100).map(value=>{const member=record(value);return {id:str(member.id),playerName:str(member.playerName),name:str(member.name)||'Team member',roles:array(member.roles).filter((role):role is string=>typeof role==='string')}}),nextMatch:row.nextScheduledMatch?{matchDate:str(next.matchDate),matchTime:str(next.matchTime),opponent:str(next.opponent),facility:str(next.facility)}:null}}
}
export async function loadTeamRoom(client:SupabaseClient,userId:string,isCurrent:()=>boolean,selected?:TeamScope,send:typeof CapacitorHttp.get=options=>CapacitorHttp.get(options)) {
 const {data,error}=await client.auth.getSession()
 if(error || !data.session || data.session.user.id!==userId || !isCurrent())throw Error('Sign in again to open your team.')
 const url=new URL(firstPartyBuild?firstPartyTeamRooms:'https://www.tenaceiq.com/api/team-rooms')
 if(!firstPartyBuild)url.searchParams.set('read','0')
 if(selected){url.searchParams.set('team',selected.teamName);url.searchParams.set('league',selected.leagueName);url.searchParams.set('flight',selected.flight);if(selected.chatRoomId)url.searchParams.set('chatRoom',selected.chatRoomId)}
 const response=await send({url:url.toString(),headers:{Authorization:`Bearer ${data.session.access_token}`,...chatIconHeaders},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:12000})
 if(response.status===401 || response.status===403)throw new TeamRoomAccessError('Team access is unavailable.')
 if(response.status!==200||!isCurrent()||!matchesTeamReleaseScope(response.data,userId))throw Error('Team Room unavailable')
 const parsed=parseTeamData(response.data)
 if(selected?.chatRoomId&&parsed.room?.chatRoom?.id!==selected.chatRoomId||!selected?.chatRoomId&&parsed.room?.chatRoom)throw Error('Conversation scope mismatch')
 if(selected && parsed.room && (parsed.room.teamName!==selected.teamName || parsed.room.leagueName!==selected.leagueName || parsed.room.flight!==selected.flight))throw Error('Team scope mismatch')
 if(!firstPartyBuild||!parsed.room)return parsed
 const nextCursor=str(record(response.data).nextCursor)
 if(nextCursor&&!readTeamChatCursor(nextCursor))throw Error('Invalid conversation page')
 const room=record(record(response.data).room)
 if(room.captainPlan==='free'||room.captainPlan==='pro')parsed.room.captainPlan=room.captainPlan
 parsed.room.chatDisplayName=readTeamChatDisplayName(room.chatDisplayName)
 if(room.scheduleLinked===true)parsed.room.scheduleLinked=true
 if(room.manualFixture===true&&!parsed.room.scheduleLinked){
  parsed.room.manualFixture=true
  parsed.room.canScheduleMatch=room.canScheduleMatch===true
 }
 return {...parsed,nextCursor}
}
export type TeamNextMatchSchedule={revision:string|null;nextMatch:ReviewedNextMatch|null}
export class TeamNextMatchError extends Error {
 constructor(message:string,readonly uncertain=false,readonly status=0){super(message)}
}
export async function teamNextMatchRequest(client:SupabaseClient,userId:string,current:()=>boolean,room:TeamMatchRoom,change?:TeamNextMatchChange):Promise<TeamNextMatchSchedule> {
 const {data,error}=await client.auth.getSession()
 if(!firstPartyBuild||(!room.scheduleLinked&&!room.manualFixture)||error||data.session?.user.id!==userId||!current())
  throw new TeamNextMatchError('Sign in again to view the next match.')
 if(change&&!room.canScheduleMatch)throw new TeamNextMatchError('Captain access is required.')
 const {teamName,leagueName,flight}=room
 const query=new URLSearchParams({op:'next-match',team:teamName,league:leagueName,flight})
 const headers={Authorization:`Bearer ${data.session.access_token}`}
 const options={responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:15000}
 const unavailable=()=>new TeamNextMatchError(change?'The save could not be confirmed. Retry the same change.':'Couldn’t load the next match. Try again.',Boolean(change))
 let response
 try{
  response=change
   ?await CapacitorHttp.post({...options,url:firstPartyTeamRooms,headers:{...headers,'Content-Type':'application/json'},
    data:{action:'set_next_match',teamName,leagueName,flight,roomId:room.id,...change}})
   :await CapacitorHttp.get({...options,url:firstPartyTeamRooms+'?'+query,headers})
 }catch{throw unavailable()}
 if(!current())throw unavailable()
 if(response.status===409)throw new TeamNextMatchError('The match changed. Reload the latest match before editing.')
 if(response.status===401||response.status===403)throw new TeamNextMatchError('Your team access could not be confirmed.')
 if(response.status===400&&change)throw new TeamNextMatchError('Choose an upcoming match date and a valid venue time.',false,400)
 const result=record(response.data)
 if(response.status!==200||result.ok!==true||result.roomId!==room.id||!matchesTeamReleaseScope(result,userId))throw unavailable()
 const revision=result.revision??null,nextMatch=readReviewedNextMatch(result.nextMatch)
 if(revision!==null&&!fixtureId(revision)||result.nextMatch!==null&&!nextMatch||
    change&&(revision!==change.revision||JSON.stringify(nextMatch)!==JSON.stringify(change.nextMatch)))throw unavailable()
 return {revision,nextMatch}
}
function parseCaptainInviteTeams(value:unknown):TeamScope[] {
 if(!Array.isArray(value)||value.length>50)return []
 const teams:TeamScope[]=[],seen=new Set<string>()
 for(const entry of value){
  const row=record(entry),team=scope(row)
  if(!team.teamName.trim()||team.teamName.length>160||!team.leagueName.trim()||team.leagueName.length>160||
     typeof row.flight!=='string'||team.flight.length>80)return []
  const key=JSON.stringify(team)
  if(seen.has(key))return []
  seen.add(key)
  teams.push(team)
 }
 return teams
}
export async function loadCaptainChatSetup(client:SupabaseClient,userId:string,isCurrent:()=>boolean,op:'captain-setup'|'team-plan'='captain-setup'):Promise<CaptainChatSetup> {
 const {data,error}=await client.auth.getSession()
 if(!firstPartyBuild||error||data.session?.user.id!==userId||!isCurrent())throw Error('Captain chat access unavailable')
 const response=await CapacitorHttp.get({
  url:firstPartyTeamRooms+'?op='+op,headers:{Authorization:`Bearer ${data.session.access_token}`},
  responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:12000,
 })
 const status=op==='team-plan'&&response.data?.captainPlan==='pro'?'needs-team':response.data?.captainChatSetup
 if(!isCurrent()||response.status!==200||response.data?.ok!==true||!matchesTeamReleaseScope(response.data,userId)||
    typeof status!=='string'||!Object.hasOwn(captainChatSetupMessages,status))throw Error('Captain chat access unavailable')
 return {
  status:status as CaptainChatSetupStatus,
  ...(response.data.captainPlan==='free'?{freeTeam:response.data.freeTeamInUse===true?'in-use' as const:'available' as const}:{}),
  inviteTeams:status==='ready'?parseCaptainInviteTeams(response.data.captainInviteTeams):[],
 }
}

export async function loadTeamChatUpdate(client:SupabaseClient,userId:string,isCurrent:()=>boolean,selected:TeamScope,roomId:string,send:typeof CapacitorHttp.get=options=>CapacitorHttp.get(options),before='',focus='') {
 if(focus&&(!teamChatMessageId(focus)||before))throw Error('Invalid conversation message')
 if(before && !readTeamChatCursor(before))throw Error('Invalid conversation page')
 const {data,error}=await client.auth.getSession()
 if(error || data.session?.user.id!==userId || !isCurrent())throw Error('Sign in again to open your team.')
 const url=new URL(firstPartyBuild?firstPartyTeamRooms:'https://www.tenaceiq.com/api/team-rooms/chat')
 for(const [key,value] of [['team',selected.teamName],['league',selected.leagueName],['flight',selected.flight],firstPartyBuild?['op','updates']:['chatUpdates','1']])url.searchParams.set(key,value)
 if(selected.chatRoomId)url.searchParams.set('chatRoom',selected.chatRoomId)
 if(before)url.searchParams.set('before',before)
 if(focus)url.searchParams.set('focus',focus)
 const response=await send({url:url.toString(),headers:{Authorization:`Bearer ${data.session.access_token}`},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:12000})
 if(response.status===401 || response.status===403)throw new TeamRoomAccessError('Team access is unavailable.')
 const root=record(response.data),room=record(root.room)
 if(response.status!==200 || !isCurrent() || !matchesTeamReleaseScope(root,userId) || root.ok!==true || root.chatUpdate!==true || !Array.isArray(room.blockedUserIds) || room.id!==roomId)throw Error('Conversation updates are unavailable.')
 if((before || root.beforeCursor!==undefined) && root.beforeCursor!==before)throw Error('Conversation page mismatch')
 const focusCursor=typeof root.focusCursor==='string'?root.focusCursor:''
 if(focus&&(root.focusMessageId!==focus||readTeamChatCursor(focusCursor)?.id!==focus)||!focus&&(root.focusMessageId!==undefined||root.focusCursor!==undefined))throw Error('Conversation message mismatch')
 const nextCursor=typeof root.nextCursor==='string'?root.nextCursor:''
 if(nextCursor && !readTeamChatCursor(nextCursor))throw Error('Invalid conversation page')
 const parsed=parseTeamData({ok:true,teams:[selected],room:{...selected,...room,members:[]}}).room!
 if(focus&&!parsed.messages.some(m=>m.id===focus))throw Error('Conversation message missing')
 if(selected.chatRoomId&&parsed.chatRoom?.id!==selected.chatRoomId)throw Error('Conversation scope mismatch')
 return {...(focus?{focusMessageId:focus,focusCursor}:{}),...(selected.chatRoomId?{chatRoom:parsed.chatRoom}:{}),beforeCursor:before,nextCursor,messages:parsed.messages,lastReadAt:parsed.lastReadAt,blockedUserIds:array(room.blockedUserIds).filter((id):id is string=>typeof id==='string').slice(0,1000)}
}
