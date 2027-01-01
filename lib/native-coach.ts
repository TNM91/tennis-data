import type {FreeCoachSlot} from './coach-api-auth'
import {buildCoachLessonRecipe} from './coach-lesson-recipe'
import type {SupabaseClient} from '@supabase/supabase-js'
import {buildCoachStudentLinkPayload, buildCoachAssignmentPayload, buildCoachAssignmentReview, getPlayerAssignmentCheckIn, mapCoachAssignmentRow, type CoachStudentLinkRow, type CoachAssignmentRow} from './coach-storage'
import {readNativeCoach, type NativeCoachStudent, type CoachCreate, type CoachReview, type CoachEdit} from './native-coach-contract'
import {loadSharedTacticsBoard, omitAssignmentBoard} from './shared-tactics'
import {tiqSkills} from './tiq-assessment-skills'
import {coachRosterPattern, emptyCoachRosterFilter, type CoachRosterFilter} from './coach-roster-filter'
import {coachPracticeBlock,editableCoachPracticeBlock} from './coach-practice-block'
import {practiceBlockTiming,readPracticeBlock} from './tiq-growth'

const rosterFields = 'id,coach_user_id,player_user_id,player_name,identity_slug,level_label,status,updated_at'
const studentFields = 'id,coach_user_id,player_user_id,player_name,identity_slug,level_label,player_email,player_phone,contact_preference,status,notes,updated_at'
const assignmentFields = 'id,coach_user_id,student_link_id,title,focus,due_date,status,assignment_json,updated_at'
export class NativeCoachFault extends Error {
  constructor(public status: number, message: string) {super(message)}
}
type RosterStudent = Omit<CoachStudentLinkRow, 'player_id' | 'setup_status'>
type PrivateFields = 'player_email'|'player_phone'|'contact_preference'|'notes'
type StudentSummary = Omit<RosterStudent, PrivateFields> & Partial<Pick<RosterStudent, PrivateFields>>
function student(row: StudentSummary, owner: string,details=false): NativeCoachStudent {
  if (row.coach_user_id !== owner) throw Error('Coach ownership mismatch')
  return {id: row.id, name: row.player_name, level: row.level_label, identity: row.identity_slug, status: row.status as NativeCoachStudent['status'], linked: Boolean(row.player_user_id),...(details?{email:row.player_email||'',phone:row.player_phone||'',contactPreference:row.contact_preference||'in_app'}:{}), notes: row.notes??'', updatedAt: row.updated_at}
}
async function ownStudent(client: SupabaseClient, owner: string, id: string) {
  const {data, error} = await client.rpc('coach_owned_roster', {}, {get:true}).select(studentFields).eq('coach_user_id', owner).eq('id', id).abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if (error) throw Error('Student read failed')
  if (!data) throw new NativeCoachFault(404, 'That student is no longer in your Coach workspace.')
  return student(data, owner,true)
}
export async function loadNativeCoach(client: SupabaseClient, owner: string, selected = '', filter: CoachRosterFilter = emptyCoachRosterFilter(), freeSlot?:FreeCoachSlot, rosterMode: 'summary'|'quick'|'legacy'='legacy') {
  if (freeSlot && selected && selected!==freeSlot.id) throw new NativeCoachFault(402,'Open your free student or review Pro.')
  if (freeSlot && !freeSlot.id) return {owner,checkedAt:new Date().toISOString(),students:[],moreStudents:false,detail:null}
  const compact = rosterMode !== 'legacy'
  const shortcut = rosterMode === 'quick' && !selected && !filter.q && filter.status === 'all' && filter.connection === 'all'
  // Full fields only for an explicitly selected or server-scoped student.
  const focus = compact && (selected || (shortcut && freeSlot?.id && !freeSlot.paused ? freeSlot.id : ''))
  if (focus) filter = emptyCoachRosterFilter()
  let roster = client.rpc('coach_owned_roster', {}, {get:true}).eq('coach_user_id', owner)
  if (focus && !freeSlot) roster=roster.eq('id',focus)
  if (freeSlot?.id) roster=roster.eq('id',freeSlot.id)
  if (filter.q) roster = roster.ilike('player_name', coachRosterPattern(filter.q))
  if (filter.status !== 'all') roster = roster.eq('status', filter.status)
  if (filter.connection === 'connected') roster = roster.not('player_user_id', 'is', null)
  if (filter.connection === 'roster') roster = roster.is('player_user_id', null)
  const sorted = roster.order('updated_at', {ascending: false}).order('id', {ascending: true}).limit(101).abortSignal(AbortSignal.timeout(12000))
  const {data:rows, error} = await (focus || !compact ? sorted.select(studentFields) : sorted.select(rosterFields))
  if (error || !Array.isArray(rows)) throw Error('Coach students unavailable')
  const data: StudentSummary[] = rows
  if(freeSlot && data.some(r=>r.id!==freeSlot.id)) throw Error('Unexpected roster response')
  const students = data.slice(0, 100).map(row => student(compact ? {...row,notes:''} : row, owner))
  if (shortcut && data.length === 1 && students[0].status !== 'paused' && students[0].linked) selected = students[0].id
  let detail = null
  if (selected) {
    // Reuse the ownership-filtered roster row, except when a filter or page boundary excludes it.
    const known = compact && !focus ? undefined : data.find(row => row.id === selected)
    const s = known ? student(known, owner, true) : await ownStudent(client, owner, selected)
    if (shortcut && (!s.linked || s.status === 'paused')) throw new NativeCoachFault(409,'Refresh your roster.')
    const result = await client.from('coach_assignments').select(assignmentFields).eq('coach_user_id', owner).eq('student_link_id', selected).order('updated_at', {ascending: false}).limit(101).abortSignal(AbortSignal.timeout(12000))
    if (result.error) throw Error('Coach assignments unavailable')
    const rows = (result.data ?? []) as (CoachAssignmentRow & {coach_user_id: string})[]
    if (rows.some(row => row.coach_user_id !== owner)) throw Error('Assignment ownership mismatch')
    detail = {student: s, assignments: rows.slice(0, 100).map(row => omitAssignmentBoard(mapCoachAssignmentRow(row))), moreAssignments: rows.length > 100}
  }
  return readNativeCoach({ok: true, owner, checkedAt: new Date().toISOString(), students, moreStudents: data.length > 100, detail}, owner, selected)
}
type SaveResponse = 'legacy'|'summary'
export async function createNativeCoach(client: SupabaseClient, owner: string, draft: CoachCreate, freeSlot?:FreeCoachSlot, responseMode:SaveResponse='legacy') {
  if (draft.kind === 'student') {
    const payload = buildCoachStudentLinkPayload({id: draft.id, playerName: draft.name, levelLabel: draft.level, notes: draft.notes, status: 'needs_assignment', setupStatus: 'manual', contactPreference: 'in_app'}, owner)!
    const {error} = await client.from('coach_player_links').insert(payload)
    if (error?.code === 'PT402') throw new NativeCoachFault(402,'Your free student is already set. Refresh to continue.')
    if (error) throw error.code === '23505' ? new NativeCoachFault(409, 'This record may already be saved. Check the saved record before retrying.') : Error('Student save failed')
    return loadNativeCoach(client, owner, draft.id, undefined, freeSlot && {...freeSlot,id:draft.id}, responseMode)
  }
  const s = await ownStudent(client, owner, draft.student)
  if (s.updatedAt !== draft.expectedUpdatedAt || s.status === 'paused') throw new NativeCoachFault(409, 'The student record changed or is paused. Refresh before assigning work.')
  if ((draft.tactics || draft.assessmentDrill) && !s.linked) throw new NativeCoachFault(409, 'Connect this player before assigning practice.')
  const drill = tiqSkills.find(skill => skill.id === draft.assessmentDrill)
  const tactics = draft.tactics ? await loadSharedTacticsBoard(client, owner, draft.tactics) : null
  if (draft.tactics && !tactics) throw new NativeCoachFault(409, 'The saved board changed. Open its latest version before assigning it.')
  const assignment = {
    ...(draft.recipe ? buildCoachLessonRecipe(draft.recipe).assignment : {}),
    ...(drill ? {cardId: drill.drill.id} : {}),
    ...(draft.tiqGrowth ? {tiqGrowth: draft.tiqGrowth} : {}),
    ...(tactics ? {tactics: tactics.reference, tacticsBoard: tactics} : {}),
    detail: draft.instructions,
    expectedEvidence: draft.evidence,
  }
  const payload = buildCoachAssignmentPayload({id: draft.id, studentLinkId: draft.student, title: draft.title, focus: draft.focus, dueDate: draft.dueDate, status: draft.status, assignment}, owner)!
  const {error} = await client.from('coach_assignments').insert(payload)
  if (error?.code === 'PT402') throw new NativeCoachFault(402,'Your active student changed. Refresh your roster.')
  if (error) throw error.code === '23505' ? new NativeCoachFault(409, 'This assignment may already be saved. Check saved work before retrying.') : Error('Assignment save failed')
  return loadNativeCoach(client, owner, draft.student, undefined, freeSlot, responseMode)
}
export async function reviewNativeCoach(client: SupabaseClient, owner: string, draft: CoachReview, freeSlot?:FreeCoachSlot, responseMode:SaveResponse='legacy') {
  const player = await ownStudent(client, owner, draft.student)
  if (draft.medal && (!player.linked || player.status === 'paused')) throw new NativeCoachFault(409, 'An active player connection is required to award a medal.')
  const result = await client.from('coach_assignments').select(assignmentFields).eq('coach_user_id', owner).eq('student_link_id', draft.student).eq('id', draft.id).abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if (result.error) throw Error('Assignment read failed')
  if (!result.data) throw new NativeCoachFault(404, 'That assignment is no longer available.')
  const row = result.data as CoachAssignmentRow & {coach_user_id: string}
  if (row.coach_user_id !== owner) throw Error('Assignment ownership mismatch')
  const a = mapCoachAssignmentRow(row)
  if (a.updatedAt !== draft.expectedUpdatedAt || a.status !== 'completed' || !getPlayerAssignmentCheckIn(a.assignment)) throw new NativeCoachFault(409, 'This check-in changed. Refresh and review the latest player update.')
  const update = {assignment_json: buildCoachAssignmentReview(a.assignment, draft), updated_at: new Date(Math.max(Date.now(), Date.parse(a.updatedAt) + 1)).toISOString()}
  const saved = await client.from('coach_assignments').update(update).eq('coach_user_id', owner).eq('student_link_id', draft.student).eq('id', draft.id).eq('updated_at', draft.expectedUpdatedAt).select('id').maybeSingle()
  if (saved.error?.code === 'PT402') throw new NativeCoachFault(402,'Your active student changed. Refresh your roster.')
  if (saved.error) throw Error('Coach review save failed')
  if (!saved.data) throw new NativeCoachFault(409, 'A newer check-in arrived. Refresh before saving your feedback.')
  return loadNativeCoach(client, owner, draft.student, undefined, freeSlot, responseMode)
}
export async function editNativeCoach(client:SupabaseClient,owner:string,draft:CoachEdit,freeSlot?:FreeCoachSlot,responseMode:SaveResponse='legacy'){
 const selected=draft.kind==='edit-student'?draft.id:draft.student
 const s=await ownStudent(client,owner,selected)
 const advanced=(stamp:string)=>new Date(Math.max(Date.now(),Date.parse(stamp)+1)).toISOString()
 if(draft.kind==='edit-student'){
  if(s.updatedAt!==draft.expectedUpdatedAt)throw new NativeCoachFault(409,'This student changed. Refresh before editing the record.')
  const update={...(draft.identity===undefined?{}:{identity_slug:draft.identity}),...(draft.email===undefined?{}:{player_email:draft.email}),...(draft.phone===undefined?{}:{player_phone:draft.phone}),...(draft.contactPreference===undefined?{}:{contact_preference:draft.contactPreference}),player_name:draft.name,level_label:draft.level,notes:draft.notes,status:draft.status,updated_at:advanced(s.updatedAt)}
  const saved=await client.from('coach_player_links').update(update).eq('coach_user_id',owner).eq('id',draft.id).eq('updated_at',draft.expectedUpdatedAt).select('id').abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if(saved.error?.code==='PT402')throw new NativeCoachFault(402,'Your active student changed. Refresh your roster.')
  if(saved.error)throw Error('Student edit not confirmed')
  if(!saved.data)throw new NativeCoachFault(409,'A newer student update arrived. Refresh before saving.')
 }else{
  const result=await client.from('coach_assignments').select(assignmentFields).eq('coach_user_id',owner).eq('student_link_id',selected).eq('id',draft.id).abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if(result.error)throw Error('Assignment read failed')
  if(!result.data)throw new NativeCoachFault(404,'That assignment is no longer available.')
  const row=result.data as CoachAssignmentRow & {coach_user_id:string};if(row.coach_user_id!==owner)throw Error('Assignment ownership mismatch')
  const a=mapCoachAssignmentRow(row)
  if(a.updatedAt!==draft.expectedUpdatedAt||draft.status!==a.status&&draft.status!=='archived'&&(a.status!=='draft'||draft.status!=='assigned')||a.status==='draft'&&draft.status==='assigned'&&s.status==='paused')throw new NativeCoachFault(409,'This assignment changed. Refresh before saving practice details.')
  let growth=draft.tiqGrowth
  if(!growth&&Object.hasOwn(a.assignment,'tiqGrowth')&&(draft.dueDate!==a.dueDate||draft.instructions!==(typeof a.assignment.detail==='string'?a.assignment.detail.trim():''))){
   const existing=coachPracticeBlock(a)
   if(!existing||draft.status!=='assigned')throw new NativeCoachFault(409,'This practice block is closed or changed. Refresh before editing it.')
   try{growth=readPracticeBlock({...existing,target:draft.instructions,reviewDate:draft.dueDate})}catch{throw new NativeCoachFault(400,'Choose a short practice target and a valid review date.')}
  }
  if(growth){
   const existing=editableCoachPracticeBlock(a,s)
   if(!existing||existing.skill!==growth.skill)throw new NativeCoachFault(409,'This practice block is closed or changed. Refresh before editing it.')
   if(practiceBlockTiming(growth)!=='ready')throw new NativeCoachFault(409,'Choose a current review date before updating this practice block.')
  }
  const json={...a.assignment,...(growth?{tiqGrowth:growth}:{}),detail:draft.instructions,expectedEvidence:draft.evidence}
  if(JSON.stringify(json).length>32000)throw new NativeCoachFault(400,'Use shorter practice instructions or proof details.')
  const update={title:draft.title,focus:draft.focus,due_date:draft.dueDate,status:draft.status,assignment_json:json,updated_at:advanced(a.updatedAt)}
  const saved=await client.from('coach_assignments').update(update).eq('coach_user_id',owner).eq('student_link_id',selected).eq('id',draft.id).eq('updated_at',draft.expectedUpdatedAt).select('id').abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if(saved.error?.code==='PT402')throw new NativeCoachFault(402,'Your active student changed. Refresh your roster.')
  if(saved.error)throw Error('Assignment edit not confirmed')
  if(!saved.data)throw new NativeCoachFault(409,'A newer assignment or player check-in arrived. Refresh before saving.')
 }
 return loadNativeCoach(client,owner,selected,undefined,freeSlot,responseMode)
}
