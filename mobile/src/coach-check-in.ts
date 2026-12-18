import {assignmentDrillId} from './coach-challenge'
import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp,type HttpOptions,type HttpResponse} from '@capacitor/core'
import {buildPlayerAssignmentCompletion,getCoachAssignmentPack,getPlayerAssignmentCheckIn,type CoachAssignment} from '../../lib/coach-storage'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {parseTrainingCoachWork,type TrainingCoachLink} from './training-inbox-data'
import type {TrainingSession} from './level-up-data'
import {readDrillEvidence} from './drill-progress'
import {trainingTime} from './level-up-model'
import {trainingContextLabel} from '../../lib/level-up/training-context'
export type CoachCheckIn={assignment:CoachAssignment;link:TrainingCoachLink;recap:string;evidence:string}
export type CoachCheckInSend=(method:'GET'|'PATCH',options:HttpOptions)=>Promise<HttpResponse>
export type CoachPracticeStats=Pick<TrainingSession,'drillTitle'|'rating'|'elapsedSeconds'|'completedAt'>&{roundResult?:string;context?:string}
export const coachCheckInEvidenceLimit=300
export const coachCheckInRecapLimit=700

function recordedPracticeContext(value:unknown){
 if(value==='alone'||value==='partner'||value==='singles'||value==='doubles'||value==='coach')return value
}
export function coachPracticeStatsText(practice:CoachPracticeStats){
 const context=recordedPracticeContext(practice.context)
 return `Self-rated proof ${practice.rating}/5${context?` · ${trainingContextLabel(context)}`:''}${practice.elapsedSeconds?` · ${trainingTime(practice.elapsedSeconds)} timed`:''}`
}
export function coachPracticeEvidencePreview(evidence:string,practice:CoachPracticeStats){
 const lines=[`${practice.drillTitle} · ${coachPracticeStatsText(practice)}`,...(practice.roundResult?[practice.roundResult]:[])]
 const existing=new Set(evidence.split('\n')),missing=lines.filter(line=>!existing.has(line))
 const text=missing.length?[evidence.trimEnd(),...missing].filter(Boolean).join('\n'):evidence
 return {text,overBy:Math.max(0,text.length-coachCheckInEvidenceLimit)}
}
export function appendCoachPracticeEvidence(evidence:string,practice:CoachPracticeStats):string|null{
 const preview=coachPracticeEvidencePreview(evidence,practice)
 return preview.overBy?null:preview.text
}

export function findCoachPracticeStats(assignment:CoachAssignment,history:TrainingSession[],owner:string):CoachPracticeStats|undefined {
 if(assignment.status!=='assigned'||getPlayerAssignmentCheckIn(assignment.assignment)||getCoachAssignmentPack(assignment.assignment))return
 const card=LEVEL_UP_CARDS.find(card=>card.id===assignmentDrillId(assignment))
 if(!card)return
 const updated=Date.parse(assignment.updatedAt)
 // The account history is ordered newest first and the exact drill must match the current assignment.
 const row=history.find(session=>session.playerUserId===owner&&!session.sharedWithCoach&&session.cardId===card.id&&Date.parse(session.completedAt)>=updated)
 if(row){
  const result=readDrillEvidence(card,row)
  const context=recordedPracticeContext(row.context)
  return {drillTitle:card.title,rating:row.rating,elapsedSeconds:row.elapsedSeconds,completedAt:row.completedAt,
   ...(context?{context}:{}),
   ...(result?{roundResult:`${result.label} · ${result.clean}/${result.attempts} ${card.playbook!.countLabel.toLowerCase()} · ${result.recorded} of ${result.rounds} rounds logged.`}:{})}
 }
}
const transport:CoachCheckInSend=(method,o)=>method==='GET'?CapacitorHttp.get(o):CapacitorHttp.patch(o)
function freeze<T>(v:T):T{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
const canonical=(v:unknown):string=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,JSON.parse(canonical(x))])):v===undefined?null:v)
export function coachCheckInDraft(assignment:CoachAssignment,link:TrainingCoachLink,recap:string,evidence:string):CoachCheckIn{if(assignment.studentLinkId!==link.id||assignment.status!=='assigned'||getPlayerAssignmentCheckIn(assignment.assignment)||!recap.trim()||recap.length>coachCheckInRecapLimit||evidence.length>coachCheckInEvidenceLimit||!Number.isFinite(Date.parse(assignment.updatedAt)))throw Error('Refresh this assignment and add your recap.');return freeze(JSON.parse(JSON.stringify({assignment,link,recap:recap.trim(),evidence:evidence.trim()})) as CoachCheckIn)}
export function coachCheckInMatches(draft:CoachCheckIn,a:CoachAssignment){const check=getPlayerAssignmentCheckIn(a.assignment),expected=buildPlayerAssignmentCompletion(draft.assignment.assignment,draft),strip=(x:Record<string,unknown>)=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=='playerCheckIn'));return a.id===draft.assignment.id&&a.studentLinkId===draft.link.id&&a.status==='completed'&&a.title===draft.assignment.title&&a.focus===draft.assignment.focus&&a.dueDate===draft.assignment.dueDate&&Boolean(check?.completedAt&&Number.isFinite(Date.parse(check.completedAt)))&&check?.recap===draft.recap&&check.evidence===draft.evidence&&canonical(strip(a.assignment))===canonical(strip(expected))}
export class CoachCheckInError extends Error{constructor(public conflict=false){super('Coach check-in not confirmed.')}}
async function own(client:SupabaseClient,owner:string,current:()=>boolean){const {data,error}=await client.auth.getSession();if(error||!owner||data.session?.user.id!==owner||!current())throw Error('Sign in again.');return data.session}
export async function submitCoachCheckIn(client:SupabaseClient,owner:string,current:()=>boolean,draft:CoachCheckIn,lookup=false,send:CoachCheckInSend=transport){const session=await own(client,owner,current),response=await send(lookup?'GET':'PATCH',{url:'https://www.tenaceiq.com/api/player/coach-assignments',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:20000,...(!lookup?{data:{assignmentId:draft.assignment.id,recap:draft.recap,evidence:draft.evidence,expectedUpdatedAt:draft.assignment.updatedAt}}:{})});await own(client,owner,current);if(response.status!==200)throw new CoachCheckInError(response.status===409);const data=response.data as {ok?:boolean;assignment?:unknown},work=parseTrainingCoachWork(lookup?data:{ok:data.ok,coachLinks:[{...draft.link,playerUserId:owner}],assignments:[data.assignment]},owner),a=work.assignments.find(x=>coachCheckInMatches(draft,x));if(!lookup&&!a)throw new CoachCheckInError();return a||null}
