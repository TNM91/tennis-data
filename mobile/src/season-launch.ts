import type {SupabaseClient} from '@supabase/supabase-js'
import {eventCalendarStart} from '../../lib/calendar-date'
import {buildTennisCalendarFeed} from '../../lib/tiq-league-schedule-calendar'
import {readSeasonSetup,sameFixture} from '../../lib/captain-season-setup'
import {captainInviteUrl} from '../../lib/native-captain-invite-contract'
import {rosterKey} from '../../lib/captain-roster-contract'
import {captainInvitesRequest,shareCaptainInvite} from './captain-invite-data'
import {exportCoachFile} from './native-coach-files'
import {openTeamMatchReminder} from './team-match-reminder-view'
import {teamNextMatchRequest,type TeamMatchRoom} from './team-room-data'
import {rosterRequest,seasonRequest,setupRequest} from './shared-season'
import {seasonPlan,suggestCourts,type SetupSnapshot,type ImportRow} from './season-plan'

export function seasonLaunch(client:SupabaseClient,owner:string,active:()=>boolean,
 room:TeamMatchRoom&{canInviteTeammates?:boolean},changed:()=>void){
 const {teamName,leagueName,leagueLabel,flight}=room
 const scope={teamName,leagueName,leagueLabel,flight}
 const list=()=>seasonRequest(client,owner,active,room,{kind:'list'})
 const members=()=>rosterRequest(client,owner,active,room,{kind:'list'})
 let snapshot:SetupSnapshot|undefined
 let reminder:ReturnType<typeof openTeamMatchReminder>|undefined
 let pendingInvite:string|undefined
 const plan=(roster:ImportRow[],schedule:ImportRow[],zone:string)=>{
  if(!snapshot)throw Error('Check the team again.')
  return seasonPlan(snapshot,teamName,roster,schedule,zone)
 }
 return {
  courts:suggestCourts,plan,canInvite:!!room.canInviteTeammates,
  async refresh(){
   snapshot=undefined
   const [roster,season,next]=await Promise.all([members(),list(),teamNextMatchRequest(client,owner,active,room)])
   if(!active())throw Error('Team changed.')
   snapshot={roster,season,live:next.nextMatch}
   return snapshot
  },
  async apply(roster:ImportRow[],schedule:ImportRow[],zone:string,notify:boolean,confirmed:boolean){
   const {problems,limit,players,edits}=plan(roster,schedule,zone)
   const change=readSeasonSetup({confirmed,players,fixtures:edits,notify})
   if(!change||problems||limit||!active())throw Error('Review the season again.')
   const receipt=await setupRequest(client,owner,active,room,change)
   if(!active()||!players.every(p=>receipt.roster.contacts.some(r=>r.player===p.player&&
    r.phone===p.phone&&r.email===p.email&&r.role===p.role))||
    !edits.every(e=>receipt.rows.some(r=>(!e.id||e.id===r.id)&&sameFixture(r.match,e.match))))
    throw Error('Check saved changes.')
   if(edits.length)changed()
   snapshot=undefined
   return receipt
  },
  async calendar(){
   const season=await list()
   if(!season.length||!active())throw Error('No upcoming matches.')
   const events=season.map(({id,match:m})=>{
    const startsAt=m.time?eventCalendarStart(m.date,m.time,m.timeZone):null
    if(m.time&&!startsAt)throw Error('Check match time.')
    const side=m.side==='home'?'Home · ':m.side==='away'?'Away · ':''
    return {id:'season-'+id,title:side+teamName+' vs '+m.opponent,date:m.date,location:m.facility,...(startsAt?{startsAt}:{})}
   })
   const content=buildTennisCalendarFeed(events,{calendarName:teamName+' · Team season',timeZone:season[0].match.timeZone})
   await exportCoachFile(owner,active,new Blob([content],{type:'text/calendar'}),'TenAceIQ-season.ics')
  },
  async invite(contactId:string,mode:'email'|'share'){
   if(!room.canInviteTeammates||!active())throw Error('No invite access.')
   const roster=await members()
   const person=roster.contacts.find(p=>p.id===contactId)
   if(!person||roster.joined.some(n=>rosterKey(n)===rosterKey(person.player)))throw Error('Refresh the roster.')
   if(mode==='email'&&!/^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(person.email))throw Error('Check the address.')
   const open=(await captainInvitesRequest(client,owner,active,scope,null)).invites.find(i=>
    i.active&&!i.revokedAt&&Date.parse(i.expiresAt)>Date.now())
   if(!open)pendingInvite??=crypto.randomUUID()
   const invite=open??(await captainInvitesRequest(client,owner,active,scope,{action:'create',id:pendingInvite!})).invite
   if(!invite||!active()||!invite.active||invite.revokedAt||Date.parse(invite.expiresAt)<=Date.now())throw Error('Link unavailable.')
   pendingInvite=undefined
   if(mode==='email'){
    window.location.href='mailto:'+person.email+'?subject='+encodeURIComponent('Join '+teamName+' on TenAceIQ')+
     '&body='+encodeURIComponent('Join our team to see the schedule and reply to matches. '+captainInviteUrl(invite))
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
