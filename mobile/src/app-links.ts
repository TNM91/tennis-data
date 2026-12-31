import {App} from '@capacitor/app'
import type {PluginListenerHandle} from '@capacitor/core'
import {coachInvitationToken} from '../../lib/native-coach-connection-contract'
import {nativeInviteToken} from '../../lib/native-team-invite-contract'
import {namedChatRoomId} from '../../lib/named-team-chat-rooms'
import {teamChatMessageId} from '../../lib/team-chat-cursor'
import {leagueSubPath,subToken} from '../../lib/league-sub-contract'
import type {TeamChatDestination} from './team-room-data'
import {playerChatInvitePath,playerChatInviteToken,playerChatPath} from '../../lib/player-chats-contract'
import {scheduleConfirmationPath,scheduleConfirmationSelection,type ScheduleConfirmationSelection} from '../../lib/schedule-confirmation-link'

export type AppLink = {kind:'coach-invite';href:string}|{kind:'team-invite';href:string}|{kind:'player-invite';token:string}|{kind:'player-chat';id:string;hit?:string;exhibition?:string;practice?:string}|{kind:'chat';scope:TeamChatDestination}|{kind:'league-subs';token?:string}|{kind:'league';id:string}|{kind:'tournament';id:string}|{kind:'match';id:string}|({kind:'schedule-confirmation'}&ScheduleConfirmationSelection)
const key=/^[a-zA-Z0-9_-]{1,80}$/
// Only content routes owned by TenAceIQ. Auth callbacks, billing, arbitrary next
// parameters and API URLs must never become app navigation or auth operations.
export function readAppLink(value:unknown):AppLink|null {
 if(typeof value!=='string'||value.length>1800||/[\u0000-\u0020\\]/.test(value))return null
 try{
  const token=subToken(value)
  if(token)return {kind:'league-subs',token}
  const u=new URL(value)
  if(u.protocol!=='https:'||!['www.tenaceiq.com','tenaceiq.com'].includes(u.hostname)||u.port||u.username||u.password||u.hash)return null
  const only=(keys:string[])=>Array.from(u.searchParams.keys()).every(k=>keys.includes(k)&&u.searchParams.getAll(k).length===1)
  if(u.pathname===leagueSubPath&&!u.search)return {kind:'league-subs'}
  if(u.pathname===scheduleConfirmationPath&&only(['source','resource','tiq_app'])&&(!u.searchParams.has('tiq_app')||u.searchParams.get('tiq_app')==='ios'))return {kind:'schedule-confirmation',...scheduleConfirmationSelection(u.searchParams.get('source'),u.searchParams.get('resource'))}
  if(/^\/coach\/invite\/[^/]+\/?$/.test(u.pathname)&&only([])){coachInvitationToken(u.href);return {kind:'coach-invite',href:u.href}}
  if(u.pathname==='/team-room/join'&&only(['token'])&&nativeInviteToken(u.href))return {kind:'team-invite',href:u.href}
  if(u.pathname===playerChatInvitePath){
   const token=playerChatInviteToken(u.href)
   if(token)return {kind:'player-invite',token}
  }
  const room=u.searchParams.get('room'),hit=u.searchParams.get('hit')
  const practice=u.searchParams.get('practice')
  const exhibition=u.searchParams.get('exhibition')
  if(u.pathname===playerChatPath&&only(['room','exhibition'])&&teamChatMessageId(room)&&teamChatMessageId(exhibition)){
   return {kind:'player-chat',id:room.toLowerCase(),exhibition:exhibition.toLowerCase()}
  }
  if(u.pathname===playerChatPath&&only(['room','practice'])&&teamChatMessageId(room)&&teamChatMessageId(practice)){
   return {kind:'player-chat',id:room.toLowerCase(),practice:practice.toLowerCase()}
  }
  if(u.pathname===playerChatPath&&only(['room','hit'])&&teamChatMessageId(room)&&(hit===null||teamChatMessageId(hit))){
   return {kind:'player-chat',id:room.toLowerCase(),...(hit?{hit:hit.toLowerCase()}:{})}
  }
  if(u.pathname==='/team-room'&&only(['team','league','flight','chatRoom','message'])){
   const teamName=u.searchParams.get('team')||'',leagueName=u.searchParams.get('league')||'',flight=u.searchParams.get('flight')||'',chatRoomId=u.searchParams.get('chatRoom'),messageId=u.searchParams.get('message')
   if(!teamName.trim()||!leagueName.trim()||[teamName,leagueName,flight].some(s=>s.length>200||/[\u0000-\u001f\u007f]/.test(s))||chatRoomId!==null&&!namedChatRoomId(chatRoomId)||messageId!==null&&!teamChatMessageId(messageId))return null
   return {kind:'chat',scope:{teamName,leagueName,flight,...(chatRoomId?{chatRoomId}:{}),...(messageId?{messageId}:{})}}
  }
  const match=u.pathname.match(/^\/(explore\/leagues\/tiq|tournaments|matches)\/([a-zA-Z0-9_-]+)\/?$/)
  if(!match||!key.test(match[2])||!only(match[1]==='matches'?['via']:[])||u.searchParams.has('via')&&u.searchParams.get('via')!=='scorecard-share')return null
  return {kind:match[1]==='explore/leagues/tiq'?'league':match[1]==='tournaments'?'tournament':'match',id:match[2]}
 }catch{return null}
}
export const appLinkTitle=(link:AppLink)=>({'coach-invite':'Coach invitation','team-invite':'Team invitation','player-invite':'Chat invitation','player-chat':'Player conversation',chat:'Team conversation','league-subs':'League subs',league:'TiQ league',tournament:'Tournament',match:'Match scorecard','schedule-confirmation':'Schedule confirmation'})[link.kind]

export function invitePurpose(link:AppLink){
 if(link.kind==='league-subs')return link.token?'review the league sub invitation':'open League subs'
 if(link.kind==='player-invite')return 'review the chat invitation'
 if(link.kind==='team-invite')return 'review the team and choose whether to join'
 if(link.kind==='coach-invite')return 'review your coaching connection'
 if(link.kind==='chat')return 'open your team conversation'
 if(link.kind==='player-chat')return link.practice?'view practice and reply':link.hit?'review the proposed times':link.exhibition?'open your exhibition match':'open your conversation'
 return null
}
// One short-lived, memory-only handoff. Invitation tokens never reach device
// storage, history, telemetry, or logs. A sign-out/account switch clears it.
export function createAppLinkHandoff(changed:(link:AppLink|null,cold:boolean)=>void,source:Pick<typeof App,'addListener'|'getLaunchUrl'>=App,now=()=>Date.now()){
 const lifetime=10*60*1000,duplicateWindow=1500
 let owner:string|null=null,pending:{link:AppLink;owner:string|null;at:number}|null=null,handle:PluginListenerHandle|null=null,disposed=false,arrivals=0,last='',lastAt=0,ownerRevision=0,received=false
 let pendingTimer:ReturnType<typeof setTimeout>|undefined,recentTimer:ReturnType<typeof setTimeout>|undefined
 const forgetRecent=()=>{clearTimeout(recentTimer);recentTimer=undefined;last='';lastAt=0}
 const discardPending=()=>{clearTimeout(pendingTimer);pendingTimer=undefined;pending=null}
 const consume=()=>{discardPending();changed(null,false)}
 const clear=()=>{forgetRecent();discardPending();if(!disposed)changed(null,false)}
 const peek=()=>{if(pending&&now()-pending.at>=lifetime)clear();return pending?.link||null}
 const receive=(value:unknown,cold=false)=>{
  if(disposed)return false
  const link=readAppLink(value);if(!link)return false
  received=true
  const identity=JSON.stringify(link),at=now();if(identity===last&&at-lastAt<duplicateWindow)return true
  forgetRecent();discardPending()
  last=identity;lastAt=at;pending={link,owner,at}
  recentTimer=setTimeout(forgetRecent,duplicateWindow)
  pendingTimer=setTimeout(clear,lifetime)
  changed(link,cold)
  return true
 }
 const launchOwnerRevision=ownerRevision
 const ready=source.addListener('appUrlOpen',event=>{arrivals++;receive(event.url,arrivals===1)}).then(async listener=>{
  if(disposed){await listener.remove();return}handle=listener
  try{const launch=await source.getLaunchUrl();if(!disposed&&arrivals===0&&!received&&ownerRevision===launchOwnerRevision)receive(launch?.url,true)}catch{/* Links can still arrive through appUrlOpen. */}
 }).catch(()=>{})
 return {ready,receive,peek,clear,setOwner(next:string|null){if(owner&&owner!==next){ownerRevision++;clear()}owner=next;if(pending&&pending.owner===null&&next)pending.owner=next},take(expectedOwner:string){const link=peek();if(!link||owner!==expectedOwner||pending?.owner!==expectedOwner)return null;consume();return link},dispose(){if(disposed)return;disposed=true;owner=null;clear();void handle?.remove()}}
}
