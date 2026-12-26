import {teamChatMessageId} from './team-chat-cursor'
import {updateTimestamp} from './native-updates-contract'

export const groupPracticesHeader='X-TenAceIQ-Group-Practices'
export const groupPracticesWarning='Group practices couldn’t load. Refresh to check your sign-ups.'
export type CalendarGroupPractice={id:string;room:string;startsAt:string;title:string;court:string}

// Group practices have absolute start times. Leave the final local-day filter
// to the phone so the calendar never needs the player's location or time zone.
export function readCalendarGroupPractices(value:unknown,range:{from:string;to:string}):CalendarGroupPractice[]{
  if(!Array.isArray(value)||value.length>500)throw Error(groupPracticesWarning)
  const start=Date.parse(range.from+'T00:00:00Z')-86400000
  const end=Date.parse(range.to+'T00:00:00Z')+2*86400000
  const seen=new Set<string>()
  const label=(s:unknown)=>typeof s==='string'&&s.trim().length>0&&s.length<=120&&!/\p{Cc}/u.test(s)
  return value.map(item=>{
    if(!item||!teamChatMessageId(item.id)||!teamChatMessageId(item.room)||seen.has(item.id)||
       !label(item.title)||!label(item.court)||!updateTimestamp(item.startsAt)||
       Date.parse(item.startsAt)<start||Date.parse(item.startsAt)>=end)throw Error(groupPracticesWarning)
    seen.add(item.id)
    return {id:item.id,room:item.room,title:item.title.trim(),startsAt:item.startsAt,court:item.court.trim()}
  })
}
