import {centerAction,centerIntent,centerView,type CenterAction,type FamilyCenter} from './family-center'
import {courtView,type CourtUpdates} from './school-courts'
import {guardianAction,guardianActivity,guardianIntent,type GuardianAction,type GuardianActivity} from './school-guardian'
import {arrivalView,type Arrival} from './school-arrivals'
import {squadAction,rosterIntent,rosterView,type SquadAction,type Roster} from './school-squads'
import {planAction,planningView,plannerIntent,type PlanAction,type Planning} from './school-lineup'
import {weekView,type SchoolWeek} from './school-week'
import {seasonView,type SeasonReport} from './school-season'
import {matchAction,matchView,type MatchAction,type Matches} from './school-match'
import {coachingView,practiceAction,uuid,type PracticeAction,type Coaching} from './school-practice'
export const events={practice:'Practice',match:'Team match',meeting:'Team meeting'} as const
export const notices={
 weather:'Weather delay. Wait for the school to confirm the next start time.',
 indoors:'Practice moves indoors. Check the school plan before leaving.',
 early:'Please arrive 15 minutes early for warm-up.',
 equipment:'Bring your racket, a water bottle and court shoes.',
} as const
export const answers={going:'Going',maybe:'Maybe',out:'Can’t go'} as const
type Key<T>=keyof T
export type Answer=Key<typeof answers>
export type SchoolAction=
 | CenterAction
 | GuardianAction
 | SquadAction
 | PlanAction
 | MatchAction
 | PracticeAction
 | {intent:'overview'|'season'|'week'}
 | {intent:'publish';topic:Key<typeof events>;request:string;starts:string}
 | {intent:'publish';topic:Key<typeof notices>;request:string}
 | {intent:'reply';post:string;answer:Answer;revision:number}
 | {intent:'withdraw'|'ack';post:string}
 | {intent:'permission';enabled:boolean}
export type SchoolRequest={action:'school';scope:string}&SchoolAction
export type SchoolPost={
 id:string;topic:Key<typeof events>|Key<typeof notices>;starts:string|null;posted:string;cancelled:boolean
 answer:Answer|null;by:'athlete'|'guardian'|null;revision:number;seen:boolean
 totals:Record<Answer|'seen',number>|null
}
export type SchoolBoard=CourtUpdates&{
 center?:FamilyCenter
 guardianActivity?:GuardianActivity
 arrivals:Arrival[]
 roster:Roster|null
 planning:Planning|null
 week:SchoolWeek|null
 report:SeasonReport|null
 matches:Matches
 coaching:Coaching
 school:string;scope:string;role:'staff'|'guardian'|'athlete';expires:string;posts:SchoolPost[]
 schedule:boolean;announce:boolean;athleteReplies:boolean;permission:boolean|null
 students:number|null;guardians:number|null
}
const date=(v:unknown):v is string=>typeof v==='string'&&v.length<48&&Number.isFinite(Date.parse(v))
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647
const isKey=<T extends object>(o:T,v:unknown):v is keyof T=>typeof v==='string'&&Object.hasOwn(o,v)
export function schoolRequest(input:Record<string,unknown>|null):SchoolRequest|null{
 if(input?.action!=='school'||!uuid(input.scope))return null
 const {intent,scope,enabled,topic,request,starts,post,answer,revision}=input
 const n=Object.keys(input).length
 const action='school' as const
 const center=centerAction(input)
 if(center)return {action,scope,...center}
 const guardian=guardianAction(input)
 if(guardian)return {action,scope,...guardian}
 const squad=squadAction(input)
 if(squad)return {action,scope,...squad}
 const plan=planAction(input)
 if(plan)return {action,scope,...plan}
 const match=matchAction(input)
 if(match)return {action,scope,...match}
 const practice=practiceAction(input)
 if(practice)return {action,scope,...practice}
 if(n===3&&(intent==='overview'||intent==='season'||intent==='week'))return {action,scope,intent}
 if(n===4&&intent==='permission'&&typeof enabled==='boolean')return {action,scope,intent,enabled}
 if(n===4&&(intent==='withdraw'||intent==='ack')&&uuid(post))return {action,scope,intent,post}
 if(n===6&&intent==='reply'&&uuid(post)&&count(revision)&&isKey(answers,answer))return {action,scope,intent,post,revision,answer}
 if(intent==='publish'&&uuid(request)){
  if(n===5&&isKey(notices,topic))return {action,scope,intent,topic,request}
  if(n===6&&isKey(events,topic)&&date(starts)&&new Date(starts).toISOString()===starts)return {action,scope,intent,topic,request,starts}
 }
 return null
}

// Validate and project every field in both directions. Never forward a recipient
// list, an arbitrary message, or an unrecognized role from a database response.
export function schoolBoard(data:unknown,scope:string,intent:SchoolAction['intent']='overview'):SchoolBoard{
 const b=data as SchoolBoard
 const staff=b?.role==='staff',guardian=b?.role==='guardian'
 if(!b||b.scope!==scope||!uuid(scope)||(!staff&&!guardian&&b.role!=='athlete')||
  typeof b.school!=='string'||!b.school.trim()||b.school.length>96||!date(b.expires)||
  !Array.isArray(b.posts)||b.posts.length>60||
  [b.announce,b.schedule,b.athleteReplies].some(v=>typeof v!=='boolean')||
  (guardian?typeof b.permission!=='boolean':b.permission!==null)||
  (staff?(!count(b.students)||!count(b.guardians)||b.athleteReplies):(b.students!==null||b.guardians!==null||b.schedule||b.announce)))throw Error('School access unavailable')
 const posts=b.posts.map(row=>{
  const {id,topic,posted,starts,cancelled,answer,by,revision,seen,totals:t}=row
  const event=isKey(events,topic)
  if(!uuid(id)||!date(posted)||typeof cancelled!=='boolean'||typeof seen!=='boolean'||!count(revision)||
   (event?!date(starts):(!isKey(notices,topic)||starts!==null))||
   (answer===null?(by!==null||revision!==0):(!event||staff||!isKey(answers,answer)||!['athlete','guardian'].includes(by??'')||revision<1))||
   (staff?(!t||![t.going,t.maybe,t.out,t.seen].every(count)):t!==null))throw Error('School post unavailable')
  return {id,topic,posted,starts,cancelled,answer,by,revision,seen,totals:t?{going:t.going,maybe:t.maybe,out:t.out,seen:t.seen}:null}
 })
 const {school,role,expires,schedule,announce,permission,athleteReplies,students,guardians}=b
 const coaching=coachingView(b.coaching,role),matches=matchView(b.matches,role)
 if(intent==='week'&&!staff)throw Error('Staff access required')
 const report=intent==='season'||intent==='week'?seasonView(b.report!,staff,matches,coaching):null
 const roster=plannerIntent(intent)?rosterView(b.roster,staff,matches,rosterIntent(intent)):null
 return {school,scope,role,expires,schedule,announce,permission,athleteReplies,students,guardians,posts,
  ...centerIntent(intent)?{center:centerView(b.center,role,coaching.shared)}:{},
  ...guardianIntent(intent)?{guardianActivity:guardianActivity(b.guardianActivity,role,coaching)}:{},
  roster,...courtView(b,staff,matches,roster,posts),arrivals:arrivalView(b.arrivals,role,matches),
  planning:plannerIntent(intent)?planningView(b.planning,role,matches):null,
  coaching,matches,report,week:intent==='week'?weekView(b.week!,report!,matches.enabled,coaching.enabled):null}
}
