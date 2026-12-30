import {Capacitor,registerPlugin} from '@capacitor/core'
import type {GroupPractice} from '../../lib/group-practice-contract'
import {hitVenue,type ChatHit} from '../../lib/chat-hit-contract'
import {listedHittingClub,stLouisHittingClubs} from '../../lib/hitting-clubs'
import {resolveCalendarLocation} from '../../lib/calendar-location'
import {buildTennisCalendarFeed} from '../../lib/tiq-league-schedule-calendar'
import {Browser} from './native-browser'
import {exportCoachFile} from './native-coach-files'

// A posted poll stores the listed name. Don't guess directions from a partial match.
export function practiceClub(court:string) {
  return stLouisHittingClubs.find(club=>club.name.toLowerCase()===court.trim().toLowerCase())
}

export const practiceMinutes=90
const title='Group tennis practice'
const notes='End time estimated. Check TenAceIQ for time and court changes.'
const editor=registerPlugin<{
  present:(options:{start:string;end:string;location:string;title:string;notes:string})=>Promise<{saved:boolean}>
}>('TiqPracticeCalendar')

export const hasPracticeEditor=()=>Capacitor.isPluginAvailable('TiqPracticeCalendar')
export type PracticeCalendarCopy=Pick<GroupPractice,'id'|'startsAt'|'court'>
export function samePracticeSlot(previous:PracticeCalendarCopy,latest:PracticeCalendarCopy) {
  return previous.id===latest.id&&Date.parse(previous.startsAt)===Date.parse(latest.startsAt)&&previous.court===latest.court
}

export function practiceEvent(p:GroupPractice,now=Date.now()) {
  if(p.mine!=='in'||!(Date.parse(p.startsAt)>now))return null
  return practiceCalendarDetails(p)
}

export function practiceCalendarDetails(p:Pick<GroupPractice,'startsAt'|'court'>) {
  const start=new Date(p.startsAt)
  const club=practiceClub(p.court)
  const location=club?club.name+', '+club.destination:resolveCalendarLocation(p.court)
  return {start:start.toISOString(),end:new Date(start.getTime()+practiceMinutes*60000).toISOString(),title,notes,location}
}
type PracticeEvent=NonNullable<ReturnType<typeof practiceEvent>>

// A calendar copy needs only the agreed time and public venue, never a chat identity.
export function chatHitEvent(hit?:ChatHit|null,now=Date.now()) {
  if(hit?.status!=='accepted'||!(Date.parse(hit.startsAt)>now))return null
  const club=listedHittingClub(hit.clubId)
  if(!club)return null
  return {...practiceCalendarDetails({court:club.name,startsAt:hit.startsAt}),
    title:hitVenue('Tennis hit',hit),notes:'End time estimated. Reserve the court separately. Check TenAceIQ for changes.'}
}

type CalendarSource='practice'|'hit'

export function practiceGoogleUrl(event:PracticeEvent) {
  const utc=(date:string)=>date.replace(/[-:]/g,'').replace(/\.\d{3}/,'')
  const params=new URLSearchParams({action:'TEMPLATE',text:event.title,dates:utc(event.start)+'/'+utc(event.end),
    location:event.location,details:event.notes})
  return 'https://calendar.google.com/calendar/render?'+params
}

export function practiceIcs(id:string,event:PracticeEvent,source:CalendarSource='practice') {
  return buildTennisCalendarFeed([{
    id:(source==='hit'?'chat-hit:':'group-practice-')+id, title:event.title, date:event.start.slice(0,10),startsAt:new Date(event.start),
    durationMinutes:practiceMinutes,location:event.location,description:event.notes,
  }],{calendarName:source==='hit'?'TenAceIQ · Hitting plan':'TenAceIQ · Practice',includeEventUrls:false})
}

export async function openPracticeCalendar(kind:'apple'|'google'|'file',owner:string,current:()=>boolean,id:string,event:PracticeEvent,source:CalendarSource='practice') {
  if(!current())return
  if(kind==='apple'){
    const result=await editor.present(event)
    return result.saved?{offered:true,message:'Saved to Apple Calendar.'}:{offered:false,message:'Cancelled. No event added.'}
  }
  if(kind==='google'){
    await Browser.open({url:practiceGoogleUrl(event)})
    return {offered:true,message:'Finish saving in Google Calendar.'}
  }
  await exportCoachFile(owner,current,new Blob([practiceIcs(id,event,source)],{type:'text/calendar'}),'TenAceIQ-'+source+'.ics')
  return {offered:true,message:'Calendar file prepared. Open it in your calendar to add the '+source+'.'}
}
