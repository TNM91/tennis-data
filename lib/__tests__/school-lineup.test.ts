import {expect,it} from 'vitest'
import {schoolRequest} from '../school-dashboard'
import {openings,planningView,suggest,type Candidate,type Pool} from '../school-lineup'
import type {Matches,Meet} from '../school-match'

const id=(n:number)=>n.toString(16).padStart(8,'0')+'-0123-4123-9123-123456789012'
const players=Array.from({length:125},(_,i):Candidate=>({handle:id(i),sw:0,sl:0,dw:0,dl:0,form:''}))
const members=players.map(p=>({handle:p.handle,hint:'Al•••'}))
const d:Meet={post:id(203),lines:[],members,totals:[],editable:true,started:false,closed:false,revision:0,starts:'2030-01-01'}
const m:Matches={enabled:true,consent:null,personal:null,code:null,season:[],shared:false,recent:[],detail:d}
const pool:Pool={kind:'staff',players,pairs:[]}
const action={intent:'saveLineup',action:'school',scope:id(1024),post:d.post,squad:'varsity',revision:0,mode:'best'}
it('fills ten courts from 125 available athletes within the mobile request budget',()=>{
 const slots=suggest(openings(d,pool),0,10,'balanced')
 expect(slots).toHaveLength(10)
 expect(new Set(slots.flatMap(s=>[s.player,s.partner])).size).toBe(20)
 expect(JSON.stringify({...action,slots}).length).toBeLessThan(2048)
 expect(schoolRequest({...action,slots})).toEqual({...action,slots})
 const line={...slots[0],id:id(301),doubles:true,games:'',mode:'one',squad:'jv'} as const
 const free=openings({...d,lines:[line]},pool)
 expect(free.players).toHaveLength(123)
 expect(suggest(free,5,5,'rotate')).toEqual([])
 const next=suggest(free,5,4,'rotate')
 expect(next.map(s=>s.court)).toEqual([2,3,4,5,6,7,8,9,10])
 expect(next.flatMap(s=>[s.player,s.partner]).filter(Boolean)).toEqual(expect.arrayContaining(players.slice(2,15).map(p=>p.handle)))
 for(const invalid of [[],[slots[0],slots[0]],[slots[0],{...slots[1],partner:slots[0].player}],
   [{...slots[0],court:11}],[{...slots[0],email:'private'}]])expect(schoolRequest({...action,slots:invalid})).toBeNull()
})
it('prioritizes doubles chemistry, recent form and court rotation without silently filling shortages',()=>{
 const roster=players.slice(0,4).map((p,i)=>i===1?{...p,sw:5,form:'WWWWW'}:i>1?{...p,dw:4,form:'WWWW'}:p)
 const data:Pool={...pool,players:roster,pairs:[{a:id(2),b:id(3),won:4,lost:0}]}
 const free=openings(d,data)
 expect(suggest(free,1,1,'balanced')).toEqual([{court:1,player:id(1),partner:null},{court:2,player:id(2),partner:id(3)}])
 expect(suggest(free,1,0,'form')[0].player).toBe(id(1))
 expect(suggest(free,1,0,'rotate')[0].player).toBe(id(0))
 expect(suggest(free,1,2,'balanced')).toEqual([])
 expect(planningView(data,'staff',m)).toEqual(data)
 expect(()=>planningView(data,'guardian',m)).toThrow()
 expect(()=>planningView({...data,players:roster.slice(0,3)},'staff',m)).toThrow()
 expect(()=>planningView({...pool,players:[players[0],players[0]]},'staff',m)).toThrow()
 expect(()=>planningView(data,'staff',{...m,detail:{...d,started:true}})).toThrow()
})
it('accepts only a specific reply revision and never projects a roster into family access',()=>{
 const update={intent:'lineupConsent',action:'school',scope:id(7),post:d.post,revision:2,enabled:true}
 expect(schoolRequest(update)).toEqual(update)
 expect(schoolRequest({...update,revision:0})).toBeNull()
 expect(schoolRequest({...update,player:id(7)})).toBeNull()
 const hidden={kind:'family',ready:false,revision:2,consent:false} as const
 const raw={...hidden,players}
 expect(planningView(raw,'guardian',m)).toEqual(hidden)
 expect(()=>planningView(raw,'athlete',m)).toThrow()
 expect(()=>planningView({...raw,ready:true},'guardian',m)).toThrow()
})
