import {buildCoachLessonRecipe} from '../../lib/coach-lesson-recipe'
import {CapacitorHttp, type HttpOptions, type HttpResponse} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner} from './captain-scenarios-data'
import {readNativeCoach, type NativeCoachSnapshot, type CoachWrite} from '../../lib/native-coach-contract'
import {getCoachAssignmentReview} from '../../lib/coach-storage'
import {assignmentBoardReference} from '../../lib/shared-tactics'
import {sameTacticalBoardReference} from '../../lib/tactical/board-reference'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {coachRosterParams, type CoachRosterFilter} from '../../lib/coach-roster-filter'
import {editableCoachPracticeBlock} from '../../lib/coach-practice-block'
import {readPracticeBlock} from '../../lib/tiq-growth'

export type CoachSend = (method: 'GET' | 'POST' | 'PATCH', options: HttpOptions) => Promise<HttpResponse>
const transport: CoachSend = (method, options) => method === 'GET' ? CapacitorHttp.get(options) : method === 'POST' ? CapacitorHttp.post(options) : CapacitorHttp.patch(options)
export class CoachWorkspaceError extends Error {
  constructor(public status: number) {super(status === 402 ? 'Free includes one active student. Refresh your roster or view Pro in Account.' : status === 403 ? 'Coach access is required for this account.' : status === 401 ? 'Sign in again to open Coach.' : status === 409 ? 'This record changed. Check saved work before trying again.' : status === 404 ? 'That student is no longer available.' : 'Coach records could not be confirmed. Check your connection and try again.')}
}
async function request(client: SupabaseClient, owner: string, current: () => boolean, method: 'GET' | 'POST' | 'PATCH', selected: string, data: CoachWrite | undefined, send: CoachSend, filter?: CoachRosterFilter, quick=false) {
  const session = await scenarioOwner(client, owner, current)
  const params = filter ? coachRosterParams(filter) : new URLSearchParams()
  if (selected) params.set('student', selected)
  const response = await send(method, {url: 'https://www.tenaceiq.com/api/mobile/coach' + (method === 'GET' && params.size ? '?' + params : ''), headers: {'X-TenAceIQ-Studio':'1', ...(method==='GET'?{'X-TenAceIQ-Roster':quick?'quick':'summary'}:{}), Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, webFetchExtra: {cache: 'no-store'}, disableRedirects: true, responseType: 'json', connectTimeout: 12000, readTimeout: 30000, ...(data ? {data} : {})})
  await scenarioOwner(client, owner, current)
  if (response.status !== 200) throw new CoachWorkspaceError(response.status)
  return readNativeCoach(response.data, owner, selected, quick)
}
export function loadCoachWorkspace(client: SupabaseClient, owner: string, current: () => boolean, selected = '', send: CoachSend = transport, filter?: CoachRosterFilter, quick=false) {return request(client, owner, current, 'GET', selected, undefined, send, filter, quick)}
export function coachWriteMatches(snapshot: NativeCoachSnapshot, draft: CoachWrite): boolean {
  const detail = snapshot.detail
  if (!detail) return false
  if ('kind' in draft && (draft.kind === 'student'||draft.kind==='edit-student')) return detail.student.id === draft.id && detail.student.name === draft.name && detail.student.level === draft.level && detail.student.notes === draft.notes&&(draft.kind==='student'||detail.student.status===draft.status&&detail.student.updatedAt!==draft.expectedUpdatedAt&&(draft.identity===undefined||detail.student.identity===draft.identity)&&(draft.email===undefined||detail.student.email===draft.email)&&(draft.phone===undefined||detail.student.phone===draft.phone)&&(draft.contactPreference===undefined||detail.student.contactPreference===draft.contactPreference))
  const assignment = detail.assignments.find(a => a.id === draft.id)
  if (!assignment || detail.student.id !== draft.student || assignment.studentLinkId !== draft.student) return false
  if('kind' in draft&&(draft.kind==='assignment'||draft.kind==='edit-assignment')&&draft.tiqGrowth){
    const block=draft.tiqGrowth
    try{readPracticeBlock(assignment.assignment.tiqGrowth)}catch{return false}
    if(Object.entries(block).some(([key,value])=>(assignment.assignment.tiqGrowth as Record<string,unknown>)[key]!==value)||assignment.assignment.cardId!==tiqSkills.find(skill=>skill.id===block.skill)?.drill.id)return false
  }
  if ('kind' in draft && draft.kind === 'assignment') {
    if (draft.tactics && !sameTacticalBoardReference(draft.tactics, assignmentBoardReference(assignment.assignment))) return false
    if (draft.assessmentDrill && assignment.assignment.cardId !== tiqSkills.find(skill => skill.id === draft.assessmentDrill)?.drill.id) return false
  }
  if('kind' in draft&&draft.kind==='assignment'&&draft.recipe){const expected=buildCoachLessonRecipe(draft.recipe).assignment;for(const [key,value] of Object.entries(expected)){const actual=assignment.assignment[key];if(key==='levelUpPack'){const intended=value as {id:string;items:{cardId:string}[]};const found=actual as typeof intended|undefined;if(found?.id!==intended.id||JSON.stringify(found.items.map(i=>i.cardId))!==JSON.stringify(intended.items.map(i=>i.cardId)))return false}else if(JSON.stringify(actual)!==JSON.stringify(value))return false}}
  if ('kind' in draft) return assignment.title === draft.title && assignment.focus === draft.focus && assignment.dueDate === draft.dueDate && (assignment.status === draft.status || draft.status === 'assigned' && assignment.status === 'completed') && assignment.assignment.detail === draft.instructions && assignment.assignment.expectedEvidence === draft.evidence&&(draft.kind==='assignment'||assignment.updatedAt!==draft.expectedUpdatedAt)
  const review = getCoachAssignmentReview(assignment.assignment)
  return assignment.updatedAt !== draft.expectedUpdatedAt && review?.note === draft.note && review.nextFocus === draft.nextFocus && (draft.medal === undefined || (review.medal ?? null) === draft.medal)
}
export function coachWriteRetryable(snapshot:NativeCoachSnapshot,draft:CoachWrite){
 const s=snapshot.detail?.student
 if(!s)return false
 if('kind' in draft&&(draft.kind==='student'||draft.kind==='edit-student'))return draft.kind==='student'?false:s.id===draft.id&&s.updatedAt===draft.expectedUpdatedAt
 const a=snapshot.detail?.assignments.find(a=>a.id===draft.id)
 if('kind' in draft&&draft.kind==='assignment')return !a
 if('kind' in draft&&draft.kind==='edit-assignment'&&draft.tiqGrowth&&a&&!editableCoachPracticeBlock(a,s))return false
 return a?.updatedAt===draft.expectedUpdatedAt
}
export async function saveCoachWorkspace(client: SupabaseClient, owner: string, current: () => boolean, draft: CoachWrite, lookup = false, send: CoachSend = transport) {
  const selected = 'kind' in draft && (draft.kind === 'student'||draft.kind==='edit-student') ? draft.id : draft.student
  const creating='kind' in draft&&(draft.kind==='student'||draft.kind==='assignment')
  const snapshot = await request(client, owner, current, lookup ? 'GET' : creating ? 'POST' : 'PATCH', selected, lookup ? undefined : draft, send)
  if (!lookup && !coachWriteMatches(snapshot, draft)) throw new CoachWorkspaceError(503)
  return {snapshot, confirmed: coachWriteMatches(snapshot, draft),retryable:coachWriteRetryable(snapshot,draft)}
}

export async function assignCoachPractice(client: SupabaseClient, owner: string, current: () => boolean,
  draft: Extract<CoachWrite, {kind: 'assignment'}>, send?: CoachSend) {
  try { return (await saveCoachWorkspace(client, owner, current, draft, false, send)).snapshot }
  catch (error) {
    const saved = current() ? await saveCoachWorkspace(client, owner, current, draft, true, send).catch(() => null) : null
    if (saved?.confirmed) return saved.snapshot
    throw error
  }
}
