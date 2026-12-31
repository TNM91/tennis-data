import {challengeFields} from '../../mobile/src/coach-challenge'
import {buildPlayerAssignmentCompletion,type CoachAssignment} from '../../lib/coach-storage'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {PLAYER_DEVELOPMENT_IDENTITIES} from '../../lib/player-development'
import {buildWeeklyLevelUpCoachResponse,getWeeklyLevelUpPlanWeekStart,toggleWeeklyLevelUpPlanRep,type WeeklyLevelUpPlan} from '../../lib/level-up/weekly-plan'
import {localCalendarDate,shiftCalendarDay} from '../../mobile/src/calendar-data'
import type {TrainingSave} from '../../mobile/src/level-up-data'
import {freezeTrainingSave} from '../../mobile/src/level-up-model'
import {navigationOwner} from './mobile-navigation-client'
import {buildCoachStudentCalendarEvents} from '../../lib/coach-calendar'

const today=localCalendarDate(),updatedAt=new Date().toISOString(),identitySlug='relentless-competitor-4-0'
const link={id:new URL(location.href).searchParams.has('chat-training')?'student-two':'training-link',playerUserId:navigationOwner,identitySlug,status:'active'}
const overdue:CoachAssignment={
 id:'training-return',studentLinkId:link.id,title:'Return depth under pressure',focus:'Recover before your next shot.',
 dueDate:shiftCalendarDay(today,-1),status:'assigned',updatedAt,
 assignment:{cardId:'split-step-rhythm',detail:'Start with five crosscourt returns.',expectedEvidence:'Count the returns that land past the service line.'},
}
if(new URL(location.href).searchParams.has('training-practice-pack')){
 overdue.assignment.levelUpPack={id:'return-pack',title:'Return and recover',focus:'Return depth',items:[
  {cardId:'split-step-rhythm',title:'Warm up the split step',proof:'Land before the toss peaks.',status:'completed'},
  {cardId:'split-step-rhythm',title:'Split before the return',proof:'Land as your opponent makes contact.',status:'started'},
  {cardId:'double-fault-reset',title:'Reset under pressure',proof:'Pick a clear target.',status:'assigned'},
  {cardId:'legacy-return-card',title:'Finish at the baseline',proof:'Hold your recovery position.',status:'assigned'},
 ]}
}
const assignments:CoachAssignment[]=[
 {...overdue,id:'training-serve',title:'Second-serve targets',dueDate:shiftCalendarDay(today,1),assignment:{detail:'Hit five serves to each target.'}},
 {...overdue,id:'training-finished',title:'Baseline recovery drill',status:'completed',assignment:buildPlayerAssignmentCompletion({}, {recap:'Balanced on the first step.',evidence:'Four of five.'})},
 overdue,
]
if(new URL(location.href).searchParams.has('lab-challenge')){
 const goal=challengeFields(0,8)!
 assignments.push({...overdue,id:'challenge-one',title:goal.title,focus:goal.focus,dueDate:shiftCalendarDay(today,1),assignment:{detail:goal.instructions,expectedEvidence:goal.evidence}})
 assignments.push({...assignments[1],id:'challenge-done',title:'Challenge · Return depth'})
}
if(new URL(location.href).searchParams.has('progress-assigned'))assignments.push({
 ...overdue,...(new URL(location.href).searchParams.has('week-coach-plan')?{dueDate:shiftCalendarDay(today,1),updatedAt:new Date().toISOString()}:{}),id:'cccccccc-cccc-4ccc-8ccc-000000000003',title:'Serve Target Call',
 assignment:{cardId:'serve-target-call',detail:'Call a target before each second serve.',expectedEvidence:'Count serves in out of ten.'},
})
if(new URL(location.href).searchParams.has('coach-month-goal'))assignments.push({
 ...overdue,dueDate:shiftCalendarDay(today,4),id:'cccccccc-cccc-4ccc-8ccc-000000000004',title:'Volley placement',
 assignment:{cardId:'volley-ready-split',tiqGrowth:{version:1,skill:'net',sessions:3,reviewDate:shiftCalendarDay(today,4),target:'Split before contact. Aim deep.'}},
})
if(new URL(location.href).searchParams.has('plan-coaching'))assignments.push({
 ...overdue,dueDate:'2027-01-18',id:'cccccccc-cccc-4ccc-8ccc-000000000006',title:'30-day plan · Serve',
 updatedAt:'2026-12-20T16:00:00Z',assignment:{cardId:'serve-target-call',detail:'Call wide first.',
  tiqGrowth:{version:1,skill:'serve',sessions:12,reviewDate:'2027-01-18',target:'Call wide first.'}},
})
const practiceCoachReview=new URL(location.href).searchParams.has('practice-coach-review')
if(practiceCoachReview){const assigned=assignments.find(row=>row.assignment.cardId==='serve-target-call');if(assigned)assigned.focus='Choose the wide target before each serve.'}
if(new URL(location.href).searchParams.has('coach-history')){
  const finished=assignments.find(row=>row.status==='completed')!
  finished.title='Second serve control'
  finished.assignment={cardId:'serve-target-call',detail:'Call wide or body before the toss.',
   coachReview:{reviewedAt:'2026-12-21T16:00:00Z',note:'Private feedback',nextFocus:'Keep the toss steady.'},
   playerCheckIn:{completedAt:'2026-12-20T16:00:00Z',recap:'Private recap',evidence:'Private evidence'}}
}
export const practiceCoachFixture={assignments,links:[link],reads:0,writes:0,failRead:false}
if(practiceCoachReview)Object.assign(window,{practiceCoachFixture})
export function trainingCoachCalendarPreview(){
 return buildCoachStudentCalendarEvents(assignments,{id:link.id,playerName:'you'}).map(event=>({
  id:event.id,title:event.title,date:event.date,time:event.time||'',location:event.location||'',detail:event.description||'',
  kind:event.id.startsWith('coach-lesson-')?'lesson' as const:'reminder' as const,
 }))
}
const assignmentFeedback=new URL(location.href).searchParams.has('training-assignment-feedback')
const trainingFeedbackFixture={newReview:false,practiceSaves:0,assignmentWrites:0}
if(new URL(location.href).searchParams.has('coach-calendar'))Object.assign(window,{trainingFeedbackFixture})
if(assignmentFeedback){
 const finished=assignments[1]
 if(overdue.assignment.levelUpPack){
  finished.assignment=buildPlayerAssignmentCompletion({levelUpPack:overdue.assignment.levelUpPack},{recap:'Balanced on the first step.',evidence:'Four of five.'})
 }
 finished.assignment={...finished.assignment,cardId:'split-step-rhythm',coachReview:{
  ...(new URL(location.href).searchParams.has('coach-medal-alert')?{medal:new URL(location.href).searchParams.get('medal-kind')||'sportsmanship'}:{}),
  note:'Your first step stayed balanced under pressure.',nextFocus:new URL(location.href).searchParams.has('training-long-coach-cue')
   ?('Recover behind the baseline, stay balanced, and call a clear target.\n').repeat(5).slice(0,298)+'🎾'
   :'Recover toward the center after the return.',reviewedAt:'2026-11-06T18:00:00Z',
 }}
 Object.assign(window,{trainingFeedbackFixture})
}
if(new URL(location.href).searchParams.has('training-single-assignment-focus')){
 Object.assign(overdue.assignment,{detail:'Start with five crosscourt returns.\n'+('Recover behind the baseline before the next ball. ').repeat(6),reps:10,tracker:['Call the target before contact.','Recover before the next ball.'],playerPlusPrompt:'Name your first move after contact.'})
 Object.assign(assignments[1].assignment,{detail:'From your earlier session: return deep, then recover.',sets:2,tracker:['Keep your first step balanced.'],expectedEvidence:'Record four deep returns.',playerPlusPrompt:'Name what felt repeatable.'})
 assignments[1].focus='Recover with balance after the return.'
 Object.assign(window,{trainingAssignmentFocusFixture:{assignments}})
}
const weekStart=getWeeklyLevelUpPlanWeekStart()
const currentPlan:WeeklyLevelUpPlan={
 version:1,id:'training-week',identitySlug,weekStart,summary:'A better first step',strongestFocus:'Recovery',
 sharedWithCoach:false,coachUserId:null,studentLinkId:null,coachResponse:null,createdAt:updatedAt,updatedAt,
 reps:[
  {id:'training-finished-rep',kind:'repeat',focusId:'split-recover-loop',identitySlug,label:'Repeat',title:'Recover after contact',detail:'Return to ready position.',href:'/level-up/'+identitySlug,completedAt:updatedAt},
  {id:'training-rep',kind:'repeat',focusId:'split-step-rhythm',identitySlug,label:'Repeat',title:'Split and recover',detail:'Land the split before contact.',href:'/level-up/'+identitySlug,completedAt:null},
  {id:'training-serve-rep',kind:'balance',focusId:'double-fault-reset',identitySlug,label:'Practice',title:'Serve to a target',detail:'Choose a big second-serve target.',href:'/level-up/'+identitySlug,completedAt:null},
 ],
}
const plans=[currentPlan,{...currentPlan,id:'training-previous-week',weekStart:shiftCalendarDay(weekStart,-7),summary:'Hold depth on the move',reps:[{...currentPlan.reps[1],title:'Move through the return'}]}]
const calendarWeekFixture={cue:'',missing:false,fail:false,lookups:[] as string[]}
if(new URL(location.href).searchParams.has('training-week-coach-cue')){
 const coachUserId='synthetic-coach'
 const coachResponse=buildWeeklyLevelUpCoachResponse(currentPlan,{
  action:'replaced',targetRepId:currentPlan.reps[1].id,note:'Call your target before the second serve.',
  replacementRep:{...currentPlan.reps[2],id:'coach-selected-serve',title:'Reset before the second serve'},
 },coachUserId)
 plans[0]={...currentPlan,sharedWithCoach:true,coachUserId,studentLinkId:link.id,coachResponse}
 Object.assign(window,{calendarWeekFixture})
}
if(new URL(location.href).searchParams.has('training-coach-update')){
 const coachUserId='synthetic-coach',previous=plans[1]
 plans[1]={...previous,sharedWithCoach:true,coachUserId,studentLinkId:link.id,coachResponse:{action:'adjusted',note:'Recover toward the center after the return.',targetRepId:previous.reps[0].id,replacementRep:null,coachUserId,updatedAt,playerReply:{action:'acknowledged',message:'',playerUserId:navigationOwner,updatedAt}}}
}
const sessions:(TrainingSave&{playerUserId:string;sessionJson:{cardId:string}})[]=[]
export const privateTrainingSessions=()=>sessions
if(new URL(location.href).searchParams.has('past-target')){
 const card=LEVEL_UP_CARDS.find(item=>item.id==='serve-target-call')!
 const saved=freezeTrainingSave(card,3,'Practice target: Call the wide target before each serve.','alone','ready',600,
  'level-up-11111111-1111-4111-8111-000000000099',new Date(Date.now()-8*86400000).toISOString(),identitySlug)
 sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:card.id}})
}
if(new URL(location.href).searchParams.has('match-form')){
 const card=LEVEL_UP_CARDS.find(item=>item.id==='split-step-rhythm')!
 for(const day of [10,15,18]){
  const saved=freezeTrainingSave(card,4,'Private practice','alone','ready',600,
   'level-up-'+crypto.randomUUID(),new Date(2026,11,day,12).toISOString(),identitySlug)
  sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:card.id}})
 }
}
const historyPreview=new URL(location.href).searchParams.has('training-history-review')
if(new URL(location.href).searchParams.has('drill-recommendation')){
 const card=LEVEL_UP_CARDS.find(item=>item.id==='serve-target-call')!
 for(const [index,note] of ['R1 7/10; R2 8/10; R3 6/10. Total 21/30.','R1 5/10; R2 7/10; R3 6/10. Total 18/30.'].entries()){
  if(index===1&&new URL(location.href).searchParams.has('weekly-retry')){
   // Keep the 18/30 comparison but meet the benchmark in two of the three sessions.
   const past=freezeTrainingSave(card,4,'Build control · Serves on target: R1 7/10; R2 7/10; R3 4/10. Total 18/30.','alone','ready',600,'level-up-'+crypto.randomUUID(),new Date(Date.now()-15*86_400_000).toISOString(),identitySlug)
   sessions.push({...past,playerUserId:navigationOwner,sessionJson:{cardId:card.id}})
  }
  const target=new URL(location.href).searchParams.has('weekly-retry')&&index===0?'Practice target: Call the wide target before each serve.\n\n':''
  const params=new URL(location.href).searchParams
  const rounds=index===1&&params.has('qualified-prior')?'R1 7/10; R2 7/10; R3 4/10. Total 18/30.':note
  // The scheduling scenario starts with an assignment issued after practice.
  const completed=Date.now()-(index+Number(params.has('after-serve-practice')))*86_400_000-(params.has('week-coach-plan')?3_600_000:0)
  const saved=freezeTrainingSave(card,4,target+'Build control · Serves on target: '+rounds,'alone','ready',600,
   'level-up-11111111-1111-4111-8111-00000000000'+index,new Date(completed).toISOString(),identitySlug)
  sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:card.id}})
 }
 if(new URL(location.href).searchParams.has('return-check')){
  const returns=LEVEL_UP_CARDS.find(item=>item.id==='return-depth-lane')!
  const saved=freezeTrainingSave(returns,4,'Build control · Deep returns: R1 8/10; R2 7/10; R3 8/10. Total 23/30.\n\nPrivate return note','partner','ready',600,
   'level-up-'+crypto.randomUUID(),new Date(Date.now()-26*3600000).toISOString(),identitySlug)
  sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:returns.id}})
  if(new URL(location.href).searchParams.has('weekly-returns')){
   sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:returns.id},id:'level-up-'+crypto.randomUUID(),
    completedAt:new Date(Date.now()-5*86400000).toISOString()})
  }
  if(new URL(location.href).searchParams.has('week-over-week')){
   const baseline=freezeTrainingSave(returns,4,'Build control · Deep returns: R1 6/10; R2 5/10; R3 7/10. Total 18/30.',
    'partner','ready',600,'level-up-'+crypto.randomUUID(),new Date(Date.now()-9*86400000).toISOString(),identitySlug)
   sessions.push({...baseline,playerUserId:navigationOwner,sessionJson:{cardId:returns.id}})
  }
 }
 if(new URL(location.href).searchParams.has('practice-trophy')){
  const saved=freezeTrainingSave(card,4,'Build control · Serves on target: R1 8/10; R2 8/10; R3 6/10. Total 22/30.','alone','ready',600,
   'level-up-11111111-1111-4111-8111-000000000002',new Date(Date.now()-2*86_400_000).toISOString(),identitySlug)
  sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId:card.id}})
 }
 if(new URL(location.href).searchParams.has('month-comparison')){
  for(const day of [3,22])sessions.push({...sessions[0],id:'level-up-'+crypto.randomUUID(),completedAt:new Date(2026,10,day,12).toISOString()})
 }
}else if(historyPreview){
 for(const [index,cardId] of ['split-step-rhythm','double-fault-reset'].entries()){
  const card=LEVEL_UP_CARDS.find(item=>item.id===cardId)!
  const date=new Date(Date.now()-index*86_400_000).toISOString()
  const saved=freezeTrainingSave(card,4-index,index===0?'Landed the split before contact.':'Picked a clear target.','alone','ready',600-index*300,
   'level-up-11111111-1111-4111-8111-00000000000'+index,date,identitySlug)
  sessions.push({...saved,playerUserId:navigationOwner,sessionJson:{cardId}})
 }
}
export function trainingInboxPreview(url:URL,method:string,body?:BodyInit|null){
 if(!new URL(location.href).searchParams.has('training-inbox-review'))return null
 if(url.pathname==='/api/player/level-up-sessions'){
  if(method==='GET'){
   if(historyPreview&&document.body.dataset.failHistoryOnce==='yes'){
    delete document.body.dataset.failHistoryOnce
    return Response.json({ok:false},{status:503})
   }
   return Response.json({ok:true,sessions})
  }
  if(method!=='POST')return Response.json({ok:false},{status:405})
  trainingFeedbackFixture.practiceSaves++
  const saved:TrainingSave=JSON.parse(String(body)).session
  const session={...saved,playerUserId:navigationOwner,sessionJson:{cardId:saved.cardId}}
  sessions.push(session)
  if(new URL(location.href).searchParams.has('training-session-lost-response'))return Response.json({ok:false},{status:503})
  return Response.json({ok:true,session})
 }
 if(url.pathname==='/api/player/level-up-weekly-plan'){
  if(method==='GET'){
   const slug=url.searchParams.get('identitySlug'),start=url.searchParams.get('weekStart')
   if(!slug&&!start&&new URL(location.href).searchParams.has('training-week-list-full')){
    const otherWeeks=PLAYER_DEVELOPMENT_IDENTITIES.filter(identity=>identity.slug!==identitySlug).map(identity=>({
     ...currentPlan,id:`other-${identity.slug}`,identitySlug:identity.slug,
    }))
    return Response.json({ok:true,plans:otherWeeks})
   }
   const matching=plans.filter(plan=>(!slug||plan.identitySlug===slug)&&(!start||plan.weekStart===start))
   if(slug&&start){
    calendarWeekFixture.lookups.push(url.search)
    if(calendarWeekFixture.fail)return Response.json({ok:false},{status:503})
    if(calendarWeekFixture.missing)return Response.json({ok:true,plans:matching.map(plan=>({...plan,id:'another-week'}))})
    if(calendarWeekFixture.cue)return Response.json({ok:true,plans:matching.map(plan=>plan.coachResponse?{...plan,coachResponse:{...plan.coachResponse,note:calendarWeekFixture.cue}}:plan)})
   }
   return Response.json({ok:true,plans:matching})
  }
  if(method==='POST'){
   const {plan,createOnly}=JSON.parse(String(body)) as {plan:WeeklyLevelUpPlan;createOnly:boolean}
   if(createOnly&&plans.some(row=>row.identitySlug===plan.identitySlug&&row.weekStart===plan.weekStart))return Response.json({ok:false},{status:409})
   plans.unshift(plan)
   if(new URL(location.href).searchParams.has('training-week-lost-response'))return Response.json({ok:false},{status:503})
   return Response.json({ok:true,plan})
  }
  if(method!=='PATCH')return Response.json({ok:false},{status:405})
  const input=JSON.parse(String(body)),index=plans.findIndex(plan=>plan.id===input.planId)
  const plan=plans[index],rep=plan?.reps.find(rep=>rep.id===input.repId)
  if(input.action!=='set_rep_completion'||typeof input.completed!=='boolean'||!rep||plan.updatedAt!==input.expectedUpdatedAt)return Response.json({ok:false},{status:409})
  if(Boolean(rep.completedAt)!==input.completed)plans[index]=toggleWeeklyLevelUpPlanRep(plan,rep.id)
  if(new URL(location.href).searchParams.has('training-week-lost-response'))return Response.json({ok:false},{status:503})
  return Response.json({ok:true,plan:plans[index]})
 }
 if(url.pathname!=='/api/player/coach-assignments')return null
 if(method==='GET'){
  if(practiceCoachReview){practiceCoachFixture.reads++;if(practiceCoachFixture.failRead){practiceCoachFixture.failRead=false;return Response.json({ok:false},{status:503})}}
  const latest=assignmentFeedback&&trainingFeedbackFixture.newReview?[{...assignments[1],id:'training-new-review',title:'Serve placement review',assignment:{
   coachReview:{note:'Your toss is more consistent.',nextFocus:'Place the second serve to the backhand.',reviewedAt:'2026-11-07T18:00:00Z'},
  }}]:[]
  if(new URL(location.href).searchParams.has('chat-training')){
   const other={...link,id:'another-coach'}
   return Response.json({ok:true,coachLinks:[link,other],assignments:[
    {...overdue,id:'other-serve',title:'Other coach serve drill',studentLinkId:other.id},
    ...assignments,...latest,
   ]})
  }
  return Response.json({ok:true,coachLinks:practiceCoachReview?practiceCoachFixture.links:[link],assignments:[...assignments,...latest]})
 }
 if(method!=='PATCH')return Response.json({ok:false},{status:405})
 trainingFeedbackFixture.assignmentWrites++
 if(practiceCoachReview)practiceCoachFixture.writes++
 const input=JSON.parse(String(body))
 const found=assignments.find(a=>a.id===input.assignmentId&&a.status==='assigned'&&a.updatedAt===input.expectedUpdatedAt)
 if(!found)return Response.json({ok:false},{status:409})
 found.assignment=buildPlayerAssignmentCompletion(found.assignment,{recap:input.recap,evidence:input.evidence})
 found.status='completed';found.updatedAt=new Date().toISOString()
 if(new URL(location.href).searchParams.has('training-check-in-lost-response'))return Response.json({ok:false},{status:503})
 return Response.json({ok:true,assignment:found})
}
