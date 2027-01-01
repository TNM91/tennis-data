import type {SupabaseClient} from '@supabase/supabase-js'
import websiteUi from '../generated/website-ui.json'
import {teamSeasonCalendar} from '../../lib/manual-season-feed'
import {readSeasonSetup,sameFixture} from '../../lib/captain-season-setup'
import {captainInviteUrl} from '../../lib/native-captain-invite-contract'
import {rosterKey} from '../../lib/captain-roster-contract'
import {captainInvitesRequest,shareCaptainInvite,teamInvitation} from './captain-invite-data'
import {inviteText} from './team-contacts'
import {exportCoachFile} from './native-coach-files'
import {openTeamMatchReminder} from './team-match-reminder-view'
import {matchReminderData} from './team-match-reminder-data'
import {checkKickoffDates,kickoffLimit,reviewKickoff} from './season-kickoff'
import {teamNextMatchRequest,type TeamMatchRoom,type TeamNextMatchSchedule} from './team-room-data'
import {canActivatePlan,type SeasonHandoff} from './season-handoff'
import {hubRequest,rosterRequest,seasonRequest,setupRequest,watchRequest} from './shared-season'
import {seasonTarget} from './season-outlook'
import {linkedPositions,locationChange,seasonReadiness} from './season-prep'
import {captainHistoryLoader} from './team-results-view'
import {seasonStats} from './team-season'
import {lineupPreview} from './season-lineup'
import {maxTeamLineupCourts} from '../../lib/team-match-lineup-contract'
import type {SeasonDesk} from '../../lib/team-season-hub'
import type {ShareSeasonLineup} from '../../lib/team-season-lineups'
import type {SeasonRow} from '../../lib/team-season-contract'
import {seasonPlan,suggestCourts,verifyFills,type SetupSnapshot,type ImportRow} from './season-plan'

export function seasonLaunch(client:SupabaseClient,owner:string,active:()=>boolean,
 room:TeamMatchRoom&{canInviteTeammates?:boolean},changed:()=>void,loadedSchedule?:TeamNextMatchSchedule){
 const {teamName,leagueName,leagueLabel,flight}=room
 const scope={teamName,leagueName,leagueLabel,flight}
 const list=()=>seasonRequest(client,owner,active,room,{kind:'list'})
 const members=()=>rosterRequest(client,owner,active,room,{kind:'list'})
 let snapshot:SetupSnapshot|undefined
 let reminder:ReturnType<typeof openTeamMatchReminder>|undefined
 let pendingInvite:string|undefined
 const summary=(desk?:SeasonDesk)=>{
  if(!active()||!desk)throw Error('Refresh your team.')
  return seasonReadiness(desk,owner)
 }
 const plan=(roster:ImportRow[],schedule:ImportRow[],zone:string)=>{
  if(!snapshot)throw Error('Check the team again.')
  return seasonPlan(snapshot,teamName,roster,schedule,zone)
 }
 return {
  free:room.captainPlan==='free',courts:suggestCourts,plan,canInvite:!!room.canInviteTeammates,invitePreview:teamInvitation(teamName),
  maxPlayers:maxTeamLineupCourts*2,icons:websiteUi.icons,
  kickoffLimit,
  reviewKickoff:(dates:ReturnType<typeof seasonReadiness>['dates'])=>reviewKickoff(dates,list,
   id=>matchReminderData(client,owner,room,id,active,undefined,true),active),
  async lineupDetails(expected?:SeasonRow,share?:ShareSeasonLineup){
   if(room.captainPlan==='free')throw Error('Suggested lineups require Pro.')
   const {desk,alerted}=await hubRequest(client,owner,active,room,share??{kind:'desk'})
   if(!desk||!active())throw Error('Refresh your team.')
   const dates=expected?summary(desk).dates:[]
   if(expected&&!dates.some(({row})=>row.id===expected.id&&sameFixture(row.match,expected.match)))
    throw Error('Refresh the schedule.')
   const [positions,results,schedule]=await Promise.all([
    desk.contacts.some(c=>c.memberId)?members().then(r=>linkedPositions(desk,r.contacts)).catch(()=>undefined):linkedPositions(desk,[]),
    captainHistoryLoader(client,owner,room,active,true)().catch(()=>undefined),
    loadedSchedule??teamNextMatchRequest(client,owner,active,room).catch(()=>undefined)
   ])
   if(!active())throw Error('Team changed.')
   const stats=results?seasonStats(results):undefined
   const history=stats?{starts:stats.starts,pairs:stats.pairs,rows:stats.rows}:undefined
   return {desk,dates,alerted,preview:lineupPreview(desk,positions,history,results?.more,schedule)}
  },
  async activatePlan(plan:SeasonHandoff){
   if(!active()||!room.manualFixture||room.scheduleLinked||!room.canScheduleMatch)throw Error('Check captain access.')
   const [{desk},schedule]=await Promise.all([
    hubRequest(client,owner,active,room,{kind:'desk'}),teamNextMatchRequest(client,owner,active,room)
   ])
   if(!active()||!desk||!canActivatePlan(plan,desk,schedule))return false
   const rows=await seasonRequest(client,owner,active,room,{kind:'activate',id:plan.row.id,expected:plan.expected})
   if(!active()||rows.some(row=>row.id===plan.row.id))throw Error('Check Next match.')
   changed()
   return true
  },
  async readiness(){
   const {desk}=await hubRequest(client,owner,active,room,{kind:'desk'})
   const state=summary(desk)
   const watch=room.captainPlan!=='free'&&state.dates.length?await watchRequest(client,owner,active,room,null).catch(()=>undefined):undefined
   if(!active())throw Error('Team changed.')
   return {state,target:watch?.hours?watch.needed:seasonTarget(owner,room.id).count,fromAlerts:!!watch?.hours}
  },
  async connect(contactId:string,memberId:string){
   const {desk}=await hubRequest(client,owner,active,room,{kind:'connect',contactId,memberId})
   if(!desk?.contacts.some(c=>c.id===contactId&&c.memberId===memberId))throw Error('Check the connection.')
   return summary(desk)
  },
  canUpdateVenue:(row:SeasonRow,facility:string)=>!!locationChange(row,facility,false),
  async updateVenue(row:SeasonRow,facility:string,notify:boolean){
   const change=locationChange(row,facility,notify)
   if(!change||!active())throw Error('Check the location.')
   const receipt=await setupRequest(client,owner,active,room,change)
   if(!active()||!receipt.rows.some(r=>r.id===row.id&&sameFixture(r.match,change.fixtures[0].match)))throw Error('Verify match location.')
   changed()
   return receipt
  },
  async refresh(){
   snapshot=undefined
   const [roster,season,next]=await Promise.all([members(),list(),teamNextMatchRequest(client,owner,active,room)])
   if(!active())throw Error('Team changed.')
   snapshot={roster,season,live:next.nextMatch}
   return snapshot
  },
  async apply(roster:ImportRow[],schedule:ImportRow[],zone:string,notify:boolean,confirmed:boolean){
   const {problems,limit,players,fills,edits}=plan(roster,schedule,zone)
   const change=readSeasonSetup({confirmed,players,fixtures:edits,notify,...(fills.length?{fills}:{})})
   if(!change||problems||limit||!active())throw Error('Review the season again.')
   const receipt=await setupRequest(client,owner,active,room,change)
   if(!active()||!verifyFills(fills,receipt.roster)||!players.every(p=>receipt.roster.contacts.some(r=>r.player===p.player&&
    r.phone===p.phone&&r.email===p.email&&r.role===p.role))||
    !edits.every(e=>receipt.rows.some(r=>(!e.id||e.id===r.id)&&sameFixture(r.match,e.match))))
    throw Error('Check saved changes.')
   if(edits.length)changed()
   snapshot=undefined
   return receipt
  },
  async calendar(expected?:SeasonRow[]){
   const season=await list()
   if(!season.length||!active())throw Error('No upcoming matches.')
   if(expected)checkKickoffDates(expected,season,{wholeCalendar:true})
   const content=teamSeasonCalendar(teamName,expected??season)
   await exportCoachFile(owner,active,new Blob([content],{type:'text/calendar'}),'TenAceIQ-season.ics')
  },
  async markInvited(contactId:string,invited:boolean){
   const result=await hubRequest(client,owner,active,room,{kind:'invite-status',contactId,invited})
   if(!result.desk?.contacts.some(c=>c.id===contactId&&c.invited===invited))throw Error('Check the invitation.')
   return summary(result.desk)
  },
  async invite(contactId:string,mode:'email'|'share'|'text',expected?:{player:string;email:string;phone:string}){
   if(!room.canInviteTeammates||!active())throw Error('No invite access.')
   const [roster,{desk}]=await Promise.all([members(),hubRequest(client,owner,active,room,{kind:'desk'})])
   const person=roster.contacts.find(p=>p.id===contactId)
   if(!person||!desk?.contacts.some(c=>c.id===contactId&&!c.memberId&&c.player===person.player)||
     roster.joined.some(n=>rosterKey(n)===rosterKey(person.player)))throw Error('Refresh the roster.')
   if(mode==='email'&&!/^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(person.email))throw Error('Check the address.')
   if(expected&&(person.player!==expected.player||person.email!==expected.email||person.phone!==expected.phone))throw Error('Refresh the roster.')
   if(mode==='text'&&(!expected||!person.phone))throw Error('Check the number.')
   const open=(await captainInvitesRequest(client,owner,active,scope,null)).invites.find(i=>
    i.active&&!i.revokedAt&&Date.parse(i.expiresAt)>Date.now())
   if(!open)pendingInvite??=crypto.randomUUID()
   const invite=open??(await captainInvitesRequest(client,owner,active,scope,{action:'create',id:pendingInvite!})).invite
   if(!invite||!active()||!invite.active||invite.revokedAt||Date.parse(invite.expiresAt)<=Date.now())throw Error('Link unavailable.')
   pendingInvite=undefined
   const url=captainInviteUrl(invite)
   if(mode==='text')await inviteText(person.phone,url,'team')
   else if(mode==='email'){
    window.location.href='mailto:'+person.email+'?subject='+encodeURIComponent('Join '+teamName+' on TenAceIQ')+
     '&body='+encodeURIComponent(teamInvitation(teamName)+'\n'+url)
   }else await shareCaptainInvite(invite,scope,active)
  },
  async remind(id:string,onBack:(sent:boolean)=>void){
   const row=(await list()).find(r=>r.id===id)
   if(!row||!active()||reminder?.isOpen())throw Error('Refresh the schedule.')
   reminder=openTeamMatchReminder(client,owner,room,id,row.match,active,onBack,undefined,undefined,true)
  },
  closeReminder(){
   if(!reminder?.isOpen())return false
   reminder.close()
   return true
  },
  dispose(){reminder?.dispose()}
 }
}
