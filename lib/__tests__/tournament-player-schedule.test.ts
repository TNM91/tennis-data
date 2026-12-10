import {expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {ScheduleAcknowledgement} from '../native-schedule-acknowledgement'
import {tournamentPlayerScheduleState,matchesTournamentPlayerSchedule,type TournamentPlayerSchedule} from '../tournament-player-schedule'
import {readTournamentPlayerConfirmation} from '../../mobile/src/tournament-player-confirmation'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import {tournamentSnapshot,tournamentOwner as owner} from '../../tests/fixtures/native-tournaments'
import {tournamentMyEvent} from '../../mobile/src/tournament-my-event'

const division='tiq-native-division-10000000-0000-4000-8000-000000000002'
const expected:TournamentPlayerSchedule={resource:division+':r2-m1',match:'r2-m1',sides:['Alex Ace','Jordan Serve'],date:'2026-11-15',time:'10:00',court:'1',zone:'America/Chicago'}
const confirmation=():ScheduleAcknowledgement=>({owner,source:'tournament',resource:expected.resource,title:expected.sides.join(' vs '),revision:'a'.repeat(32),snapshot:{date:expected.date,time:expected.time,court:expected.court,zone:expected.zone,endTime:'',facility:'Northside Tennis',status:'scheduled'},open:true,canAcknowledge:true,manager:false,acknowledged:false,previouslyAcknowledged:false,acknowledgedAt:null,groups:[]})

it('distinguishes never confirmed, changed and confirmed without inventing old schedule details',()=>{
 const c=confirmation()
 expect(tournamentPlayerScheduleState(expected,c)).toBe('unconfirmed')
 c.previouslyAcknowledged=true
 expect(tournamentPlayerScheduleState(expected,c)).toBe('changed')
 c.acknowledged=true
 expect(tournamentPlayerScheduleState(expected,c)).toBe('confirmed')
})
it.each(['date','time','court','zone'] as const)('withholds status for a raced %s read',field=>{
 const c=confirmation();c.acknowledged=true;c.snapshot[field]='different'
 expect(matchesTournamentPlayerSchedule(expected,c)).toBe(false)
 expect(tournamentPlayerScheduleState(expected,c)).toBe('unavailable')
})
it.each(['resource','title','source','open','canAcknowledge'] as const)('rejects mismatched or closed %s',field=>{
 const c=confirmation();c.acknowledged=true
 if(field==='open'||field==='canAcknowledge')c[field]=false
 else if(field==='source')c.source='league'
 else c[field]='different'
 expect(tournamentPlayerScheduleState(expected,c)).toBe('unavailable')
})
it('reads only the selected account and resource without writing when a card opens',async()=>{
 const c=confirmation(),client={auth:{getSession:vi.fn(async()=>({data:{session:{user:{id:owner},access_token:'fixture-token'}}}))}} as unknown as SupabaseClient
 const send=vi.fn<ScenarioSend>(async o=>({status:200,data:{ok:true,scope:'first-party',confirmation:c},headers:{},url:o.url}))
 expect(await readTournamentPlayerConfirmation(client,owner,()=>true,expected.resource,send)).toEqual(c)
 const request=send.mock.calls[0][0]
 expect(request.method).toBe('GET');expect(request.data).toBeUndefined()
 expect(new URL(request.url).searchParams.get('resource')).toBe(expected.resource)
 expect(request.webFetchExtra?.cache).toBe('no-store');expect(request.disableRedirects).toBe(true)
 expect(client.auth.getSession).toHaveBeenCalledTimes(2)
})
it('rejects a late account switch, invalid resource and foreign confirmation',async()=>{
 let active=true
 const c=confirmation(),client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})}} as unknown as SupabaseClient
 const send=vi.fn<ScenarioSend>(async o=>{active=false;return {status:200,data:{ok:true,scope:'first-party',confirmation:c},headers:{},url:o.url}})
 await expect(readTournamentPlayerConfirmation(client,owner,()=>active,expected.resource,send)).rejects.toThrow()
 send.mockClear()
 await expect(readTournamentPlayerConfirmation(client,owner,()=>true,'wrong-resource',send)).rejects.toThrow()
 expect(send).not.toHaveBeenCalled()
 const foreign:ScenarioSend=async o=>({status:200,data:{ok:true,scope:'first-party',confirmation:{...c,owner:'other'}},headers:{},url:o.url})
 await expect(readTournamentPlayerConfirmation(client,owner,()=>true,expected.resource,foreign)).rejects.toThrow()
})
it('renders the notice only on an eligible current match and keeps incomplete schedules actionable through the desk',()=>{
 const detail=tournamentSnapshot('event-one','division-one').detail!
 detail.active!.id=division
 const card=tournamentMyEvent(detail,'Alex Ace',true,'r2-m1',undefined,'changed')
 expect(card.content).toContain('Schedule changed');expect(card.content).toContain('Review &amp; confirm')
 expect(card.playerSchedule).toEqual(expected)
 detail.matches[1].time=''
 expect(tournamentMyEvent(detail,'Alex Ace',true,'r2-m1',undefined,'changed').content).not.toContain('Schedule changed')
 detail.matches[1].winner='Alex Ace'
 expect(tournamentMyEvent(detail,'Alex Ace',true,'r2-m1',undefined,'changed').content).not.toContain('data-event-ack')
})
