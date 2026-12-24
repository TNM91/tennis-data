import {sameFixture} from '../../lib/captain-season-setup'
import {eventCalendarStart} from '../../lib/calendar-date'
import type {SeasonRow} from '../../lib/team-season-contract'
import type {matchReminderData} from './team-match-reminder-data'
import {ReminderChanged} from './team-match-reminder-data'
import type {seasonReadiness} from './season-prep'

type KickoffDate=ReturnType<typeof seasonReadiness>['dates'][number]
type Contacts=ReturnType<typeof matchReminderData>
type Progress='ready'|'already'|'empty'|'sent'|'changed'|'unconfirmed'
export const kickoffLimit=3

export function checkKickoffDates(expected:SeasonRow[],latest:SeasonRow[],{now=new Date(),wholeCalendar=false}={}){
 const current=new Map(latest.map(row=>[row.id,row.match]))
 const selected=new Set(expected.map(row=>row.id))
 if(!expected.length||selected.size!==expected.length||current.size!==latest.length)throw new ReminderChanged()
 if(wholeCalendar){
  for(const {id,match} of latest){
   if(selected.has(id))continue
   const start=eventCalendarStart(match.date,match.time||'23:59',match.timeZone)
   if(!start||start>now)throw new ReminderChanged()
  }
 }
 for(const {id,match} of expected){
  const fixture=current.get(id)
  const start=eventCalendarStart(match.date,match.time||'23:59',match.timeZone)
  if(!fixture||!sameFixture(match,fixture)||!start||start<=now)throw new ReminderChanged()
 }
}

// Keep the reviewed recipient IDs and operation keys inside this one preview.
// Each match consumes its existing private reminder, never a new delivery channel.
export async function reviewKickoff(dates:KickoffDate[],list:()=>Promise<SeasonRow[]>,
 contacts:(id:string)=>Contacts,active:()=>boolean){
 if(!active()||!dates.length||dates.length>kickoffLimit)throw new ReminderChanged()
 const rows=dates.map(d=>d.row)
 checkKickoffDates(rows,await list())
 const deliveries=await Promise.all(dates.map(async({row,awaiting})=>{
  const channel=contacts(row.id)
  const {alreadySent,recipients}=await channel.review()
  const allowed=new Set(awaiting.map(m=>m.id))
  const selected=recipients.filter(m=>allowed.has(m.id))
  const pending={requestId:crypto.randomUUID(),recipientIds:selected.map(m=>m.id)}
  const status=alreadySent?'already':selected.length?'ready':'empty'
  return {row,channel,pending,selected,status:status as Progress,count:0}
 }))
 if(!active())throw new ReminderChanged()
 let busy=false
 const snapshot=()=>deliveries.map(({row,selected,status,count})=>({row,selected,status,count}))
 return {
  snapshot,
  async send(){
   if(!active()||busy)throw new ReminderChanged()
   const open=deliveries.filter(d=>d.status==='ready'||d.status==='unconfirmed')
   if(!open.length||deliveries.some(d=>d.status==='changed'))return snapshot()
   busy=true
   try{
    const latest=await list()
    try{
     checkKickoffDates(open.map(d=>d.row),latest)
    }catch{
     for(const item of open)item.status='changed'
     return snapshot()
    }
    for(const item of open){
     if(!active())throw new ReminderChanged()
     try{
      item.count=await item.channel.send(item.pending)
      item.status='sent'
     }catch(error){
      item.status=error instanceof ReminderChanged?'changed':'unconfirmed'
      break
     }
    }
    return snapshot()
   }finally{busy=false}
  },
 }
}
