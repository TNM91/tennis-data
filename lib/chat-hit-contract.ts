import { hittingPlanStart, hittingPlanTimeZone } from './hitting-plan'
import { listedHittingClub } from './hitting-clubs'
import { updateTimestamp } from './native-updates-contract'
import { teamChatMessageId } from './team-chat-cursor'

type HitTime = { date: string; time: string; clubId: string }
export type ChatHitAction =
  | ({ action: 'hit_propose'; room: string; id: string; offeredStarts?:string[];matchedPlayer?:string;courtNumber?:number } & HitTime)
  | ({ action: 'hit_suggest'; room: string; id: string; replaces: string } & HitTime)
  | { action: 'hit_reply'; room: string; id: string; response: 'accepted' | 'declined'; choice?:string }
  | { action: 'hit_cancel'; room: string; id: string }

const hitStatuses = ['proposed', 'accepted', 'declined', 'cancelled'] as const
export type ChatHit = HitTime & {
  courtNumber?:number
  room: string; id: string; startsAt: string; proposedBy: string; status: typeof hitStatuses[number]; offeredStarts?:string[]
}
export type CalendarChatHit = ChatHit & { partner: string }
export const chatHitsHeader = 'X-TenAceIQ-Chat-Hits'
export const chatHitChangesHeader = 'X-TenAceIQ-Chat-Hit-Changes'

export function hitVenue(name:string,hit:Pick<ChatHit,'courtNumber'>){
  return hit.courtNumber?name+' · Court '+hit.courtNumber:name
}
function optionalCourt(value:unknown){
  if(value===undefined)return {}
  if(typeof value!=='number'||!Number.isInteger(value)||value<1||value>99)throw Error('Check the court number.')
  return {courtNumber:value}
}

const centralClock=new Intl.DateTimeFormat('en-CA',{
  timeZone:hittingPlanTimeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
})
function hitWallTime(start:Date){
  const wall=Object.fromEntries(centralClock.formatToParts(start).map(p=>[p.type,p.value]))
  return {date:`${wall.year}-${wall.month}-${wall.day}`,time:`${wall.hour}:${wall.minute}`}
}

// Match the minute precision and DST convention used by single proposals.
export function hitOption(value:unknown) {
  if(!updateTimestamp(value)||!/:00(?:\.0+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))throw Error('Check the proposed times.')
  const start=new Date(value)
  const slot=hitWallTime(start)
  if(hittingPlanStart(slot)?.getTime()!==start.getTime())throw Error('Check the proposed times.')
  return {...slot,startsAt:start.toISOString()}
}

function readOfferedStarts(value:unknown,primary:number){
  if(!Array.isArray(value)||value.length<2||value.length>3)throw Error('Offer two or three times.')
  const starts=value.map(raw=>hitOption(raw).startsAt)
  if(starts.some((iso,i)=>i>0&&starts[i-1]>=iso)||Date.parse(starts[starts.length-1])!==primary)
    throw Error('Choose different times for this hit.')
  return starts
}

export function readHitTime(value: Record<string, unknown>): HitTime {
  const { date, time, clubId } = value
  const club = listedHittingClub(clubId)
  if (!club || typeof date !== 'string' || typeof time !== 'string' || !hittingPlanStart({date,time})) {
    throw Error('Choose a listed club and a valid Central start time.')
  }
  return { date, time, clubId: club.id }
}

export function parseChatHitAction(value: Record<string, unknown>): ChatHitAction | null {
  const { action, room, id, response } = value
  if (action!=='hit_propose' && action!=='hit_suggest' && action!=='hit_reply' && action!=='hit_cancel') return null
  if (!teamChatMessageId(room) || !teamChatMessageId(id)) throw Error('Open the hitting plan again.')
  const target = { room: room.toLowerCase(), id: id.toLowerCase() }
  const size = Object.keys(value).length
  if(action==='hit_propose'&&teamChatMessageId(value.matchedPlayer)&&size===(value.courtNumber===undefined?7:8)){
    return {action,...target,...readHitTime(value),matchedPlayer:value.matchedPlayer.toLowerCase(),...optionalCourt(value.courtNumber)}
  }
  if(action==='hit_propose'&&size===7&&value.offeredStarts!==undefined){
    const time=readHitTime(value)
    return {action,...target,...time,offeredStarts:readOfferedStarts(value.offeredStarts,hittingPlanStart(time)!.getTime())}
  }
  if(action==='hit_reply'&&response==='accepted'&&size===5&&value.choice!==undefined)
    return {action,...target,response,choice:hitOption(value.choice).startsAt}
  if (action==='hit_propose' && size===6) return { action, ...target, ...readHitTime(value) }
  if (action==='hit_suggest' && size===7 && teamChatMessageId(value.replaces) && value.replaces.toLowerCase()!==target.id) {
    return { action, ...target, replaces:value.replaces.toLowerCase(), ...readHitTime(value) }
  }
  if (action==='hit_reply' && size===4 && (response==='accepted' || response==='declined')) return { action, ...target, response }
  if (action==='hit_cancel' && size===3) return { action, ...target }
  throw Error('Review the hitting plan before trying again.')
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error('Hitting plans couldn’t load.')
  return value as Record<string, unknown>
}

export function readChatHit(value: unknown): ChatHit {
  const row = record(value)
  const { id, room, startsAt, proposedBy, status } = row
  const time = readHitTime(row)
  if (!teamChatMessageId(id) || !teamChatMessageId(room) || !teamChatMessageId(proposedBy) ||
      !hitStatuses.some(candidate=>candidate===status) || !updateTimestamp(startsAt)) throw Error('Hitting plans couldn’t load.')
  const wall=hitWallTime(new Date(startsAt))
  if (wall.date!==time.date || wall.time!==time.time) throw Error('Hitting plan time changed.')
  const offeredStarts=status==='proposed'&&row.offeredStarts!==undefined?readOfferedStarts(row.offeredStarts,Date.parse(startsAt)):undefined
  return { ...time, ...optionalCourt(row.courtNumber), id, room, startsAt, proposedBy, status:status as ChatHit['status'],...(offeredStarts?{offeredStarts}:{}) }
}

export function readCalendarChatHits(value: unknown, from: string, to: string): CalendarChatHit[] {
  if (!Array.isArray(value) || value.length>100) throw Error('Hitting plans couldn’t load.')
  const seen = new Set<string>()
  return value.map(raw=>{
    const row = record(raw), plan = readChatHit(row), partner = row.partner
    if (plan.status!=='accepted' || plan.date<from || plan.date>to || seen.has(plan.id) ||
        typeof partner!=='string' || !partner.trim() || partner.length>100 || /\p{Cc}/u.test(partner)) throw Error('Hitting plans couldn’t load.')
    seen.add(plan.id)
    return {...plan,partner}
  })
}
