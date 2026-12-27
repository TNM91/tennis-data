import {expect,it} from 'vitest'
import {schoolRotation,schoolStations} from '../../mobile/src/school-rotation'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {drills,themes,practiceAction,coachingView,type Coaching} from '../school-practice'

it('builds from active drill cards and rotates all 125 participants across 10 courts',()=>{
 for(const theme of Object.keys(themes) as (keyof typeof themes)[]){
  for(const card of schoolStations(theme))expect(card?.routine.length,theme).toBeGreaterThan(0)
 }
 for(const id of Object.keys(drills).filter(k=>k!=='none')){
  const card=LEVEL_UP_CARDS.find(c=>c.id===id)
  expect(card?.category).toBe('solo-drill')
  expect(card?.equipment).not.toContain('partner')
 }
 for(const count of [2,7,24,25,125]){
  const ids=Array.from({length:count},(_,i)=>String(i))
  const rounds=schoolRotation({focus:'net',courts:10,minutes:90,honor:'none',revision:1},ids)
  expect(rounds[0].start).toBe(10)
  expect(rounds.reduce((sum,r)=>sum+r.minutes,0)).toBe(75)
  const seen=new Set<string>()
  for(const round of rounds){
   const active=round.courts.flatMap(c=>c.players)
   expect(new Set(active).size).toBe(active.length)
   expect(round.courts.length).toBeLessThanOrEqual(10)
   for(const court of round.courts)expect(court.players.length).toBeGreaterThanOrEqual(2)
   active.forEach(id=>seen.add(id))
  }
  expect(seen).toEqual(new Set(ids))
 }
})
it('projects only a supervised status and the guardian’s own consent for this drill',()=>{
 const post='12345678-0123-4123-9123-123456789012',when='2027-08-04T15:00:00Z'
 const followUp={allowed:true,consent:true,report:'help',reportedAt:when,response:'demo',respondedAt:when} as const
 const member={handle:null,hint:null,code:'12345678',attendance:'present',cue:'split',medal:'effort',drill:'wall-rally-rhythm',revision:3} as const
 const view=(extra:Record<string,unknown>={},started=true,role:'guardian'|'athlete'='guardian')=>coachingView({
  enabled:true,shared:true,consent:role==='guardian'?true:null,recent:[],
  detail:{post,starts:when,checkIn:true,started,plan:null,members:[{...member,followUp:{...followUp,...extra}}]}
 },role)
 expect(view({phone:'private',comment:'message',audience:[post]}).detail?.members[0].followUp).toEqual(followUp)
 expect(()=>view({},true,'athlete')).toThrow()
 expect(()=>view({},false)).toThrow()
 for(const extra of [{response:'credit'},{response:'message'},{report:'constructor'},{allowed:false},
  {consent:null},{consent:false},{reportedAt:null},{respondedAt:'wrong'},{report:null,reportedAt:null}]){
  expect(()=>view(extra)).toThrow()
 }
})

it('refuses another family row, contact fields, inconsistent permissions and free text',()=>{
 const post='12345678-0123-4123-9123-123456789012'
 const member={handle:null,hint:null,code:'12345678',attendance:'present',cue:'split',medal:'effort',drill:'none',revision:1} as const
 const detail={post,starts:'2027-08-04T15:00:00Z',checkIn:true,started:true,plan:null,members:[member]}
 const view:Coaching={enabled:true,shared:true,consent:true,recent:[],detail}
 expect(coachingView(view,'guardian')).toEqual(view)
 for(const patch of [{shared:false},{consent:false},{detail:{...detail,members:[member,member]}},{detail:{...detail,members:[{...member,handle:post}]}}])
  expect(()=>coachingView({...view,...patch},'guardian')).toThrow()
 const record={action:'school',scope:post,intent:'record',post,handle:post,attendance:'present',cue:'split',drill:'wall-rally-rhythm',medal:'focus',revision:0}
 expect(practiceAction(record)).toMatchObject({intent:'record',medal:'focus'})
 for(const patch of [{attendance:'away'},{medal:'abc'},{message:'hi'},{cue:'call me'},{drill:'https://example.com'},{role:'staff'}])
  expect(practiceAction({...record,...patch})).toBeNull()
})
