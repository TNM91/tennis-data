import {it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadTournamentProgress} from '../native-tournament-progress'
import {tournamentSnapshot} from '../../tests/fixtures/native-tournaments'
import {tournamentMyEvent} from '../../mobile/src/tournament-my-event'

function fixture(){
 const detail=tournamentSnapshot('event-one','division-one').detail!
 detail.root.id='tiq-native-event-10000000-0000-4000-8000-000000000001';detail.active!.id='tiq-native-division-10000000-0000-4000-8000-000000000002';detail.active!.parentId=detail.root.id
 const m=detail.matches[1],call={event_id:detail.root.id,tournament_id:detail.active!.id,match_id:m.id,status:'called',side_a:m.a,side_b:m.b,slot:[m.date,m.time,m.court].join('|')}
 const rows=[call],filters:unknown[][]=[];let fail=false
 const db={from:vi.fn((table:string)=>{filters.push(['from',table]);const query={select:(columns:string)=>{filters.push(['select',columns]);return query},eq:(key:string,value:string)=>{filters.push(['eq',key,value]);return query},limit:(limit:number)=>{filters.push(['limit',limit]);return query},abortSignal:async()=>({data:rows,error:fail?{}:null})};return query})} as unknown as SupabaseClient
 return {detail,call,rows,db,filters,fail:()=>{fail=true}}
}
it('returns only a current court phase using bounded event and division reads',async()=>{
 const f=fixture(),result=await loadTournamentProgress(f.db,f.detail)
 expect(result.matches[1].courtStatus).toBe('called');expect(result.courtStatusAvailable).toBe(true)
 expect(f.filters).toContainEqual(['eq','event_id',f.detail.root.id]);expect(f.filters).toContainEqual(['eq','tournament_id',f.detail.active!.id]);expect(f.filters).toContainEqual(['limit',501])
 expect(result).not.toHaveProperty('calls')
 expect(tournamentMyEvent(result,'Alex Ace',false,'r2-m1').content).toContain('Called to court')
 expect(tournamentMyEvent(result,'Alex Ace',false,'r2-m1').content).not.toContain('published start has passed')
 expect(tournamentMyEvent(result,'Alex Ace',false).content).toContain('Court 1')
})
it.each(['slot','side_a','event_id','tournament_id'])('ignores stale or wrong-context %s',async key=>{
 const f=fixture();f.call[key as keyof typeof f.call]='other'
 expect((await loadTournamentProgress(f.db,f.detail)).matches[1].courtStatus).toBeUndefined()
})
it('never shows an active call over a final result or a completed division',async()=>{
 const f=fixture();f.detail.matches[1].winner=f.detail.matches[1].a
 const result=await loadTournamentProgress(f.db,f.detail)
 expect(result.matches[1].courtStatus).toBeUndefined()
 expect(tournamentMyEvent(result,'Alex Ace',false,'r2-m1').content).toContain('Finished')
 f.detail.matches[1].winner='';f.detail.active!.status='completed'
 expect((await loadTournamentProgress(f.db,f.detail)).matches[1].courtStatus).toBeUndefined()
})
it('preserves a readable draw when phase data is unavailable and never labels it current',async()=>{
 const f=fixture();f.fail();await expect(loadTournamentProgress(f.db,f.detail)).rejects.toThrow('unavailable')
 expect(tournamentMyEvent({...f.detail,courtStatusAvailable:false},'Alex Ace',false,'r2-m1').content).toContain('Court status unavailable')
})
