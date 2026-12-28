import {expect,it} from 'vitest'
import type {SchoolPost} from '../school-dashboard'
import type {GuardianRecord} from '../school-guardian'
import {guardianWeek,guardianWeekCard} from '../../mobile/src/guardian-week'
import {familyRows,familySlots} from '../../mobile/src/family-roundup'
import {familyWeeks,weeklyPlanner,plannerChoice} from '../../mobile/src/family-planner'
import {familyNotifications} from '../../mobile/src/guardian-notifications'

const clock=new Date(2028,2,12,12)
const at=(offset:number,hour=10)=>new Date(2028,2,12+offset,hour).toISOString()
const event=(day:number,id:string,fields:Partial<SchoolPost>={}):SchoolPost=>({
 id,starts:at(day),posted:at(-9),topic:'practice',answer:null,by:null,cancelled:false,totals:null,revision:0,seen:false,...fields,
})
const record=(post:string,attendance:GuardianRecord['attendance']='present'):GuardianRecord=>({
 post,attendance,drill:'none',medal:'none',cue:'none',declined:false,revision:1,followUp:null,
})
const view=():Parameters<typeof guardianWeek>[0]=>({
 role:'guardian',coaching:{enabled:true,shared:true,consent:true,detail:null,
  recent:[{post:'older',starts:at(-7,23)},{post:'start',starts:at(-6,0)},{post:'today',starts:at(0)},{post:'tomorrow',starts:at(1)}]},
 guardianActivity:{items:[record('older'),record('start','away'),record('today','unmarked'),record('tomorrow'),record('unknown')],pending:[]},
 posts:[event(7,'later',{starts:at(7,0)}),event(6,'last',{starts:at(6,23)}),event(0,'already'),
  event(2,'cancelled',{cancelled:true}),event(0,'now',{starts:clock.toISOString(),answer:'going',by:'guardian',revision:1})],
})

it('keeps the agenda scoped to a guardian and includes only outstanding cancellations and future events',()=>{
 const b=view()
 const agenda=familyRows(b,false,clock)
 expect(agenda.filter(row=>row.post).map(row=>row.post)).toEqual(['later','last','cancelled','now'])
 expect(familyRows({...b,role:'athlete'},false,clock)).toEqual([])
 b.posts.find(p=>p.id==='cancelled')!.seen=true
 expect(familyRows(b,true,clock).filter(r=>r.post).every(r=>r.title.startsWith('Lesson'))).toBe(true)
 expect(familyRows(b,true,clock).some(r=>r.post==='cancelled')).toBe(false)
})

function slotFor(id:string,post:SchoolPost){
 const link={id,school:id,role:'guardian' as const,status:'linked' as const,athlete:id,guardian:'G',expires:at(20)}
 const [row]=familyRows({...view(),posts:[post]},false,clock)
 return {link,row}
}

it('compares start instants, keeps every player action and distinguishes a shared practice',()=>{
 const a=slotFor('A',event(1,'practice'))
 const b=slotFor('B',event(1,'practice',{answer:'going'}))
 const c=slotFor('C',event(1,'other',{answer:'maybe'}))
 const later=slotFor('D',event(1,'later',{starts:new Date(a.row.at+60000).toISOString()}))
 expect(familySlots([b,a])).toMatchObject([{heading:'Shared event',items:[a,b]}])
 expect(familySlots([c,b,later,a])).toMatchObject([
  {heading:'Same start',items:[a,b,c]},{heading:'',items:[later]},
 ])
 expect(familySlots([a,c,b,later])).toEqual(familySlots([c,b,later,a]))
})

it('keeps cancellations first and excludes declined, cancelled and unscheduled rows from same starts',()=>{
 const a=slotFor('A',event(1,'practice'))
 const out=slotFor('B',event(1,'declined',{answer:'out'}))
 const cancelled=slotFor('C',event(1,'cancelled',{cancelled:true}))
 const update=slotFor('D',event(1,'notice',{topic:'weather',starts:null,posted:at(1)}))
 const slots=familySlots([a,out,update,cancelled])
 expect(slots[0].items).toEqual([cancelled])
 expect(slots.map(s=>s.heading)).toEqual(['','','',''])
 expect(slots.flatMap(s=>s.items).filter(i=>i.row.rsvp==='pending')).toEqual([a])
})

it('places verified events on seven local dates, keeps times in order and skips empty weeks',()=>{
 const day=slotFor('A',event(1,'early',{answer:'going'}))
 const late=slotFor('A',event(1,'late',{starts:at(1,19)}))
 const closed=slotFor('A',event(2,'cancelled',{cancelled:true}))
 const past=slotFor('A',event(-1,'past-cancellation',{cancelled:true}))
 const update=slotFor('A',event(1,'news',{topic:'weather',starts:null,posted:at(1)}))
 const first=slotFor('A',event(7,'first',{starts:at(7,0)}))
 const last=slotFor('A',event(6,'last',{starts:at(6,23)}))
 const muchLater=slotFor('A',event(22,'later'))
 const weeks=familyWeeks(familySlots([late,closed,first,past,day,last,update,muchLater]),clock)
 expect(weeks.map(w=>w.offset)).toEqual([0,7,21])
 expect(weeks[0].days.map(d=>d.slots.map(s=>s.items[0].row.post))).toEqual([
  [],['early','late'],['cancelled'],[],[],[],['last'],
 ])
 expect(weeks[1].days[0].slots[0].items).toEqual([first])
 expect(weeks[2].days[1].slots[0].items).toEqual([muchLater])
})

it('keeps event groups intact across clock changes and never reuses a missing day after refresh',()=>{
 const groups=familySlots([slotFor('A',event(1,'practice')),slotFor('B',event(1,'lesson'))])
 const weeks=familyWeeks(groups,new Date(2028,2,11,18))
 expect(weeks[0].days[2].slots).toEqual(groups)
 expect(weeks[0].days.map(d=>d.date.getDate())).toEqual([11,12,13,14,15,16,17])
 const choice={...plannerChoice(),offset:7,day:2}
 const markup=weeklyPlanner(familyWeeks([],clock),choice,()=>{throw Error('unexpected event')})
 expect(markup).toContain('No upcoming events')
 expect(choice).toMatchObject({day:-1,offset:0})
})

it('uses local calendar boundaries and keeps RSVP answers separate from recorded attendance',()=>{
 const b=view()
 const week=guardianWeek(b,clock)!
 expect(week.week.map(p=>p.id)).toEqual(['now','last'])
 expect(week.later.id).toBe('later')
 expect(week.attendance).toEqual({present:0,away:1,unmarked:1})
 expect(b.posts[0].id).toBe('later')
 const card=guardianWeekCard(b,false,clock)
 expect(card).toContain('Cancelled')
 expect(card).toContain('Going')
 expect(card).not.toContain('data-brief-post="already"')
 expect(card).not.toContain('data-brief-post="later"')
})

it('prioritizes cancellations, excludes answered events and separates an absence from an RSVP',()=>{
 const b=view()
 b.posts.push(event(2,'seen',{cancelled:true,seen:true}),event(1,'miss',{answer:'out',by:'guardian',revision:1}),
  event(2,'new'),event(1,'update',{topic:'indoors',starts:null}),event(1,'seen-message',{topic:'weather',starts:null,seen:true}))
 const result=familyNotifications(b,false,clock)
 expect(result.actions.map(a=>'post' in a.target&&a.target.post.id)).toEqual(['cancelled','new','last','later','update'])
 expect(result.recent.map(a=>a.target)).toEqual([{entry:'start'}])
 expect(result.recent[0].topic).toBe('attendance')
 const lesson=familyNotifications(b,true,clock)
 expect(lesson.actions[0].title).toBe('Lesson cancelled')
 expect(lesson.actions.some(a=>a.title==='Team update')).toBe(false)
 expect(lesson.recent[0].title).toBe('Missed lesson')
})

it('drops private notifications on lost access, while keeping the permitted schedule separate',()=>{
 const b=view()
 b.guardianActivity!.items[0]={...record('older'),drill:'pressure-basket',followUp:{
  allowed:false,consent:false,report:null,response:null,reportedAt:null,respondedAt:null,
 }}
 b.guardianActivity!.items[2]={...record('today'),cue:'split'}
 const before=familyNotifications(b,false,clock)
 expect(before.actions.at(-1)?.topic).toBe('approvals')
 expect(before.recent.map(r=>r.topic)).toEqual(['feedback','attendance'])
 b.coaching.shared=false
 const after=familyNotifications(b,false,clock)
 expect(after.actions.map(r=>r.topic)).toEqual(['schedule','schedule','schedule'])
 expect(after.recent).toEqual([])
 for(const role of ['staff','athlete'] as const){
  expect(familyNotifications({...b,role},false,clock)).toEqual({actions:[],recent:[]})
 }
})

it('shows only the current guardian’s shared records and preserves schedule access when sharing is off',()=>{
 const b=view()
 for(const role of ['athlete','staff'] as const)expect(guardianWeekCard({...b,role},false,clock)).toBe('')
 expect(guardianWeekCard({...b,guardianActivity:undefined},false,clock)).toBe('')
 b.guardianActivity!.items[1]={...record('start'),cue:'recover'}
 b.coaching.shared=false
 const card=guardianWeekCard(b,true,clock)
 expect(card).toContain('Lesson')
 expect(card).not.toMatch(/attendance|Coach feedback|data-week-entry|Last 7 days|gw-stats/)
})

it('keeps outstanding choices and new coach replies on older practices accessible',()=>{
 const b=view()
 const followUp={allowed:false,consent:false,response:null,respondedAt:null,report:null,reportedAt:null}
 const old:GuardianRecord={...record('older'),drill:'pressure-basket',followUp}
 b.guardianActivity!.items=[old,{...record('start'),cue:'recover'}]
 expect(guardianWeek(b,clock)!.review.map(r=>r.item.post)).toEqual(['older'])
 expect(guardianWeek(b,clock)!.feedback.map(r=>r.item.post)).toEqual(['start'])
 old.declined=true
 expect(guardianWeek(b,clock)!.review).toHaveLength(0)
 old.declined=false
 old.followUp={allowed:true,consent:true,response:'demo',respondedAt:at(0),report:'help',reportedAt:at(-7)}
 const week=guardianWeek(b,clock)!
 expect(week.feedback[0].item.post).toBe('older')
 expect(guardianWeekCard(b,true,clock)).toContain('Pressure Basket')
 expect(week.attendance.present).toBe(1)
 expect(week.review).toHaveLength(0)
})

it('exposes each scheduled event once and preserves an honest empty state',()=>{
 const b=view()
 b.posts=[event(3,'c'),event(1,'a'),event(2,'b')]
 const card=guardianWeekCard(b,false,clock)
 expect(card).toContain('1 more · 1 awaiting reply')
 expect(card.match(/data-brief-post/g)).toHaveLength(3)
 b.posts=[event(10,'far')]
 expect(guardianWeekCard(b,false,clock)).toContain('Later on the calendar')
 b.posts=[]
 b.guardianActivity!.items=[]
 expect(guardianWeekCard(b,true,clock)).toContain('No lessons scheduled')
 expect(guardianWeekCard(b,false,clock)).toContain('No practice records')
})
