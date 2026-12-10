import {lineupRecord} from './native-captain-lineup-contract'
import {isValidCalendarDate,eventCalendarStart} from './calendar-date'
import {tournamentDraftRevision} from './native-tournament-draft-contract'
import {entryLeague} from './native-league-entry-contract'
import {normalizeEventCourt} from './tournament-event-desk'
import {scheduleChangeReason} from './native-schedule-change-contract'

export type DelayMatch={id:string;date:string;time:string;court:string;venue:string;a:string;b:string;players:string[];duration:number;canDelay:boolean}
export type WeatherContext={owner:string;source:'league'|'tournament';id:string;name:string;zone:string;revision:string;matches:DelayMatch[];receipt:string|null;startsOn?:string;endsOn?:string}
export type WeatherWrite=Pick<WeatherContext,'source'|'id'|'revision'>&{request:string;minutes:number;matches:string[];notify:boolean;reason?:string}
export function readWeatherWrite(value:unknown):WeatherWrite{
 const r=lineupRecord(value)
 if(Object.keys(r).sort().join('|')!==['source','id','revision','request','minutes','matches','notify',...(Object.hasOwn(r,'reason')?['reason']:[])].sort().join('|')||
  !['league','tournament'].includes(String(r.source))||!tournamentDraftRevision(r.request)||typeof r.revision!=='string'||!/^[a-f0-9]{32}$/.test(r.revision)||
  !Number.isSafeInteger(r.minutes)||Number(r.minutes)<1||Number(r.minutes)>1440||typeof r.notify!=='boolean'||!Array.isArray(r.matches)||r.matches.length<1||r.matches.length>50||
  r.matches.some(id=>typeof id!=='string'||!id||id.length>160)||new Set(r.matches).size!==r.matches.length)throw Error('Choose up to 50 matches and a delay of 1–1440 minutes.')
 const id=r.source==='league'?entryLeague(r.id):tournamentDraftRevision(r.id)?r.id:null
 if(!id)throw Error('Choose a competition.')
 return {source:r.source as WeatherWrite['source'],id,revision:r.revision,request:r.request,minutes:r.minutes as number,matches:[...r.matches].sort(),notify:r.notify,...(Object.hasOwn(r,'reason')?{reason:scheduleChangeReason(r.reason)}:{})}
}
export function shiftedMatch(match:DelayMatch,minutes:number):DelayMatch{
 if(!isValidCalendarDate(match.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(match.time))throw Error('Every selected match needs a saved start time.')
 const value=new Date(match.date+'T'+match.time+':00Z');value.setUTCMinutes(value.getUTCMinutes()+minutes)
 const stamp=value.toISOString()
 return {...match,date:stamp.slice(0,10),time:stamp.slice(11,16)}
}
export function reviewedWeatherDelay(context:WeatherContext,write:WeatherWrite,now:Date|null=new Date()){
 if(context.id!==write.id||context.source!==write.source||context.revision!==write.revision)throw Error('The schedule changed. Refresh before reviewing again.')
 const selected=new Set(write.matches),found=context.matches.filter(m=>selected.has(m.id))
 if(found.length!==selected.size||found.some(m=>!m.canDelay))throw Error('Choose unfinished matches that are available to move.')
 const moved=found.map(match=>({before:match,after:shiftedMatch(match,write.minutes)}))
 if(moved.some(({after})=>context.startsOn&&after.date<context.startsOn||context.endsOn&&after.date>context.endsOn))throw Error('Keep every selected match within this competition’s dates.')
 for(const {after} of moved){const start=eventCalendarStart(after.date,after.time,context.zone);if(!start||now&&start<=now)throw Error('Choose a future local time that exists in this competition’s time zone.')}
 const final=context.matches.map(match=>moved.find(m=>m.before.id===match.id)?.after??match)
 const minute=(m:DelayMatch)=>Date.parse(m.date+'T'+m.time+':00Z')/60000
 for(const changed of moved)for(const other of final){
  if(changed.after.id===other.id||!other.date||!other.time)continue
  const a=changed.after,b=other,overlap=minute(a)<minute(b)+b.duration&&minute(b)<minute(a)+a.duration
  if(!overlap)continue
  const sameVenue=a.venue.trim().toLocaleLowerCase()===b.venue.trim().toLocaleLowerCase()
  if(sameVenue&&(!a.court||!b.court||normalizeEventCourt(a.court)===normalizeEventCourt(b.court)))throw Error('A court is already booked in the reviewed schedule.')
  if(a.players.some(p=>b.players.includes(p)))throw Error('A player or team is already booked in the reviewed schedule.')
 }
 return moved
}
export function readWeatherContext(value:unknown,owner:string,source:WeatherContext['source'],id:string):WeatherContext{
 const r=lineupRecord(value)
 if(r.owner!==owner||r.source!==source||r.id!==id||!owner||typeof r.name!=='string'||r.name.length>240||typeof r.zone!=='string'||typeof r.revision!=='string'||!/^[a-f0-9]{32}$/.test(r.revision)||!Array.isArray(r.matches)||r.matches.length>8000||r.receipt!==null&&!tournamentDraftRevision(r.receipt))throw Error('Competition schedule unavailable.')
 try{new Intl.DateTimeFormat('en',{timeZone:r.zone})}catch{throw Error('Competition time zone unavailable.')}
 const matches:DelayMatch[]=r.matches.map(value=>{const m=lineupRecord(value);for(const field of ['id','date','time','court','venue','a','b'])if(typeof m[field]!=='string'||(m[field] as string).length>240)throw Error('Match details changed.');if(typeof m.canDelay!=='boolean'||typeof m.duration!=='number'||!Number.isInteger(m.duration)||m.duration<30||m.duration>360||!Array.isArray(m.players)||m.players.length>4||m.players.some(p=>typeof p!=='string'||p.length>200))throw Error('Match details changed.');return m as unknown as DelayMatch})
 if(new Set(matches.map(m=>m.id)).size!==matches.length)throw Error('Ambiguous match schedule.')
 for(const key of ['startsOn','endsOn'])if(r[key]!==undefined&&r[key]!==''&&!isValidCalendarDate(String(r[key])))throw Error('Competition dates changed.')
 return {owner,source,id,name:r.name,zone:r.zone,revision:r.revision,matches,receipt:r.receipt as string|null,...(r.startsOn!==undefined?{startsOn:r.startsOn as string}:{}),...(r.endsOn!==undefined?{endsOn:r.endsOn as string}:{})}
}
