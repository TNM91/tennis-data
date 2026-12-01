import {describe,it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {parseTrainingPlans,parseTrainingCoachWork,loadTrainingPlans,loadTrainingCoachWork,trainingCoachFeedback,type TrainingInboxSend} from '../../mobile/src/training-inbox-data'
import {trainingInboxLaunches,trainingPlansHtml,trainingCoachWorkHtml,trainingCoachCueHtml,trainingPackRepHtml,trainingWeekRepHtml,trainingAssignmentRepHtml} from '../../mobile/src/training-inbox-view'
import {CALENDAR_WEEKLY_REP_CHANGED,clearCalendarWeeklyReps,readCalendarWeeklyReps,saveCalendarWeeklyRep,syncCalendarWeeklyRepProgress} from '../../mobile/src/calendar-weekly-reps'
const owner='owner',date='2026-10-25T06:00:00Z',identity='relentless-competitor-4-0'
const rep=(id='r1',focusId='split-step-rhythm')=>({id,kind:'repeat',focusId,identitySlug:identity,label:'Repeat',title:'Split-step rhythm',detail:'Recover after contact.',href:'/level-up/'+identity+'?focus='+focusId,completedAt:null})
const plan=()=>({version:1,id:'week',identitySlug:identity,weekStart:'2026-10-19',summary:'Keep your feet active.',strongestFocus:'Recovery',reps:[rep()],sharedWithCoach:false,coachUserId:null,studentLinkId:null,coachResponse:null,createdAt:date,updatedAt:date})
const work=()=>({ok:true,coachLinks:[{id:'link',playerUserId:owner,identitySlug:identity,status:'active'}],assignments:[{id:'assignment',studentLinkId:'link',title:'Recover before judging',focus:'Movement',dueDate:'2026-10-24',status:'assigned',assignment:{cardId:'split-step-rhythm',detail:'Keep the first step quiet.',expectedEvidence:'One repeatable cue.'},updatedAt:date}]})
const client=(id=owner)=>({auth:{getSession:async()=>({data:{session:{user:{id},access_token:'synthetic'}},error:null})}} as unknown as SupabaseClient)
const response=(data:unknown,status=200)=>({data,status,headers:{},url:''})
describe('native training inbox',()=>{
 it('shares pack calendar shortcuts across feedback and history while separating repeated slots, assignments and revisions',()=>{
  const raw=work(),assignment=raw.assignments[0];assignment.status='completed'
  Object.assign(assignment.assignment,{levelUpPack:{id:'pack',title:'Return pack',focus:'Recovery',items:[{cardId:'split-step-rhythm',title:'First split',proof:'Land quietly.',status:'completed'},{cardId:'split-step-rhythm',title:'Second split',proof:'Recover to center.',status:'assigned'}]},coachReview:{note:'Balanced.',nextFocus:'Land early.',reviewedAt:date}})
  const read=()=>trainingInboxLaunches([],parseTrainingCoachWork(raw,owner)),before=JSON.stringify(raw),launches=read(),history=launches.filter(row=>JSON.parse(row.key)[0]==='coach'),feedback=launches.filter(row=>JSON.parse(row.key)[0]==='feedback')
  expect(history.map(row=>row.practiceSourceKey)).toEqual([JSON.stringify([assignment.id,date,'split-step-rhythm',0]),JSON.stringify([assignment.id,date,'split-step-rhythm',1])]);expect(feedback.map(row=>row.practiceSourceKey)).toEqual(history.map(row=>row.practiceSourceKey))
  expect(launches.every(row=>!row.checkInAssignmentId&&!row.assignmentRep)).toBe(true);expect(feedback.map(row=>row.packRep?.proof)).toEqual(['Land quietly.','Recover to center.']);expect(JSON.stringify(raw)).toBe(before)
  const original=history[0].practiceSourceKey;assignment.updatedAt='2026-11-01T00:00:00Z';expect(read()[0].practiceSourceKey).not.toBe(original);assignment.updatedAt=date;assignment.id='another-pack-assignment';expect(read()[0].practiceSourceKey).not.toBe(original)
 })
 it('opens only saved reviews from their exact recorded assignment without adding a check-in action',()=>{
  const raw=work(),source=raw.assignments[0],review={note:'Stay balanced.',nextFocus:'Recover early.',reviewedAt:date}
  Object.assign(source.assignment,{coachReview:review})
  raw.assignments.push(...[
   {id:'old"review',title:'Return <review>',status:'completed',assignment:{coachReview:review}},
   {id:'checked-in',status:'assigned',assignment:{coachReview:review,playerCheckIn:{recap:'Done.',evidence:'4/5',completedAt:date}}},
   {id:'pending',status:'completed',assignment:{playerCheckIn:{recap:'Done.',evidence:'4/5',completedAt:date}}},
   {id:'no-review',status:'completed',assignment:{}},
  ].map(row=>({...source,...row,assignment:{...source.assignment,...row.assignment,coachReview:row.assignment.coachReview}})))
  const parsed=parseTrainingCoachWork(raw,owner),before=JSON.stringify(parsed),markup=trainingCoachWorkHtml(parsed)
  expect(markup.match(/data-coach-feedback=/g)).toHaveLength(2)
  expect(markup).toContain('data-coach-feedback="old&quot;review"');expect(markup).toContain('Read feedback<span class="sr-only"> Return &lt;review&gt;</span>')
  expect(markup).toContain('data-coach-feedback="checked-in"');expect(markup).not.toMatch(/data-coach-feedback="(?:assignment|pending|no-review)"|data-coach-checkin="(?:old|checked-in|pending|no-review)/)
  expect(trainingCoachFeedback(parsed,'old"review')?.assignment.title).toBe('Return <review>');expect(JSON.stringify(parsed)).toBe(before)
 })
 it('distinguishes submitted check-ins awaiting feedback from reviewed and merely completed work',()=>{
  const raw=work(),source=raw.assignments[0]
  raw.assignments.push(...[
   {id:'waiting',status:'completed',assignment:{playerCheckIn:{recap:'Finished my return practice.',evidence:'4/5',completedAt:date}}},
   {id:'also-waiting',status:'assigned',assignment:{playerCheckIn:{recap:'Sent my serve practice.',evidence:'',completedAt:date}}},
   {id:'reviewed',status:'completed',assignment:{playerCheckIn:{recap:'My earlier session.',evidence:'',completedAt:date},coachReview:{note:'Good recovery.',nextFocus:'Split first.',reviewedAt:date}}},
   {id:'completed-only',status:'completed',assignment:{}},
  ].map(row=>({...source,...row,assignment:{...source.assignment,...row.assignment}})))
  const parsed=parseTrainingCoachWork(raw,owner),before=JSON.stringify(parsed),markup=trainingCoachWorkHtml(parsed)
  expect(markup.match(/data-coach-review="waiting"/g)).toHaveLength(2);expect(markup.match(/data-coach-review="reviewed"/g)).toHaveLength(1);expect(markup).toContain('2 check-ins are awaiting coach feedback.');expect(markup).toContain('Coach feedback available');expect(JSON.stringify(parsed)).toBe(before)
  const selected=trainingCoachWorkHtml(parsed,new Date(),'waiting');expect(selected).toContain('1 check-in is awaiting coach feedback.');expect(selected.indexOf('Awaiting coach feedback')).toBeLessThan(selected.indexOf('Finished my return practice.'))
 })
 it('clears waiting status after feedback and never treats private practice, an empty check-in or an unfinished assignment as a submitted check-in',()=>{
  const raw=work(),source=raw.assignments[0]
  Object.assign(source.assignment,{coachReview:{note:'An early note.',nextFocus:'',reviewedAt:date},playerCheckIn:{recap:'',evidence:'',completedAt:date}})
  const active=trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner));expect(active).not.toContain('data-coach-review');expect(active).not.toContain('training-feedback-waiting')
  source.status='completed';source.assignment=Object.assign({...source.assignment},{playerCheckIn:{recap:'My completed practice.',evidence:'',completedAt:date}})
  const reviewed=trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner));expect(reviewed).toContain('data-coach-review="reviewed"');expect(reviewed).not.toContain('Awaiting coach feedback');expect(reviewed).not.toContain('training-feedback-waiting')
 })
 it('pairs requested feedback with its complete original check-in without showing unrelated metadata or another assignment’s proof',()=>{
  const raw=work(),source=raw.assignments[0],recap='My original recap.\n'+'Recovered before contact. '.repeat(20)
  raw.assignments.push({...source,id:'reviewed',status:'completed',assignment:Object.assign({...source.assignment},{playerCheckIn:{recap,evidence:'Eight of ten deep returns.',completedAt:date,privateField:'PRIVATE_CHECK_IN'},coachReview:{note:'Good balance.',nextFocus:'Land early.',reviewedAt:date},privateNotes:'PRIVATE_ASSIGNMENT'})},{...source,id:'newer',status:'completed',assignment:Object.assign({...source.assignment},{playerCheckIn:{recap:'OTHER_RECAP',evidence:'OTHER_PROOF',completedAt:date},coachReview:{note:'Newer feedback.',nextFocus:'Serve wide.',reviewedAt:'2026-11-01T00:00:00Z'}})})
  const parsed=parseTrainingCoachWork(raw,owner),before=JSON.stringify(parsed),markup=trainingCoachWorkHtml(parsed,new Date(),undefined,'reviewed'),start=markup.indexOf('<details class="training-inbox-fold training-feedback-check-in"'),reference=markup.slice(start,markup.indexOf('</details>',start)+10)
  expect(reference).toContain(recap.trim());expect(reference).toContain('Eight of ten deep returns.');expect(reference).toContain('datetime="2026-10-25T06:00:00.000Z"');expect(reference).toContain('[&quot;feedback-check-in&quot;,&quot;reviewed&quot;]');expect(reference).not.toMatch(/PRIVATE_CHECK_IN|PRIVATE_ASSIGNMENT|OTHER_RECAP|OTHER_PROOF|<input|<button|<textarea/);expect(reference).not.toMatch(/\sopen[\s>]/);expect(JSON.stringify(parsed)).toBe(before)
 })
 it('escapes recorded feedback references and omits a missing check-in without inventing a date or proof',()=>{
  const raw=work(),source=raw.assignments[0];source.status='completed';Object.assign(source.assignment,{playerCheckIn:{recap:'<script>My recap</script>',evidence:'',completedAt:'unavailable'},coachReview:{note:'Good balance.',nextFocus:'Recover.',reviewedAt:date}})
  const markup=trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner));expect(markup).toContain('&lt;script&gt;My recap&lt;/script&gt;');expect(markup).not.toContain('<script>');expect(markup).toContain('Check-in date unavailable.');expect(markup).toContain('No proof added.');expect(markup).not.toContain('Invalid Date')
  delete (source.assignment as Record<string,unknown>).playerCheckIn;expect(trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner))).not.toContain('training-feedback-check-in')
 })
 it('shares a saved-practice source across feedback and history while keeping assignments, revisions and drills separate',()=>{
  const raw=work(),assignment=raw.assignments[0]
  assignment.status='completed';Object.assign(assignment.assignment,{coachReview:{note:'Good balance.',nextFocus:'Recover first.',reviewedAt:date}})
  const read=()=>trainingInboxLaunches([],parseTrainingCoachWork(raw,owner)),before=JSON.stringify(raw),launches=read()
  expect(launches).toHaveLength(2)
  expect(launches.map(row=>row.practiceSourceKey)).toEqual([JSON.stringify([assignment.id,date,'split-step-rhythm']),JSON.stringify([assignment.id,date,'split-step-rhythm'])])
  expect(JSON.stringify(raw)).toBe(before)
  const original=launches[0].practiceSourceKey
  assignment.updatedAt='2026-10-26T06:00:00Z';expect(read()[0].practiceSourceKey).not.toBe(original)
  assignment.updatedAt=date;assignment.id='another-assignment';expect(read()[0].practiceSourceKey).not.toBe(original)
  assignment.id='assignment';assignment.assignment.cardId='serve-target-call';expect(read()[0].practiceSourceKey).not.toBe(original)
  expect(trainingInboxLaunches(parseTrainingPlans({ok:true,plans:[plan()]}),null).every(row=>!row.practiceSourceKey)).toBe(true)
 })
 it('keeps each single assignment’s instructions, proof and recorded state in its own launch without changing the source',()=>{
  const raw=work(),assignment=raw.assignments[0]
  Object.assign(assignment.assignment,{reps:12,tracker:['Recover after contact.'],playerPlusPrompt:'Name the first move.'})
  const active=parseTrainingCoachWork(raw,owner),snapshot=JSON.stringify(active)
  expect(trainingInboxLaunches([],active)[0].assignmentRep).toEqual({title:assignment.title,focus:assignment.focus,dueDate:assignment.dueDate,recorded:false,detail:assignment.assignment.detail,volume:'12 reps',tracker:['Recover after contact.'],prompt:'Name the first move.',expectedEvidence:assignment.assignment.expectedEvidence})
  expect(JSON.stringify(active)).toBe(snapshot)
  assignment.status='completed';Object.assign(assignment.assignment,{coachReview:{note:'Good balance.',nextFocus:'Recover first.',reviewedAt:date}})
  const recorded=trainingInboxLaunches([],parseTrainingCoachWork(raw,owner))
  expect(recorded.filter(row=>JSON.parse(row.key)[0]==='feedback').map(row=>row.assignmentRep)).toEqual([{...trainingInboxLaunches([],active)[0].assignmentRep,recorded:true}])
  expect(trainingInboxLaunches(parseTrainingPlans({ok:true,plans:[plan()]}),null).every(row=>!row.assignmentRep)).toBe(true)
  Object.assign(assignment.assignment,{levelUpPack:{id:'pack',title:'Return',focus:'Movement',items:[{cardId:'split-step-rhythm',title:'Split first',proof:'Recover.',status:'assigned'}]}})
  expect(trainingInboxLaunches([],parseTrainingCoachWork(raw,owner)).every(row=>!row.assignmentRep)).toBe(true)
 })
 it('renders complete escaped assignment instructions and proof in ordinary and compact views, keeping recorded dates explicit',()=>{
  const rep={title:'<script>Return</script>',focus:'Balance & recovery',dueDate:'2026-10-24',recorded:true,detail:'First line\n'+('Recover after contact. ').repeat(20),volume:'12 reps',tracker:['<img src=x>'],expectedEvidence:'Count deep returns.',prompt:'Name your next focus.'}
  for(const markup of [trainingAssignmentRepHtml(rep),trainingAssignmentRepHtml(rep,{onCourt:true})]){
   expect(markup).toContain('&lt;script&gt;Return&lt;/script&gt;');expect(markup).not.toContain('<script>');expect(markup).toContain('&lt;img src=x&gt;');expect(markup).not.toContain('<img ')
   expect(markup).toContain(rep.detail);expect(markup).toContain(rep.expectedEvidence);expect(markup).toContain(rep.prompt);expect(markup).toContain('12 reps')
   expect(markup).toContain('Recorded coach assignment');expect(markup).toContain('Originally due');expect(markup).toContain('datetime="2026-10-24"')
  }
  const empty={...rep,detail:'',focus:'',dueDate:null,expectedEvidence:'',tracker:[],volume:'',prompt:'',recorded:false}
  expect(trainingAssignmentRepHtml(empty)).toContain('No extra instructions were set for this drill.')
  expect(trainingAssignmentRepHtml(empty)).not.toContain('Proof to bring');expect(trainingAssignmentRepHtml(empty)).not.toContain('<time')
  expect(trainingAssignmentRepHtml(null)).toBe('')
 })
 it('carries the exact resolved weekly title and instructions, retaining original positions without guessing unsupported cards',()=>{
  const raw={...plan(),reps:[rep('written','retired-card'),{...rep(),title:'Forehand recovery',detail:'Recover to the right.'},{...rep('r2'),title:'Backhand recovery',detail:'Recover to the left.'}]}
  const parsed=parseTrainingPlans({ok:true,plans:[raw]}),before=JSON.stringify(parsed)
  const launches=trainingInboxLaunches(parsed,null)
  expect(launches.map(row=>row.weekRep)).toEqual([
   {title:'Forehand recovery',detail:'Recover to the right.',weekStart:raw.weekStart,position:2,total:3},
   {title:'Backhand recovery',detail:'Recover to the left.',weekStart:raw.weekStart,position:3,total:3},
  ])
  expect(launches.every(row=>!row.packRep)).toBe(true);expect(JSON.stringify(parsed)).toBe(before)
  const replacement={...raw,sharedWithCoach:true,studentLinkId:'link',coachUserId:'coach',coachResponse:{action:'replaced',targetRepId:'r1',replacementRep:{...rep('replacement','return-depth-lane'),title:'Wide return',detail:'Return deep, then recover behind the baseline.'},note:'Recover first.',coachUserId:'coach',updatedAt:date,playerReply:null}}
  const replaced=parseTrainingPlans({ok:true,plans:[replacement]}),snapshot=JSON.stringify(replaced)
  expect(trainingInboxLaunches(replaced,null)[0]).toMatchObject({key:JSON.stringify(['plan','week','r1']),cardId:'return-depth-lane',weekRep:{title:'Wide return',detail:'Return deep, then recover behind the baseline.',position:2,total:3}})
  expect(JSON.stringify(replaced)).toBe(snapshot)
  expect(trainingInboxLaunches([],parseTrainingCoachWork(work(),owner)).every(row=>!row.weekRep)).toBe(true)
 })
 it('keeps complete weekly instructions as escaped text, with the saved date and explicit empty-instruction copy',()=>{
  const value={title:'<script>Recovery</script>',detail:'Line one\n'+('Keep your first move balanced. ').repeat(20),weekStart:'2026-10-19',position:2,total:3}
  for(const markup of [trainingWeekRepHtml(value),trainingWeekRepHtml(value,{onCourt:true})]){
   expect(markup).toContain('&lt;script&gt;');expect(markup).not.toContain('<script>')
   expect(markup).toContain(value.detail);expect(markup).toContain('datetime="2026-10-19"');expect(markup).toContain('Weekly rep · 2 of 3')
  }
  expect(trainingWeekRepHtml({...value,detail:''})).toContain('No extra instructions were set for this rep.')
  expect(trainingWeekRepHtml(null)).toBe('')
 })
 it('keeps each repeated pack slot’s full target in active and feedback launches without changing source records',()=>{
  const raw=work(),source=raw.assignments[0]
  Object.assign(source.assignment,{levelUpPack:{id:'pack',title:'Return positions',focus:'Spacing',items:[
   {cardId:'split-step-rhythm',title:'Wide return',proof:'Recover to the center.',status:'completed'},
   {cardId:'split-step-rhythm',title:'Body return',proof:'Create space first.',status:'started'},
   {cardId:'legacy-card',title:'Written rep',proof:'Follow the written plan.',status:'assigned'},
  ]}})
  const active=parseTrainingCoachWork(raw,owner),before=JSON.stringify(active)
  expect(trainingInboxLaunches([],active).map(row=>row.packRep)).toEqual([
   {assignment:source.title,title:'Wide return',proof:'Recover to the center.',position:1,total:3},
   {assignment:source.title,title:'Body return',proof:'Create space first.',position:2,total:3},
  ])
  expect(JSON.stringify(active)).toBe(before)
  Object.assign(source.assignment,{coachReview:{note:'Good balance.',nextFocus:'Land first.',reviewedAt:date}});source.status='completed'
  const recorded=parseTrainingCoachWork(raw,owner),snapshot=JSON.stringify(recorded),launches=trainingInboxLaunches([],recorded)
  expect(launches.filter(row=>JSON.parse(row.key)[0]==='feedback').map(row=>row.packRep)).toEqual(trainingInboxLaunches([],active).map(row=>row.packRep))
  expect(JSON.stringify(recorded)).toBe(snapshot)
  expect(trainingInboxLaunches(parseTrainingPlans({ok:true,plans:[plan()]}),parseTrainingCoachWork(work(),owner)).every(row=>!row.packRep)).toBe(true)
 })
 it('renders complete pack targets as escaped read-only text and states when no extra target was set',()=>{
  const rep={assignment:'<img src=x>',title:'<script>Body return</script>',proof:'Line one\n'+('Keep room for the return. ').repeat(20),position:2,total:3}
  for(const markup of [trainingPackRepHtml(rep),trainingPackRepHtml(rep,{onCourt:true})]){
   expect(markup).toContain('&lt;img');expect(markup).toContain('&lt;script&gt;')
   expect(markup).not.toContain('<img ');expect(markup).not.toContain('<script>')
   expect(markup).toContain(rep.proof);expect(markup).toContain('Pack drill · 2 of 3')
  }
  expect(trainingPackRepHtml({...rep,proof:''})).toContain('No extra target was set for this drill.')
  expect(trainingPackRepHtml(null)).toBe('')
 })
 it('preserves the full cue as escaped text in ordinary and compact court views',()=>{
  const cue='<img src=x onerror=alert(1)>\n'+('Recover before contact. ').repeat(20)+'🎾'
  for(const markup of [trainingCoachCueHtml(cue),trainingCoachCueHtml(cue,{onCourt:true})]){
   expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;\n'+('Recover before contact. ').repeat(20)+'🎾')
   expect(markup).not.toContain('<img ')
  }
  expect(trainingCoachCueHtml('',{onCourt:true})).toBe('')
 })
 it('keeps calendar drill links and confirmed progress scoped to the exact rep and owner',()=>{
  const values=new Map<string,string>()
  const dispatchEvent=vi.fn()
  vi.stubGlobal('window',{dispatchEvent,localStorage:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)}})
  try{
   const id='player-calendar-11111111-1111-4111-8111-111111111111',target={planId:'week',repId:'r1',identitySlug:identity,weekStart:'2026-10-19'}
   saveCalendarWeeklyRep(owner,id,target)
   expect(readCalendarWeeklyReps(owner).get(id)).toEqual(target)
   expect(readCalendarWeeklyReps('another-owner').size).toBe(0)
   const otherEvent='player-calendar-22222222-2222-4222-8222-222222222222'
   saveCalendarWeeklyRep(owner,otherEvent,{...target,repId:'r2'})
   saveCalendarWeeklyRep('another-owner',id,target)
   const doneAt='2026-10-25T07:00:00Z',reopenedAt='2026-10-25T08:00:00Z'
   const openPlan=plan()
   const donePlan={...openPlan,updatedAt:doneAt,reps:[{...rep(),completedAt:doneAt},rep('r2')]}
   const sync=(...plans:unknown[])=>syncCalendarWeeklyRepProgress(owner,parseTrainingPlans({ok:true,plans},owner))
   sync({...donePlan,weekStart:'2026-10-12'})
   expect(readCalendarWeeklyReps(owner).get(id)).toEqual(target)
   sync(donePlan)
   expect(readCalendarWeeklyReps(owner).get(id)?.progress).toEqual({completed:true,version:Date.parse(doneAt)})
   expect(readCalendarWeeklyReps(owner).get(otherEvent)?.progress?.completed).toBe(false)
   expect(readCalendarWeeklyReps('another-owner').get(id)).toEqual(target)
   sync(openPlan)
   expect(readCalendarWeeklyReps(owner).get(id)?.progress?.completed).toBe(true)
   sync({...openPlan,updatedAt:reopenedAt})
   expect(readCalendarWeeklyReps(owner).get(id)?.progress?.completed).toBe(false)
   saveCalendarWeeklyRep(owner,id,null)
   expect([...readCalendarWeeklyReps(owner).keys()]).toEqual([otherEvent])
   expect(dispatchEvent.mock.calls.map(([event])=>[event.type,event.detail])).toEqual([
    [CALENDAR_WEEKLY_REP_CHANGED,{owner,calendarChanged:true}],
    [CALENDAR_WEEKLY_REP_CHANGED,{owner,calendarChanged:true}],
    [CALENDAR_WEEKLY_REP_CHANGED,{owner:'another-owner',calendarChanged:true}],
    [CALENDAR_WEEKLY_REP_CHANGED,{owner,calendarChanged:false}],
    [CALENDAR_WEEKLY_REP_CHANGED,{owner,calendarChanged:false}],
   ])
   clearCalendarWeeklyReps(owner)
   clearCalendarWeeklyReps('another-owner')
   expect(values.size).toBe(0)
  }finally{vi.unstubAllGlobals()}
 })
 it('distinguishes valid empty account results from malformed responses',()=>{expect(parseTrainingPlans({ok:true,plans:[]})).toEqual([]);expect(parseTrainingCoachWork({ok:true,coachLinks:[],assignments:[]},owner)).toEqual({links:[],assignments:[]});for(const r of [{ok:false,plans:[]},{ok:true},{ok:true,plans:[null]}])expect(()=>parseTrainingPlans(r)).toThrow()})
 it('rejects duplicate, oversized, malformed and partially valid weekly plans',()=>{const p=plan();for(const plans of [[p,p],Array(13).fill(p),[{...p,weekStart:'2026-02-30'}],[{...p,reps:[rep(),{...rep('r2'),kind:'invented'}]}],[{...p,reps:[rep(),rep()]}],[{...p,createdAt:'yesterday'}],[{...p,reps:[{...rep(),completedAt:'later'}]}]])expect(()=>parseTrainingPlans({ok:true,plans})).toThrow()})
 it('withholds a nested weekly reply belonging to another account',()=>{const p={...plan(),coachResponse:{action:'acknowledged',note:'Ready',coachUserId:'coach',updatedAt:date,playerReply:{action:'question',message:'Private reply',playerUserId:'other',updatedAt:date}}};expect(()=>parseTrainingPlans({ok:true,plans:[p]},owner)).toThrow()})
 it('withholds coach records for a wrong owner, missing link, duplicates, invalid status or due date',()=>{const w=work();for(const value of [{...w,coachLinks:[{...w.coachLinks[0],playerUserId:'other'}]},{...w,coachLinks:[]},{...w,assignments:[w.assignments[0],w.assignments[0]]},{...w,assignments:[{...w.assignments[0],status:'draft'}]},{...w,assignments:[{...w.assignments[0],dueDate:'2026-02-30'}]}])expect(()=>parseTrainingCoachWork(value,owner)).toThrow()})
 it('uses coach replacement reps and never guesses a card from a title or external URL',()=>{const p={...plan(),coachResponse:{action:'replaced',note:'Reset first.',targetRepId:'r1',replacementRep:rep('new','double-fault-reset'),coachUserId:'coach',updatedAt:date,playerReply:null}};const plans=parseTrainingPlans({ok:true,plans:[p]});expect(trainingInboxLaunches(plans,null)[0].cardId).toBe('double-fault-reset');const unknown=parseTrainingPlans({ok:true,plans:[{...plan(),reps:[{...rep('r2','unknown'),title:'Split-Step Rhythm'}]}]});expect(trainingInboxLaunches(unknown,null)).toEqual([]);expect(trainingPlansHtml(unknown)).toContain('no exact matching drill card')})
 it('keeps recorded check-ins and coach notes in history without mutating account work',()=>{const w=work();Object.assign(w.assignments[0].assignment,{coachReview:{note:'<script>Keep moving',nextFocus:'Return depth',reviewedAt:date},playerCheckIn:{recap:'Feet stayed quiet',evidence:'3/5 proof',completedAt:date}});const parsed=parseTrainingCoachWork(w,owner),before=JSON.stringify(parsed),view=trainingCoachWorkHtml(parsed,new Date('2026-10-25T12:00:00'));expect(view).toContain('Checked in');expect(view).toContain('Completed work and check-ins (1)');expect(view).not.toContain('data-coach-checkin');expect(view).toContain('&lt;script&gt;');expect(view).not.toContain('<script>');expect(view).toContain('Feet stayed quiet');expect(view).toContain('does not complete an assignment');expect(JSON.stringify(parsed)).toBe(before)})
 it('carries an adjustment only into its exact weekly rep even when the drill repeats',()=>{
  const response={action:'adjusted',note:'Recover first.',targetRepId:'r2',replacementRep:null,coachUserId:'coach',updatedAt:date,playerReply:null}
  const raw={...plan(),reps:[rep(),{...rep('r2'),title:'Recover on the next ball'}],coachResponse:response}
  const adjusted=parseTrainingPlans({ok:true,plans:[raw]},owner)
  expect(trainingInboxLaunches(adjusted,null).map(launch=>launch.coachCue)).toEqual([undefined,'Recover first.'])
  expect(trainingPlansHtml(adjusted)).toContain('For Recover on the next ball')
  const answered=parseTrainingPlans({ok:true,plans:[{...raw,coachResponse:{...response,action:'answered'}}]},owner)
  expect(trainingInboxLaunches(answered,null).every(launch=>!launch.coachCue)).toBe(true)
 })
 it('highlights overdue work ahead of later assignments regardless of the API order',()=>{
  const raw=work(),overdue=raw.assignments[0]
  raw.assignments.unshift({...overdue,id:'tomorrow',title:'Second serves',dueDate:'2026-10-26'})
  const view=trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner),new Date('2026-10-25T12:00:00'))
  expect(view).toContain('Up next')
  expect(view).toContain('Overdue 1d')
  expect(view).toContain('More assigned work (1)')
  expect(view.indexOf(overdue.title)).toBeLessThan(view.indexOf('Second serves'))
 })
 it('opens the exact requested assignment even after completion, and explains a missing assignment',()=>{
  const raw=work(),now=new Date('2026-10-25T12:00:00')
  raw.assignments.push({...raw.assignments[0],id:'tomorrow',title:'Second serves',dueDate:'2026-10-26'})
  const parsed=parseTrainingCoachWork(raw,owner)
  const selected=trainingCoachWorkHtml(parsed,now,'tomorrow')
  expect(selected.indexOf('Second serves')).toBeLessThan(selected.indexOf('Recover before judging'))
  expect(selected).not.toContain('no longer open')
  parsed.assignments[1].status='completed'
  const latest=trainingCoachWorkHtml(parsed,now,'tomorrow')
  expect(latest).not.toContain('That assignment is no longer open')
  expect(latest).toContain('Saved work')
  expect(latest).not.toContain('Completed work and check-ins (1)')
  expect(latest.indexOf('Second serves')).toBeLessThan(latest.indexOf('Recover before judging'))
  expect(latest).not.toContain('data-coach-checkin="tomorrow"')
  expect(trainingCoachWorkHtml(parsed,now,'missing')).toContain('That assignment is no longer open')
 })
 it('shows requested completed feedback once and keeps other active work separate',()=>{
  const raw=work(),source=raw.assignments[0]
  raw.assignments.push({...source,id:'done',title:'Finished return practice',status:'completed',assignment:Object.assign({...source.assignment},{
   playerCheckIn:{recap:'Five deep returns.',evidence:'5/5',completedAt:date},
   coachReview:{note:'Keep this cue once.',nextFocus:'Recover first.',reviewedAt:date},
  })})
  const view=trainingCoachWorkHtml(parseTrainingCoachWork(raw,owner),new Date(), 'done')
  expect(view).toContain('Saved work')
  expect(view.match(/Keep this cue once\./g)).toHaveLength(1)
  expect(view).toContain('More assigned work (1)')
  expect(view).not.toContain('data-coach-checkin="done"')
  expect(view).not.toContain('Completed work and check-ins (1)')
 })
 it('features the newest recorded review and opens requested feedback by exact assignment',()=>{
  const raw=work(),assignment=raw.assignments[0]
  raw.assignments.push(
   {...assignment,id:'older',title:'First-step review',status:'completed',updatedAt:'2026-10-26T00:00:00Z',assignment:Object.assign({...assignment.assignment},{coachReview:{note:'<img src=x>',nextFocus:'Recover first.',reviewedAt:'2026-10-23T00:00:00Z'}})},
   {...assignment,id:'latest',title:'Serve review',status:'completed',assignment:Object.assign({...assignment.assignment,cardId:'unknown'},{coachReview:{note:'Start deeper.',nextFocus:'Split-Step Rhythm',reviewedAt:date}})},
  )
  Object.assign(assignment.assignment,{coachReview:{note:'In progress',nextFocus:'Stay balanced.',reviewedAt:'2026-10-27T00:00:00Z'}})
  const parsed=parseTrainingCoachWork(raw,owner)
  expect(trainingCoachFeedback(parsed)?.assignment.id).toBe('latest')
  expect(trainingCoachWorkHtml(parsed)).not.toContain('Revisit Split-Step Rhythm')
  const opened=trainingCoachWorkHtml(parsed,new Date(),undefined,'older')
  expect(opened).toContain('Revisit Split-Step Rhythm')
  expect(opened).toContain('&lt;img src=x&gt;')
  expect(opened).not.toContain('<img src=x>')
  expect(trainingInboxLaunches([],parsed,'older').find(launch=>launch.coachCue)).toMatchObject({cardId:'split-step-rhythm',coachCue:'Recover first.'})
  expect(trainingCoachWorkHtml({links:[],assignments:[]},new Date(),undefined,'removed')).toContain('That coach feedback is unavailable.')
 })
 it('leads with the unfinished pack drill and keeps repeated cards separately launchable within the display limit',()=>{
  const w=work(),items=Array.from({length:31},(_,slot)=>({
   cardId:slot===2?'retired-drill':'split-step-rhythm',title:`Split step ${slot+1}`,proof:'Land quietly.',status:slot===0?'completed':'assigned',
  }))
  Object.assign(w.assignments[0].assignment,{tracker:['Record your balance.','Split step 2: Land quietly.'],levelUpPack:{id:'pack',title:'Movement block',focus:'Move',items}})
  const parsed=parseTrainingCoachWork(w,owner)
  const launches=trainingInboxLaunches([],parsed)
  expect(launches).toHaveLength(29)
  expect(launches.slice(0,2).map(launch=>JSON.parse(launch.key))).toEqual([
   ['coach','assignment','split-step-rhythm',0],['coach','assignment','split-step-rhythm',1],
  ])
  const view=trainingCoachWorkHtml(parsed)
  expect(view).toMatch(/data-pack-next[\s\S]*?Next drill · 2 of 31[\s\S]*?Split step 2</)
  expect(view).toContain('Other drills (29)')
  expect(view).toContain('Record your balance.')
  expect(view).not.toContain('Split step 2: Land quietly.')
  expect(view).toContain('Split step 3')
  expect(view).not.toContain('Practice privately<span class="sr-only"> Split step 3</span>')
  expect(view).not.toContain('Split step 31')
 })
 it('keeps each recorded assignment’s own cue when revisiting history rather than borrowing the latest feedback',()=>{
  const raw=work(),source=raw.assignments[0]
  Object.assign(source.assignment,{coachReview:{note:'Not checked in',nextFocus:'Do not carry this yet.',reviewedAt:date}})
  raw.assignments.push(...['older','latest'].map((id,index)=>({...source,id,status:'completed',assignment:{...source.assignment,
   coachReview:{note:'Review '+id,nextFocus:index?'Recover deeper.':'Split before contact.',reviewedAt:index?date:'2026-10-23T00:00:00Z'},
  }})))
  const parsed=parseTrainingCoachWork(raw,owner),before=JSON.stringify(parsed)
  const launches=trainingInboxLaunches([],parsed).filter(row=>JSON.parse(row.key)[0]==='coach')
  expect(launches.map(row=>[JSON.parse(row.key)[1],row.coachCue])).toEqual([
   ['assignment',undefined],['older','Split before contact.'],['latest','Recover deeper.'],
  ])
  expect(JSON.stringify(parsed)).toBe(before)
 })
 it('keeps repeated pack slots distinct and carries recorded feedback without preparing another pack check-in',()=>{
  const raw=work(),source=raw.assignments[0]
  Object.assign(source.assignment,{playerCheckIn:{recap:'Practised both returns.',evidence:'4/5',completedAt:date},
   coachReview:{note:'Good balance.',nextFocus:'Land before contact.',reviewedAt:date},
   levelUpPack:{id:'returns',title:'Return positions',focus:'Balance',items:[
    {cardId:'split-step-rhythm',title:'Wide return',proof:'Recover to the center.',status:'completed'},
    {cardId:'split-step-rhythm',title:'Body return',proof:'Create space first.',status:'completed'},
   ]}})
  const parsed=parseTrainingCoachWork(raw,owner),before=JSON.stringify(parsed)
  const launches=trainingInboxLaunches([],parsed).filter(row=>JSON.parse(row.key)[0]==='coach')
  expect(launches.map(row=>JSON.parse(row.key))).toEqual([
   ['coach','assignment','split-step-rhythm',0],['coach','assignment','split-step-rhythm',1],
  ])
  expect(launches.every(row=>row.coachCue==='Land before contact.'&&!row.checkInAssignmentId)).toBe(true)
  expect(JSON.stringify(parsed)).toBe(before)
 })
 it('does not mark historical weekly reps complete or expose arbitrary navigation links',()=>{const plans=parseTrainingPlans({ok:true,plans:[{...plan(),reps:[{...rep(),title:'<img src=x>',href:'/level-up/unknown?redirect=https://example.com'}]}]});const view=trainingPlansHtml(plans);expect(view).toContain('0 of 1 rep complete');expect(view).toContain('&lt;img');expect(view).not.toContain('href=');expect(view).not.toContain('https://example.com');expect(plans[0].reps[0].completedAt).toBeNull()})
 it('shows confirmed practice on the exact rep even when two reps use the same drill',()=>{
  const first={...rep('r1'),title:'First split'},second={...rep('r2'),title:'Second split'}
  const plans=parseTrainingPlans({ok:true,plans:[{...plan(),reps:[first,second]}]})
  const receipt={key:JSON.stringify(['plan','week','r2']),cardId:second.focusId,rating:4,elapsedSeconds:75}
  const view=trainingPlansHtml(plans,true,undefined,receipt)
  expect(view).toContain('0 of 2 reps complete')
  const [,firstCard,secondCard]=view.split('<article class="training-week-rep')
  expect(firstCard).toContain('First split')
  expect(firstCard).not.toContain('Practice saved')
  expect(secondCard).toContain('Practice saved')
  expect(secondCard).toContain('Self-rated proof 4 / 5 · 1m 15s timed')
  expect(secondCard.indexOf('Mark rep done')).toBeLessThan(secondCard.indexOf('Practice privately'))
  const readOnly=trainingPlansHtml(plans,false,undefined,receipt)
  expect(readOnly).toContain('Practice saved')
  expect(readOnly).not.toContain('data-week-mark')
  const changed=parseTrainingPlans({ok:true,plans:[{...plan(),reps:[first,{...second,focusId:'double-fault-reset'}]}]})
  expect(trainingPlansHtml(changed,true,undefined,receipt)).not.toContain('Practice saved')
 })
 it('shows a fully completed week with its reps still available to review',()=>{
  const plans=parseTrainingPlans({ok:true,plans:[{...plan(),reps:[{...rep(),completedAt:date}]}]})
  const view=trainingPlansHtml(plans,true)
  expect(view).toContain('1 of 1 rep complete')
  expect(view).toContain('data-week-complete')
  expect(view).toContain('Completed reps (1)')
  expect(view).toContain('Reopen rep')
  expect(view).not.toContain('training-week-rep-next')
 })
 it('makes bounded read-only, uncached, non-redirecting requests to the existing player APIs',async()=>{const send=vi.fn<TrainingInboxSend>(async()=>response({ok:true,plans:[]}));await loadTrainingPlans(client(),owner,()=>true,send);expect(send).toHaveBeenCalledTimes(1);expect(send.mock.calls[0][0]).toMatchObject({url:'https://www.tenaceiq.com/api/player/level-up-weekly-plan',disableRedirects:true,headers:{Authorization:'Bearer synthetic','Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'}});expect(send.mock.calls[0][0]).not.toHaveProperty('data');const coachSend=vi.fn(async()=>response(work()));expect((await loadTrainingCoachWork(client(),owner,()=>true,coachSend)).assignments).toHaveLength(1)})
 it('sends no request after close or account change and rejects late responses',async()=>{const send=vi.fn<TrainingInboxSend>(async()=>response({ok:true,plans:[]}));await expect(loadTrainingPlans(client('other'),owner,()=>true,send)).rejects.toThrow();await expect(loadTrainingPlans(client(),owner,()=>false,send)).rejects.toThrow();expect(send).not.toHaveBeenCalled();let active=true;await expect(loadTrainingPlans(client(),owner,()=>active,async()=>{active=false;return response({ok:true,plans:[]})})).rejects.toThrow()})
 it('does not turn access or network errors into empty history',async()=>{for(const status of [401,403,500])await expect(loadTrainingPlans(client(),owner,()=>true,async()=>response({ok:true,plans:[]},status))).rejects.toThrow();await expect(loadTrainingCoachWork(client(),owner,()=>true,async()=>{throw Error('offline')})).rejects.toThrow()})
})
