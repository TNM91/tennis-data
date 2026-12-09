import {lineupRecord} from './native-captain-lineup-contract'
import {courtAccountId} from './native-court-result-contract'

export type LeagueEntryContact={id:string;name:string;link:'captain'|'entrant'|'missing';self:boolean}
export type LeagueEntryReadiness={format:'team'|'individual';checkedAt:string;pending:number;morePending:boolean;contacts:LeagueEntryContact[];moreContacts:boolean}
export function readLeagueEntryReadiness(value:unknown,format:'team'|'individual'):LeagueEntryReadiness{
 const r=lineupRecord(value)
 if(r.format!==format||typeof r.checkedAt!=='string'||r.checkedAt.length>80||!Number.isFinite(Date.parse(r.checkedAt))||
  !Number.isInteger(r.pending)||Number(r.pending)<0||Number(r.pending)>100||typeof r.morePending!=='boolean'||
  r.morePending&&r.pending!==100||typeof r.moreContacts!=='boolean'||!Array.isArray(r.contacts)||r.contacts.length>100||r.moreContacts&&r.contacts.length!==100)throw Error('Entry readiness unavailable')
 const contacts=r.contacts.map((value):LeagueEntryContact=>{const c=lineupRecord(value)
  if(!courtAccountId(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>160||/[\u0000-\u001f\u007f]/.test(c.name)||
   !['captain','entrant','missing'].includes(String(c.link))||format==='individual'&&c.link==='captain'||typeof c.self!=='boolean'||c.link==='missing'&&c.self)throw Error('Entry contact unavailable')
  return {id:c.id,name:c.name,link:c.link as LeagueEntryContact['link'],self:c.self}
 })
 if(new Set(contacts.map(c=>c.id)).size!==contacts.length)throw Error('Ambiguous entry contacts')
 return {format,checkedAt:r.checkedAt,pending:Number(r.pending),morePending:r.morePending,contacts,moreContacts:r.moreContacts}
}
export const missingLeagueEntryContacts=(r:LeagueEntryReadiness)=>r.contacts.filter(c=>r.format==='team'?c.link!=='captain':c.link==='missing')
