import {coachPracticeBlock} from '../../lib/coach-practice-block'
import {getCoachAssignmentReview,getPlayerAssignmentCheckIn,type CoachAssignment} from '../../lib/coach-storage'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {practiceBlockTiming,readPracticeBlock} from '../../lib/tiq-growth'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {DevelopmentPlan,developmentProgress} from './development-plan'
import type {TrainingCoachWork} from './training-inbox-data'

export function practiceFocusFields(id:string,pace:number,now=new Date()){
 const skill=tiqSkills.find(item=>item.id===id)
 if(!skill||![1,2,3].includes(pace))return
 return {
  title:'30-day plan · '+skill.skill,focus:skill.skill+' · '+skill.drill.title,
  dueDate:shiftCalendarDay(localCalendarDate(now),29),instructions:skill.target,
  evidence:'After four weeks, repeat your first drill in the same mode and setup. Share your practice days and what changed.',
  assessmentDrill:skill.id,planPace:String(pace)
 }
}

export function practiceFocusBlock(fields:Record<string,string>,now=new Date()){
 const block=readPracticeBlock({version:1,skill:fields.assessmentDrill,reviewDate:fields.dueDate,
  sessions:Number(fields.planPace)*4,target:fields.instructions.trim()})
 if(practiceBlockTiming(block,now)!=='ready'||block.reviewDate<localCalendarDate(now))throw Error('Choose a current review date.')
 return block
}

function linkedBlock(work:TrainingCoachWork,assignment:CoachAssignment){
 if(!work.links.some(link=>link.id===assignment.studentLinkId&&link.status==='active'))return
 const block=coachPracticeBlock(assignment)
 if(!block||block.reviewDate!==assignment.dueDate)return
 return block
}

// A player elects one specific assignment. A second coach who assigned the
// same drill must never inherit that choice, even when the first link closes.
export function focusOffers(work:TrainingCoachWork|null,now:Date){
 if(!work)return []
 return work.assignments.flatMap(assignment=>{
  if(assignment.status!=='assigned'||Object.hasOwn(assignment.assignment,'playerCheckIn')||
    Object.hasOwn(assignment.assignment,'coachReview'))return []
  const block=linkedBlock(work,assignment)
  if(!block||block.sessions%4!==0||block.reviewDate<localCalendarDate(now)||practiceBlockTiming(block,now)!=='ready')return []
  const skill=tiqSkills.find(item=>item.id===block.skill)!
  return [{assignment,block,skill,pace:block.sessions/4}]
 }).sort((a,b)=>a.block.reviewDate.localeCompare(b.block.reviewDate))
}

// The player inbox doesn't provide coach names. Don't ask a player to guess
// when the title, review date and focus match across different connections.
export function distinctFocusOffers(offers:ReturnType<typeof focusOffers>){
 return offers.filter(a=>!offers.some(b=>a.assignment.studentLinkId!==b.assignment.studentLinkId&&
  a.skill.id===b.skill.id&&a.block.reviewDate===b.block.reviewDate&&
  a.assignment.title.trim().toLowerCase()===b.assignment.title.trim().toLowerCase()))
}

export function planConnection(work:TrainingCoachWork|null,plan:DevelopmentPlan){
 if(!work||!plan.source||!plan.sourceLink)return
 const assignment=work.assignments.find(item=>item.id===plan.source)
 if(assignment?.studentLinkId!==plan.sourceLink)return
 const block=assignment&&linkedBlock(work,assignment)
 if(!assignment||!block||block.skill!==plan.skill)return
 const check=getPlayerAssignmentCheckIn(assignment.assignment)
 if(assignment.status==='assigned'&&!Object.hasOwn(assignment.assignment,'playerCheckIn')&&!Object.hasOwn(assignment.assignment,'coachReview')){
  return {assignment,block,sent:false,review:null}
 }
 if(assignment.status==='completed'&&check)return {assignment,block,sent:true,review:getCoachAssignmentReview(assignment.assignment)}
}

export type PlanCheckIn={assignment:CoachAssignment;recap:string;evidence:string}
export function planCheckIn(plan:DevelopmentPlan,progress:ReturnType<typeof developmentProgress>,work:TrainingCoachWork|null,
 options?:{impact?:string;request?:boolean}):PlanCheckIn|undefined{
 const connection=planConnection(work,plan)
 if(!connection||connection.sent||progress.truncated||progress.day<1||progress.skill.id!==plan.skill)return
 const {assignment}=connection
 const {first,retest,weeks,met,day,skill}=progress
 const count=weeks.reduce((total,week)=>total+week.days,0)
 if(!count||!first)return
 const recap=['30-day plan · '+skill.drill.title+' · Day '+Math.min(day,30)+' of 30',
  options?.impact,options?.request?'Could you review my focus and suggest a drill or pace for the next week?':''].filter(Boolean).join('\n')
 const started=Math.min(4,Math.ceil(day/7))
 const evidence=[count+' practice '+(count===1?'day':'days')+' in the first four weeks.',
  'Target · '+plan.pace+(plan.pace===1?' day':' days')+' a week.',
  started===1?(met?'Week 1 goal met.':'Week 1 in progress.'):'Weekly goal met in '+met+' of '+started+' weeks so far.']
 if(retest)evidence.push('First run → retest · '+first.result.clean+'/'+first.result.attempts+' → '+retest.result.clean+'/'+retest.result.attempts+'.')
 return {assignment,recap,evidence:evidence.join(' ')}
}

export function confirmPlanRecipient(work:TrainingCoachWork,requested:CoachAssignment){
 const fresh=work.assignments.find(item=>item.id===requested.id)
 if(!fresh||!Number.isFinite(Date.parse(fresh.updatedAt))||fresh.studentLinkId!==requested.studentLinkId||fresh.updatedAt!==requested.updatedAt||
    fresh.title!==requested.title||fresh.status!=='assigned'||Object.hasOwn(fresh.assignment,'playerCheckIn')||
    Object.hasOwn(fresh.assignment,'coachReview'))return
 const block=linkedBlock(work,fresh),before=coachPracticeBlock(requested)
 if(!before||!block||before.skill!==block.skill||before.reviewDate!==block.reviewDate||
  before.target!==block.target||before.sessions!==block.sessions)return
 return fresh
}
