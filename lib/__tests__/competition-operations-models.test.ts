import {it,expect} from 'vitest'
import {leagueRoundReadiness,leagueRoundReadinessHtml} from '../../mobile/src/league-round-readiness'
import {readWeatherWrite,reviewedWeatherDelay,type WeatherContext} from '../native-weather-delay'
import {tournamentDelayChanges} from '../native-weather-delay-server'
import {eventDayFromRaw,eventMatchPhase,type EventDay} from '../native-tournament-operations'

const owner='10000000-0000-4000-8000-000000000001',event='10000000-0000-4000-8000-000000000002',division='tiq-native-division-'+owner
const request='10000000-0000-4000-8000-000000000003',revision='1'.repeat(32)
const base={id:'a',date:'2099-06-06',time:'10:00',facility:'City Courts',a:'Aces',b:'Servers',status:'confirmed'}
it('prioritizes postponements and incomplete upcoming matches without inventing captain confirmations',()=>{
 const rows=leagueRoundReadiness([base,{...base,id:'b',time:'',facility:''},{...base,id:'c',status:'postponed'},{...base,id:'d',status:'completed'},{...base,id:'e',status:'proposed'},{...base,id:'f',date:'2020-01-01'}],'2099-06-01')
 expect(rows.map(r=>r.fixture.id)).toEqual(['c','b','e'])
 expect(rows[1].reasons).toEqual(['Time needed','Court or venue needed'])
 expect(rows[2].reasons).toEqual(['Awaiting confirmation'])
})
it('escapes league scheduling labels and explains the loaded schedule boundary',()=>{
 const markup=leagueRoundReadinessHtml({fixtures:[{...base,time:'',a:'<script>unsafe</script>'}],moreFixtures:true},'2099-06-01')
 expect(markup).toContain('&lt;script&gt;unsafe&lt;/script&gt;')
 expect(markup).not.toContain('<script>')
 expect(markup).toContain('Showing the loaded schedule')
})
const context:WeatherContext={owner,source:'tournament',id:event,name:'City Open',zone:'America/Chicago',revision,receipt:null,matches:[
 {id:'a',date:'2099-06-06',time:'10:00',court:'Court 01',venue:'Club',a:'A',b:'B',players:['a','b'],duration:60,canDelay:true},
 {id:'b',date:'2099-06-06',time:'11:00',court:'1',venue:'Club',a:'C',b:'D',players:['c','d'],duration:60,canDelay:true},
]}
const write=(matches=['a','b'],minutes=30)=>readWeatherWrite({source:'tournament',id:event,revision,request,matches,minutes,notify:true})
it('reviews a uniform move against the final schedule, allowing contiguous selected slots to move together',()=>{
 expect(reviewedWeatherDelay(context,write(),null).map(m=>m.after.time)).toEqual(['10:30','11:30'])
 expect(()=>reviewedWeatherDelay(context,write(['a']),null)).toThrow(/court/)
})
it('rejects duplicate, excessive, stale or unavailable selections and changed account scope',()=>{
 expect(()=>write(['a','a'])).toThrow()
 expect(()=>write(Array.from({length:51},(_,i)=>String(i)))).toThrow()
 expect(()=>write(['a'],0)).toThrow()
 expect(()=>reviewedWeatherDelay({...context,revision:'2'.repeat(32)},write(),null)).toThrow(/changed/)
 expect(()=>reviewedWeatherDelay(context,write(['missing']),null)).toThrow(/unfinished/)
 expect(()=>reviewedWeatherDelay({...context,matches:context.matches.map(m=>({...m,canDelay:false}))},write(),null)).toThrow(/unfinished/)
})
it('detects participant overlaps even on different courts and rolls midnight to the correct local calendar day',()=>{
 const linked={...context,matches:[context.matches[0],{...context.matches[1],court:'2',players:['a','d']}]}
 expect(()=>reviewedWeatherDelay(linked,write(['a']),null)).toThrow(/player/)
 const late={...context,matches:[{...context.matches[0],time:'23:45'}]}
 expect(reviewedWeatherDelay(late,write(['a'],30),null)[0].after).toMatchObject({date:'2099-06-07',time:'00:15'})
})
it('reuses draw validation so a delay cannot violate the next round rest interval',()=>{
 const data={id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision,
  divisions:[{id:division,name:'Singles',format:'single_elimination',status:'scheduled',entrants:['A','B','C','D'],pending:0,results:{},schedule:{
   'r1-m1':{date:'2099-06-06',time:'10:00',court:'1'},'r1-m2':{date:'2099-06-06',time:'10:00',court:'2'},'r2-m1':{date:'2099-06-06',time:'11:00',court:'1'},
  }}]}
 const raw={plan:data,revision,receipt:null}
 expect(()=>tournamentDelayChanges(raw,[{before:context.matches[0],after:{...context.matches[0],id:division+':r1-m1',time:'10:30'}}])).toThrow(/next round|conflicts/)
})
it('only presents current side-bound, slot-bound court calls as active and derives finished from the result',()=>{
 const match={id:'r1-m1',label:'Final',round:1,a:'A',b:'B',date:'2099-06-06',time:'10:00',court:'1',winner:'',score:''}
 const day={calls:[{match:match.id,status:'on_court',a:'A',b:'B',slot:'2099-06-06|10:00|1',version:'v'}],arrivals:[]} as unknown as EventDay
 expect(eventMatchPhase(day,match)).toBe('on_court')
 expect(eventMatchPhase(day,{...match,court:'2'})).toBe('waiting')
 expect(eventMatchPhase(day,{...match,winner:'A'})).toBe('finished')
})

it('uses the existing twenty-division tournament limit for the event desk',()=>{
 const divisions=Array.from({length:20},(_,i)=>({id:'tiq-native-division-20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:'Division '+(i+1),status:'scheduled',format:'round_robin',entrants:['A','B'],pending:0,results:{},schedule:{}}))
 const raw={revision,receipt:null,arrivals:[],calls:[],entries:[],plan:{id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision,divisions}}
 expect(eventDayFromRaw(raw,owner,event,divisions[19].id).plan.division).toBe(divisions[19].id)
 expect(()=>eventDayFromRaw({...raw,plan:{...raw.plan,divisions:[...divisions,{...divisions[0],id:'tiq-native-division-'+owner}]}},owner,event)).toThrow()
})
