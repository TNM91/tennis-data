import {expect,it} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {tiqSkills} from '../tiq-assessment-skills'
import type {SchoolBoard} from '../school-dashboard'
import type {TrainingCoachWork} from '../../mobile/src/training-inbox-data'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import {developmentProgress,type DevelopmentPlan} from '../../mobile/src/development-plan'
import {confirmPlanRecipient,distinctFocusOffers,focusOffers,planCheckIn,planConnection,practiceFocusBlock,practiceFocusFields} from '../../mobile/src/development-coach'
import {supervisedGuide} from '../../mobile/src/supervised-guide'
import {practiceHtml} from '../../mobile/src/school-practice'

const at=(day:number,hour=12)=>new Date(2026,11,20+day,hour)
const now=at(0,9)
const plan:DevelopmentPlan={start:'2026-12-20',startedAt:now.getTime(),skill:'serve',pace:2,source:'assignment-a',sourceLink:'a'}
function coaching():TrainingCoachWork{
 const block=practiceFocusBlock(practiceFocusFields('serve',2,now)!,now)
 return {links:['a','b'].map(id=>({id,identitySlug:'',status:'active'})),
  assignments:['a','b'].map(id=>({id:'assignment-'+id,studentLinkId:id,title:'Serve practice',focus:'Call wide',
   updatedAt:now.toISOString(),dueDate:block.reviewDate,status:'assigned',assignment:{cardId:'serve-target-call',tiqGrowth:block}}))}
}
function session(day:number,score='7',playerUserId='alice'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const practice=newDrillPractice(card,'control')!
 return {id:String(day),playerUserId,cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:card.title,
  rating:2,note:drillSessionNote(card,{...practice,results:practice.results.map(()=>score)},'Private notes'),
  completedAt:at(day).toISOString(),elapsedSeconds:300,context:'partner',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court'}
}
const progress=(rows:TrainingSession[],day=29)=>developmentProgress(plan,'alice',rows,at(day,17),new Map())

it('uses the assigned drill and four weekly targets, with day 30 as the default review date',()=>{
 for(const skill of tiqSkills)for(const pace of [1,2,3]){
  const fields=practiceFocusFields(skill.id,pace,now)!
  expect(fields.focus).toContain(skill.drill.title)
  expect(practiceFocusBlock(fields,now)).toMatchObject({skill:skill.id,sessions:pace*4,reviewDate:'2027-01-18'})
 }
 expect(practiceFocusFields('bad',2,now)).toBeUndefined()
 expect(practiceFocusFields('serve',4,now)).toBeUndefined()
 expect(()=>practiceFocusBlock({...practiceFocusFields('serve',1,now)!,dueDate:'2026-12-19'},now)).toThrow()
})

it('offers only current linked work, excludes already answered or malformed assignments and keeps other plans private',()=>{
 const work=coaching(),a=work.assignments[0]
 expect(focusOffers(work,now)).toHaveLength(2)
 expect(focusOffers(work,at(30))).toEqual([])
 expect(planConnection(work,{...plan,source:undefined})).toBeUndefined()
 expect(planConnection(work,{...plan,skill:'net'})).toBeUndefined()
 for(const invalid of [{status:'archived' as const},{dueDate:null},{assignment:{...a.assignment,cardId:'different'}},
  {assignment:{...a.assignment,playerCheckIn:null}},{assignment:{...a.assignment,coachReview:{}}},
  {assignment:{...a.assignment,tiqGrowth:{}}}]){
  const edited={...work,assignments:[{...a,...invalid}]}
  expect(focusOffers(edited,now)).toEqual([])
  expect(planConnection(edited,plan)).toBeUndefined()
 }
})

it('never transfers consent to an identical assignment from a different coach or a stale recipient',()=>{
 const work=coaching(),original=work.assignments[0]
 expect(distinctFocusOffers(focusOffers(work,now))).toEqual([])
 work.assignments[1].title='Slice serve'
 expect(distinctFocusOffers(focusOffers(work,now))).toHaveLength(2)
 expect(planConnection(work,{...plan,sourceLink:'b'})).toBeUndefined()
 expect(planConnection(work,{...plan,sourceLink:undefined})).toBeUndefined()
 expect(confirmPlanRecipient(work,original)).toBe(original)
 for(const invalid of [{studentLinkId:'b'},{updatedAt:at(1).toISOString()},{title:'Another drill'},
  {assignment:{...original.assignment,tiqGrowth:{...practiceFocusBlock(practiceFocusFields('serve',2,now)!,now),target:'Changed'}}}]){
  expect(confirmPlanRecipient({...work,assignments:[{...original,...invalid}]},original)).toBeUndefined()
 }
 work.links[0].status='paused'
 expect(focusOffers(work,now).map(x=>x.assignment.id)).toEqual(['assignment-b'])
 expect(confirmPlanRecipient(work,original)).toBeUndefined()
 expect(planCheckIn(plan,progress([session(0)]),work)).toBeUndefined()
 work.links.shift()
 expect(planConnection(work,plan)).toBeUndefined()
})

it('shares only practice-day counts, goals and a comparable retest on explicit review',()=>{
 const work=coaching()
 const draft=planCheckIn(plan,progress([session(0),session(0),session(1),session(2,'9','bob'),session(28,'8')]),work)!
 expect(draft.assignment.id).toBe('assignment-a')
 expect(draft.evidence).toContain('2 practice days')
 expect(draft.evidence).toContain('1 of 4 weeks')
 expect(draft.evidence).toContain('21/30 → 24/30')
 expect(draft.recap+draft.evidence).not.toMatch(/alice|bob|Private notes|ready|TiQ/)
 expect(planCheckIn(plan,progress([session(0)],0),work)!.evidence).toContain('Week 1 in progress')
 expect(planCheckIn(plan,progress([session(0),{...session(28),context:'solo'}]),work)!.evidence).not.toContain('retest')
 expect(planCheckIn(plan,progress([]),work)).toBeUndefined()
 expect(planCheckIn(plan,{...progress([session(1)]),truncated:true},work)).toBeUndefined()
})

it('shows a read-only stage for each allowed solo drill and a joint retest on days 29 and 30',()=>{
 for(const id of ['wall-rally-rhythm','wall-return-recovery','reaction-volley-wall','pressure-basket'] as const){
  const guide=supervisedGuide(id,now.toISOString(),true,at(28))
  expect(guide).toContain('aria-current="step"><small>Retest')
  expect(guide.match(/<li[ >]/g)).toHaveLength(5)
  expect(guide).not.toMatch(/input|textarea|button|href=/)
  expect(supervisedGuide(id,now.toISOString(),false,at(30))).not.toContain('aria-current')
 }
 expect(supervisedGuide('none',now.toISOString(),true)).toBe('')
 expect(supervisedGuide('wall-rally-rhythm','invalid',false)).toBe('')
})

it('hides stale personal details if the guardian or school stops sharing, preserving the team view',()=>{
 for(const role of ['guardian','athlete']){
  const board=(enabled:boolean,shared:boolean)=>({role,school:'Test school',posts:[],coaching:{enabled,shared,
   detail:{started:true,plan:null,starts:now.toISOString(),members:[{code:'PRIVATE',medal:'focus',cue:'none',drill:'wall-rally-rhythm'}]}}}) as unknown as SchoolBoard
  expect(practiceHtml(board(true,true),'')).toContain('30-day drill guide')
  for(const withdrawn of [board(true,false),board(false,true)]){
   const content=practiceHtml(withdrawn,'')
   expect(content).toContain('Team practice')
   expect(content).not.toMatch(/PRIVATE|30-day drill guide|Player award|Wall Rally Rhythm/)
  }
 }
})
