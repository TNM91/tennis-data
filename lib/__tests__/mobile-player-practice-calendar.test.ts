import {it,expect} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerPractice} from '../native-player-practice-contract'
import {requestPlayerPracticeCalendar} from '../../mobile/src/player-practice-calendar-data'
import {sealPracticeCalendarTicket} from '../player-practice-calendar-ticket'
const owner='11111111-1111-4111-8111-111111111111',eventId='44444444-4444-4444-8444-444444444444',updatedAt='2026-12-03T10:00:00Z'
const scope={teamName:'Aces',leagueName:'City',flight:'4.0'},practice={id:eventId,updatedAt} as PlayerPractice
const client=(user=owner)=>({auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'synthetic-private-bearer'}},error:null})}} as unknown as SupabaseClient)
const url='https://www.tenaceiq.com/api/mobile/practices/calendar.ics?ticket=1.'+'I'.repeat(16)+'.'+'A'.repeat(64)+'.'+'T'.repeat(22)
const response=(icsUrl=url)=>({status:200,headers:{},url:'',data:{ok:true,owner,eventId,eventUpdatedAt:updatedAt,expiresAt:'2026-12-03T10:02:00Z',icsUrl}})
it('prepares one scoped calendar file without sending a private note or putting the session in a URL',async()=>{
 let calls=0
 expect(await requestPlayerPracticeCalendar(client(),owner,()=>true,scope,practice,async options=>{
  calls++;expect(options.data).toEqual({eventId,eventUpdatedAt:updatedAt})
  expect(options.url).not.toContain('synthetic-private-bearer')
  expect(options.headers?.Authorization).toBe('Bearer synthetic-private-bearer')
  expect(options.disableRedirects).toBe(true)
  expect(options.headers?.['Cache-Control']).toBe('no-store')
  return response()
 })).toBe(url)
 expect(calls).toBe(1)
})
it('rejects crossed accounts, late results and mismatched practice receipts',async()=>{
 let calls=0,current=true
 await expect(requestPlayerPracticeCalendar(client('other'),owner,()=>true,scope,practice,async()=>{calls++;return response()})).rejects.toThrow()
 expect(calls).toBe(0)
 await expect(requestPlayerPracticeCalendar(client(),owner,()=>current,scope,practice,async()=>{current=false;return response()})).rejects.toThrow()
 for(const changed of [{owner:'other'},{eventId:'other'},{eventUpdatedAt:'2026-12-04T10:00:00Z'}])await expect(requestPlayerPracticeCalendar(client(),owner,()=>true,scope,practice,async()=>({...response(),data:{...response().data,...changed}}))).rejects.toThrow()
})
it('never opens an untrusted, redirected, malformed or extra-parameter calendar URL',async()=>{
 for(const unsafe of [url.replace('www.tenaceiq.com','evil.invalid'),url.replace('https:','http:'),url+'&extra=1',url+'&ticket=second',url+'#fragment',url.replace('/practices/','/other/'),url.replace('ticket=1.','ticket=2.')])await expect(requestPlayerPracticeCalendar(client(),owner,()=>true,scope,practice,async()=>response(unsafe))).rejects.toThrow()
})
it('accepts a server-issued export for the full allowed Unicode team scope',async()=>{
 const unicodeScope={teamName:'A'+'界'.repeat(159),leagueName:'界'.repeat(160),flight:'界'.repeat(120)}
 const grant=sealPracticeCalendarTicket({owner,eventId,revision:updatedAt,scope:unicodeScope},'synthetic-calendar-secret-not-a-real-service-key')
 const href='https://www.tenaceiq.com/api/mobile/practices/calendar.ics?'+new URLSearchParams({ticket:grant.ticket})
 expect(await requestPlayerPracticeCalendar(client(),owner,()=>true,unicodeScope,practice,async()=>response(href))).toBe(href)
})
