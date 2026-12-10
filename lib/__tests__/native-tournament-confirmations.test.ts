import {expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {tournamentOverviewFromRaw,readTournamentOverview} from '../native-tournament-overview'
import {readTournamentConfirmations,tournamentConfirmationMatches,loadTournamentConfirmations} from '../native-tournament-confirmations'
import {tournamentAttention} from '../native-tournament-attention'
const owner='10000000-0000-4000-8000-000000000001',event='10000000-0000-4000-8000-000000000002'
const division=(n:number)=>'tiq-native-division-10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const overview=()=>tournamentOverviewFromRaw({revision:'1'.repeat(32),receipt:null,plan:{id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision:'1'.repeat(32),divisions:[1,2].map(i=>({id:division(i),name:'Division '+i,status:'scheduled',format:'round_robin',entrants:['A'+i,'B'+i],pending:0,results:{},schedule:{'r1-m1':{date:'2099-06-06',time:'10:00',court:String(i)}}}))},arrivals:[],calls:[],entries:[]},owner,event)
const confirmations=()=>({available:true,matches:[1,2].map(i=>({division:division(i),match:'r1-m1',groups:[{name:'A'+i,state:i===1?'confirmed':'changed'},{name:'B'+i,state:i===1?'pending':'unlinked'}]}))})

it('binds complete confirmation coverage to exact divisions, opponents and actionable schedules',()=>{
 const value=overview();value.confirmations=readTournamentConfirmations(confirmations(),value)
 expect(readTournamentOverview(value,owner,event)).toEqual(value)
 expect(tournamentAttention(value).filter(i=>i.target.kind==='confirmation').map(i=>i.label)).toEqual(['Review schedule confirmations (1)','Review schedule reconfirmation'])
 for(const phase of ['called','on_court','finished'] as const){const copy=overview();copy.divisions[0].matches[0].phase=phase;expect(tournamentConfirmationMatches(copy)).toHaveLength(1)}
 const copy=overview();copy.divisions[0].matches[0].ready=false;expect(tournamentConfirmationMatches(copy)).toHaveLength(1)
 copy.divisions[1].matches[0].court='';expect(tournamentConfirmationMatches(copy)).toHaveLength(0)
})
it('rejects partial, duplicate, foreign or re-paired summaries instead of inferring zero',()=>{
 const value=overview(),valid=confirmations()
 for(const bad of [
  {...valid,matches:valid.matches.slice(0,1)}, {...valid,matches:[valid.matches[0],valid.matches[0]]},
  {...valid,matches:[{...valid.matches[0],division:division(9)},valid.matches[1]]},
  {...valid,matches:[{...valid.matches[0],groups:[{name:'Old partner',state:'confirmed'},valid.matches[0].groups[1]]},valid.matches[1]]},
  {...valid,available:false}, {...valid,matches:valid.matches.map(m=>({...m,groups:m.groups.map(g=>({...g,state:'unknown'}))}))},
 ])expect(()=>readTournamentConfirmations(bad,value)).toThrow()
 expect(readTournamentConfirmations({available:false,matches:[]},value)).toEqual({available:false,matches:[]})
 expect(tournamentAttention({...value,confirmations:{available:false,matches:[]}}).some(i=>i.target.kind==='confirmation')).toBe(false)
})
it('uses a single non-retrying scoped read and rejects stale or failed replies',async()=>{
 const value=overview(),retry=vi.fn().mockResolvedValue({data:{revision:value.revision,matches:confirmations().matches},error:null}),abortSignal=vi.fn().mockReturnValue({retry}),rpc=vi.fn().mockReturnValue({abortSignal}),db={rpc} as unknown as SupabaseClient,signal=AbortSignal.timeout(1000)
 expect((await loadTournamentConfirmations(db,value,signal)).matches).toHaveLength(2)
 expect(rpc).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledWith('native_tournament_confirmations',{p_owner:owner,p_event:event,p_expected:value.revision,p_matches:[1,2].map(i=>({division:division(i),match:'r1-m1',sides:['A'+i,'B'+i]}))})
 expect(abortSignal).toHaveBeenCalledWith(signal);expect(retry).toHaveBeenCalledWith(false)
 retry.mockResolvedValue({data:{revision:'2'.repeat(32),matches:confirmations().matches},error:null})
 await expect(loadTournamentConfirmations(db,value,signal)).rejects.toThrow()
 retry.mockResolvedValue({data:null,error:{message:'unavailable'}});await expect(loadTournamentConfirmations(db,value,signal)).rejects.toThrow()
})
