import {it,expect} from 'vitest'
import {openPracticeCalendarTicket,sealPracticeCalendarTicket,practiceCalendarTicketLifetime} from '../player-practice-calendar-ticket'
const secret='synthetic-calendar-secret-not-a-real-service-key',now=Date.parse('2026-12-03T12:00:00Z')
const value={owner:'11111111-1111-4111-8111-111111111111',eventId:'44444444-4444-4444-8444-444444444444',revision:'2026-12-03T10:00:00.123456+00:00',scope:{teamName:'Private Aces',leagueName:'Private season',flight:'4.0'}}
it('creates an opaque, purpose-bound, short-lived calendar ticket with no durable database grant',()=>{
 const a=sealPracticeCalendarTicket(value,secret,now),b=sealPracticeCalendarTicket(value,secret,now)
 expect(a.ticket).not.toBe(b.ticket)
 expect(a.expiresAt).toBe(new Date(now+practiceCalendarTicketLifetime).toISOString())
 expect(openPracticeCalendarTicket(a.ticket,secret,now)).toMatchObject(value)
 for(const text of ['Private','11111111','44444444','2026-12'])expect(a.ticket).not.toContain(text)
 expect(openPracticeCalendarTicket(a.ticket,secret,now+practiceCalendarTicketLifetime)).toBeNull()
 expect(openPracticeCalendarTicket(a.ticket,secret,now-6000)).toBeNull()
})
it('rejects tampering, wrong keys, noncanonical encodings and malformed input',()=>{
 const {ticket}=sealPracticeCalendarTicket(value,secret,now),parts=ticket.split('.')
 parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1)
 for(const token of [parts.join('.'),ticket+'=',ticket+'.extra','1.bad.bad.bad','x'.repeat(2401)])expect(openPracticeCalendarTicket(token,secret,now)).toBeNull()
 expect(openPracticeCalendarTicket(ticket,secret+'other',now)).toBeNull()
 expect(()=>sealPracticeCalendarTicket({...value,owner:'wrong'},secret,now)).toThrow()
 expect(()=>sealPracticeCalendarTicket({...value,scope:{...value.scope,teamName:'Aces\nInjected'}},secret,now)).toThrow()
 expect(()=>sealPracticeCalendarTicket(value,'short',now)).toThrow()
})

it('supports the full allowed Unicode team scope within the bounded encrypted ticket',()=>{
 const scope={teamName:'A'+'界'.repeat(159),leagueName:'界'.repeat(160),flight:'界'.repeat(120)}
 const {ticket}=sealPracticeCalendarTicket({...value,scope},secret,now)
 expect(ticket.length).toBeLessThan(3000)
 expect(openPracticeCalendarTicket(ticket,secret,now)?.scope).toEqual(scope)
})
