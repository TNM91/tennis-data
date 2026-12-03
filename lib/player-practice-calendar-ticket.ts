import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto'
import type {TeamRoomScope} from './team-room'
import {practiceId,practiceStamp} from './native-player-practice-contract'

const purpose='tenaceiq/player-practice-calendar/v1'
export const practiceCalendarTicketLifetime=120_000
type CalendarTicket={version:1;owner:string;eventId:string;revision:string;scope:TeamRoomScope;issuedAt:number;expiresAt:number}
const plain=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v))
export function validPracticeCalendarScope(v:unknown):v is TeamRoomScope{
 if(!plain(v)||Object.keys(v).sort().join(',')!=='flight,leagueName,teamName')return false
 return (['teamName','leagueName','flight'] as const).every(key=>typeof v[key]==='string'&&v[key].length<=(key==='flight'?120:160)&&!/[\u0000-\u001f\u007f]/.test(v[key])&&(key==='flight'||Boolean(v[key].trim())))
}
function key(secret:string){if(secret.trim().length<32)throw Error('Calendar service unavailable.');return createHash('sha256').update(purpose+'\0').update(secret.trim()).digest()}
const decode=(s:string)=>{if(!s||!/^[\w-]+$/.test(s))throw Error('Invalid calendar ticket.');const b=Buffer.from(s,'base64url');if(b.toString('base64url')!==s)throw Error('Invalid calendar ticket.');return b}

export function sealPracticeCalendarTicket(value:Pick<CalendarTicket,'owner'|'eventId'|'revision'|'scope'>,secret:string,now=Date.now()){
 if(!practiceId(value.owner)||!practiceId(value.eventId)||!practiceStamp(value.revision)||!validPracticeCalendarScope(value.scope)||!Number.isSafeInteger(now+practiceCalendarTicketLifetime)||now<0)throw Error('Invalid calendar ticket.')
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret),iv)
 cipher.setAAD(Buffer.from(purpose))
 const payload:CalendarTicket={version:1,owner:value.owner,eventId:value.eventId,revision:value.revision,scope:value.scope,issuedAt:now,expiresAt:now+practiceCalendarTicketLifetime}
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()])
 if(encrypted.length>2048)throw Error('Calendar ticket is too large.')
 return {ticket:['1',iv.toString('base64url'),encrypted.toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.'),expiresAt:new Date(payload.expiresAt).toISOString()}
}

export function openPracticeCalendarTicket(ticket:string,secret:string,now=Date.now()):CalendarTicket|null{
 try{
  if(ticket.length>3000)return null
  const parts=ticket.split('.');if(parts.length!==4||parts[0]!=='1')return null
  const iv=decode(parts[1]),encrypted=decode(parts[2]),tag=decode(parts[3]);if(iv.length!==12||tag.length!==16||encrypted.length>2048)return null
  const decipher=createDecipheriv('aes-256-gcm',key(secret),iv);decipher.setAAD(Buffer.from(purpose));decipher.setAuthTag(tag)
  const payload:unknown=JSON.parse(Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8'))
  if(!plain(payload)||!Number.isSafeInteger(now)||now<0)return null
  if(Object.keys(payload).sort().join(',')!=='eventId,expiresAt,issuedAt,owner,revision,scope,version'||payload.version!==1)return null
  if(!practiceId(payload.owner)||!practiceId(payload.eventId)||!practiceStamp(payload.revision)||!validPracticeCalendarScope(payload.scope))return null
  if(typeof payload.issuedAt!=='number'||typeof payload.expiresAt!=='number')return null
  if(!Number.isSafeInteger(payload.issuedAt)||!Number.isSafeInteger(payload.expiresAt))return null
  if(payload.expiresAt-payload.issuedAt!==practiceCalendarTicketLifetime)return null
  if(payload.issuedAt>now+5000||payload.expiresAt<=now)return null
  return payload as CalendarTicket
 }catch{return null}
}
