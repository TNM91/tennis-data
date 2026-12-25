import {it,expect} from 'vitest'
import {schoolRequest} from '../school-dashboard'
import {coverOptions,eligible,rosterView,squadOpenings,type Roster} from '../school-squads'
import type {Matches,Meet,Line} from '../school-match'
import type {Pool} from '../school-lineup'

const id=(n:number)=>n.toString(16).padStart(8,'0')+'-1234-4321-9aaa-123456781234'
const members=Array.from({length:125},(_,i)=>({handle:id(i),hint:'Al•••'}))
const roster:Roster={revision:4,locked:false,members:members.map((p,i)=>({...p,eligibility:i===2?'hold':i===3?'varsity':i===4?'jv':'both'}))}
const court:Line={id:id(301),court:2,doubles:true,player:id(0),partner:id(1),games:'',mode:'best',squad:'jv'}
const d:Meet={revision:1,starts:'2029-02-01',post:id(501),started:false,editable:true,closed:false,totals:[],members,lines:[court]}
const m:Matches={enabled:true,consent:null,personal:null,code:null,season:[],shared:false,recent:[],detail:d}
const pool:Pool={kind:'staff',players:members.slice(1).map(({handle})=>({handle,form:'WWLL',dw:2,dl:2,sw:0,sl:0})),
 pairs:[{a:id(1),b:id(56),won:2,lost:0}]}
it('limits update scope and payload size for an appointment',()=>{
 const req={action:'school',scope:id(300),intent:'setSquad',revision:0,eligibility:'both',handles:members.slice(0,32).map(p=>p.handle)}
 expect(schoolRequest(req)).toEqual(req)
 expect(JSON.stringify(req).length).toBeLessThan(2048)
 for(const bad of [{handles:[]},{handles:[id(1),id(1)]},{eligibility:'staff'},{handles:[...req.handles,id(40)]},
  {revision:-1},{message:'private'}])expect(schoolRequest({...req,...bad})).toBeNull()
 const sub={action:'school',scope:req.scope,post:d.post,intent:'substitute',line:court.id,revision:1,seat:'player',handle:id(100)}
 expect(schoolRequest(sub)).toEqual(sub)
 for(const bad of [{seat:'bench'},{handle:'abc'},{partner:id(3)}])expect(schoolRequest({...sub,...bad})).toBeNull()
})
it('rejects family access, mismatched rosters and unauthorized data',()=>{
 expect(rosterView(roster,true,m,false)).toEqual(roster)
 expect(()=>rosterView(roster,false,m,false)).toThrow()
 expect(()=>rosterView({...roster,members:roster.members.slice(1)},true,m,false)).toThrow()
 expect(()=>rosterView({...roster,members:[{...roster.members[0],hint:'contact@email'}]},true,{...m,detail:null},true)).toThrow()
 expect(eligible(roster,'varsity',id(2))).toBe(false)
 expect(eligible(roster,'jv',id(3))).toBe(false)
 expect(eligible(roster,'varsity',id(4))).toBe(false)
 expect(eligible(roster,'varsity',id(999))).toBe(false)
 expect(squadOpenings(d,pool,roster,'jv').players).toHaveLength(121)
})
it('recommends a proven, eligible and unassigned partner and respects lineup locks',()=>{
 const picks=coverOptions(d,pool,roster,court,'player')
 expect(picks.map(p=>p.handle)).toEqual([id(56),id(4),id(5)])
 expect(coverOptions(d,pool,{...roster,locked:true},court,'player')).toEqual([])
 expect(coverOptions({...d,started:true},pool,roster,court,'player')).toEqual([])
 expect(coverOptions(d,pool,roster,{...court,partner:null},'player')).toEqual([])
 expect(coverOptions(d,pool,roster,{...court,doubles:false},'partner')).toEqual([])
})
