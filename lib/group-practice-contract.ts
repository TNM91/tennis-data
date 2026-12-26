import { teamChatMessageId } from './team-chat-cursor'
import { updateTimestamp } from './native-updates-contract'

export type GroupPracticeReply = 'in' | 'out'
export const groupPracticeAlertsHeader='X-TenAceIQ-Group-Practice-Alerts'
export const groupPracticePushHeader='X-TenAceIQ-Practice-Push'
export const weeklyPracticeHeader='X-TenAceIQ-Weekly-Practice'
export const maxPracticeWeeks=6
export type PracticeAttendance={
  id:string;startsAt:string;court:string
  players:{id:string;name:string;attended:boolean|null}[]
}
export type WeeklyPractice={later:GroupPractice[];attendance:PracticeAttendance[]}
export const practiceLeads=[30,60,120,1440,0] as const
export type PracticeLead=typeof practiceLeads[number]
export type PracticeReminder={minutes:PracticeLead;version:string;muted:boolean;phone:boolean}
export const validPracticeLead=(value:unknown):value is PracticeLead=>practiceLeads.some(n=>n===value)
export type PracticeQueue = {
  waiting:number; held:number
  mine:{ticket:string;position:number;until:string|null;notice?:'paused'|'updates'|'phone'}|null
  reminder?:PracticeReminder
}
type PracticeFields = { startsAt: string; court: string; capacity: number }
export type GroupPracticeAction =
  | {action:'practice_join_dates';room:string;dates:{id:string;revision:string}[]}
  | {action:'practice_weeks';room:string;id:string;starts:string[];zone:string;court:string;capacity:number}
  | {action:'practice_attendance';room:string;id:string;player:string;previous:boolean|null;attended:boolean|null}
  | ({ action: 'practice_create'; room: string; id: string } & PracticeFields)
  | ({ action: 'practice_edit'; room: string; id: string; revision: string; request: string } & PracticeFields)
  | { action: 'practice_reply'; room: string; id: string; response: GroupPracticeReply }
  | { action: 'practice_cancel'; room: string; id: string }
  | { action:'practice_wait';room:string;id:string;revision:string }
  | { action:'practice_reminder';room:string;id:string;revision:string;version:string;minutes:PracticeLead }
  | { action:'practice_claim'|'practice_leave_queue';room:string;id:string;revision:string;ticket:string }
export type GroupPractice = {
  id: string
  revision?: string
  startsAt: string
  court: string
  capacity: number
  mine: GroupPracticeReply | null
  inCount: number
  players: { id: string; name: string }[]
  queue?:PracticeQueue
}

export function parseGroupPracticeAction(row: Record<string, unknown>): GroupPracticeAction | null {
  const action = row.action
  if(action==='practice_join_dates'){
    const invalid=()=>Error('Choose up to six different practices.')
    if(Object.keys(row).length!==3||!teamChatMessageId(row.room)||!Array.isArray(row.dates)||
       !row.dates.length||row.dates.length>maxPracticeWeeks)throw invalid()
    const seen=new Set<string>()
    const dates=row.dates.map(item=>{
      if(!item||Object.keys(item).length!==2||!teamChatMessageId(item.id)||!teamChatMessageId(item.revision))throw invalid()
      const id=item.id.toLowerCase()
      if(seen.has(id))throw invalid()
      seen.add(id)
      return {id,revision:item.revision.toLowerCase()}
    })
    return {action,room:row.room.toLowerCase(),dates}
  }
  if (action !== 'practice_create' && action !== 'practice_edit' && action !== 'practice_reply' && action !== 'practice_cancel'
    && action!=='practice_wait'&&action!=='practice_claim'&&action!=='practice_leave_queue'&&action!=='practice_reminder'
    && action!=='practice_weeks'&&action!=='practice_attendance') return null
  if (!teamChatMessageId(row.id) || !teamChatMessageId(row.room)) throw Error('Choose a group practice.')
  const target = { room: row.room.toLowerCase(), id: row.id.toLowerCase() }
  if(action==='practice_weeks'){
    const {starts,zone,court,capacity}=row
    if(Object.keys(row).length!==7||!Array.isArray(starts)||starts.length<2||starts.length>maxPracticeWeeks||
      !starts.every(updateTimestamp)||typeof zone!=='string'||zone.length>80||!/^(UTC|[a-zA-Z_]+\/[a-zA-Z_0-9+\/-]+)$/.test(zone)||
      typeof court!=='string'||!court.trim()||court.trim().length>120||/\p{Cc}/u.test(court)||
      typeof capacity!=='number'||!Number.isInteger(capacity)||capacity<2||capacity>32)
      throw Error('Check the dates, court and number of spots.')
    return {action,...target,starts,zone,court:court.trim(),capacity}
  }
  if(action==='practice_attendance'){
    const {player,previous,attended}=row
    if(Object.keys(row).length!==6||!teamChatMessageId(player)||(previous!==null&&typeof previous!=='boolean')||
      (attended!==null&&typeof attended!=='boolean')||previous===attended)throw Error('Check the player and attendance.')
    return {action,...target,player:player.toLowerCase(),previous,attended}
  }
  if(action==='practice_reminder'){
    if(Object.keys(row).length!==6||!teamChatMessageId(row.revision)||!teamChatMessageId(row.version)||!validPracticeLead(row.minutes))
      throw Error('Check your practice reminder.')
    return {action,...target,revision:row.revision.toLowerCase(),version:row.version.toLowerCase(),minutes:row.minutes}
  }
  if(action==='practice_wait'||action==='practice_claim'||action==='practice_leave_queue'){
    if(!teamChatMessageId(row.revision))throw Error('Refresh the practice.')
    const revision=row.revision.toLowerCase()
    if(action==='practice_wait'&&Object.keys(row).length===4)return {action,...target,revision}
    if(action!=='practice_wait'&&Object.keys(row).length===5&&teamChatMessageId(row.ticket))
      return {action,...target,revision,ticket:row.ticket.toLowerCase()}
    throw Error('Check the latest waitlist.')
  }
  if (action === 'practice_cancel' && Object.keys(row).length === 3) return {action,...target}
  if (action === 'practice_reply' && Object.keys(row).length === 4 && (row.response === 'in' || row.response === 'out')) {
    return {action,...target,response:row.response}
  }
  if (action === 'practice_create' || action === 'practice_edit') {
    const {startsAt,court,capacity} = row
    if (updateTimestamp(startsAt) && typeof court === 'string' && court.trim() &&
      court.trim().length <= 120 && !/\p{Cc}/u.test(court) && typeof capacity === 'number' &&
      Number.isInteger(capacity) && capacity >= 2 && capacity <= 32) {
      const fields = {...target,startsAt,court:court.trim(),capacity}
      if (action === 'practice_create' && Object.keys(row).length === 6) return {action,...fields}
      if (action === 'practice_edit' && Object.keys(row).length === 8 &&
        teamChatMessageId(row.revision) && teamChatMessageId(row.request) && row.revision.toLowerCase()!==row.request.toLowerCase()) {
        return {action,...fields,revision:row.revision.toLowerCase(),request:row.request.toLowerCase()}
      }
    }
  }
  throw Error('Check the time, court, and number of spots.')
}

export function groupPracticeStart(date: string,time: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) throw Error('Choose a date and time.')
  const local = new Date(date+'T'+time)
  const pad = (value: number) => String(value).padStart(2,'0')
  const roundTrip = `${local.getFullYear()}-${pad(local.getMonth()+1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`
  if (roundTrip !== date+'T'+time || local.getTime() <= Date.now()) throw Error('Choose an upcoming date and time.')
  return local.toISOString()
}

export function weeklyStarts(date:string,time:string,weeks:number){
  if(!Number.isInteger(weeks)||weeks<2||weeks>maxPracticeWeeks)throw Error('Choose 2 to 6 dates.')
  const first=new Date(groupPracticeStart(date,time))
  return Array.from({length:weeks},(_,index)=>{
    const local=new Date(first)
    local.setDate(first.getDate()+index*7)
    if(local.getHours()!==first.getHours()||local.getMinutes()!==first.getMinutes())
      throw Error('A clock change skips this time. Pick a different start time.')
    if(local.getTime()>Date.now()+365*86400000)throw Error('Choose dates within the next year.')
    return local.toISOString()
  })
}

export function readWeeklyPractice(value:unknown,first:GroupPractice|null,manage:boolean):WeeklyPractice{
  const invalid=()=>Error('Refresh the chat to check practice dates.')
  if(!value||typeof value!=='object')throw invalid()
  const {later,attendance}=value as WeeklyPractice
  if(!Array.isArray(later)||later.length>=maxPracticeWeeks||(!first&&later.length)||
    !Array.isArray(attendance)||attendance.length>maxPracticeWeeks)throw invalid()
  const seen=new Set(first?[first.id]:[])
  let previous=Date.parse(first?.startsAt??'')
  return {
    later:later.map(item=>{
      const plan=readGroupPractice(item)
      if(!plan?.revision||seen.has(plan.id)||Date.parse(plan.startsAt)<=previous)throw invalid()
      seen.add(plan.id)
      previous=Date.parse(plan.startsAt)
      return plan
    }),
    attendance:manage?attendance.map(item=>{
      if(!item||!teamChatMessageId(item.id)||seen.has(item.id)||!updateTimestamp(item.startsAt)||
        typeof item.court!=='string'||!item.court.trim()||item.court.length>120||
        !Array.isArray(item.players)||item.players.length>32)throw invalid()
      seen.add(item.id)
      const players=new Set<string>()
      return {id:item.id,startsAt:item.startsAt,court:item.court,players:item.players.map(player=>{
        if(!player||!teamChatMessageId(player.id)||players.has(player.id)||typeof player.name!=='string'||
          !player.name.trim()||player.name.length>100||(player.attended!==null&&typeof player.attended!=='boolean'))throw invalid()
        players.add(player.id)
        return {id:player.id,name:player.name,attended:player.attended}
      })}
    }):[],
  }
}

function readQueue(value:unknown,vacancies:number,startsAt:string,confirmed:boolean):PracticeQueue {
  const invalid=()=>Error('Refresh the group to check the waitlist.')
  if(!value||typeof value!=='object')throw invalid()
  const {waiting,held,mine,reminder}=value as PracticeQueue
  if(!Number.isSafeInteger(waiting)||waiting<0||!Number.isSafeInteger(held)||held<0||
     held>waiting||held>vacancies)throw invalid()
  if(reminder!==undefined){
    if(!confirmed||mine!==null||!reminder||!validPracticeLead(reminder.minutes)||!teamChatMessageId(reminder.version)
      ||typeof reminder.phone!=='boolean'||typeof reminder.muted!=='boolean')throw invalid()
    const {minutes,version,phone,muted}=reminder
    return {waiting,held,mine:null,reminder:{minutes,version,phone,muted}}
  }
  if(mine===null)return {waiting,held,mine:null}
  if(!mine||!teamChatMessageId(mine.ticket)||!Number.isSafeInteger(mine.position)||
     mine.position<1||mine.position>waiting||(mine.until!==null&&
      (!updateTimestamp(mine.until)||Date.parse(mine.until)>Date.parse(startsAt))))throw invalid()
  const notice=mine.notice
  if(notice!==undefined&&notice!=='paused'&&notice!=='updates'&&notice!=='phone')throw invalid()
  return {waiting,held,mine:{ticket:mine.ticket,position:mine.position,until:mine.until,...(notice?{notice}:{})}}
}

export function readGroupPractice(value: unknown): GroupPractice | null {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('Practice details changed.')
  const row = value as Record<string, unknown>
  const {id,revision,startsAt,court,capacity,mine,inCount,players} = row
  if (!teamChatMessageId(id) || !updateTimestamp(startsAt) || typeof court !== 'string' || !court.trim() ||
    court.length > 120 || typeof capacity !== 'number' || !Number.isInteger(capacity) || capacity < 2 || capacity > 32 ||
    (mine !== 'in' && mine !== 'out' && mine !== null) ||
    typeof inCount !== 'number' || !Number.isInteger(inCount) || inCount < 0 || inCount > capacity ||
    !Array.isArray(players) || players.length > inCount ||
    players.some(player => !teamChatMessageId(player?.id) || typeof player?.name !== 'string' || !player.name.trim() ||
      player.name.length > 100) || new Set(players.map(player=>player.id)).size !== players.length) {
    throw Error('Practice details changed.')
  }
  if (revision !== undefined && !teamChatMessageId(revision)) throw Error('Practice details changed.')
  const queue=revision&&row.queue!==undefined?readQueue(row.queue,capacity-inCount,startsAt,mine==='in'):undefined
  return {id,revision,startsAt,court,capacity,mine,inCount,players:players.map(player=>({id:player.id,name:player.name})),
    ...(queue?{queue}:{})}
}
