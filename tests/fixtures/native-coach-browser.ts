import {buildCoachLessonRecipe} from '../../lib/coach-lesson-recipe'
import {coachSnapshot} from './native-coach'
import {buildCoachAssignmentReview, buildPlayerAssignmentCompletion, type CoachAssignment} from '../../lib/coach-storage'
import {readCoachCreate, readCoachReview,readCoachEdit} from '../../lib/native-coach-contract'
import {readCoachConnectionIntent,type CoachConnection} from '../../lib/native-coach-connection-contract'
import {readCoachInviteIntent, type CoachInvitation} from '../../lib/native-coach-invite-contract'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {omitAssignmentBoard} from '../../lib/shared-tactics'
import {tacticsPreviewCopy} from './native-tactics-browser'
const seed = coachSnapshot('student-one')
const students = seed.students
if (new URL(location.href).searchParams.has('coach-roster')) {
 students.push(...Array.from({length:120},(_,i)=>({...seed.students[0],id:'roster-player-'+i,name:i===119?'Zara Patel':'Roster Player '+i,status:i%2?'paused' as const:'active' as const,linked:i%2===0})))
}
const assignments = new Map<string, CoachAssignment[]>([['student-one', seed.detail!.assignments]])
const practiceParams = new URL(location.href).searchParams
const previewStudio = practiceParams.get('studio')
if (previewStudio === 'empty') students.splice(0)
if (previewStudio === 'linked') {
 students.splice(1)
 students[0] = {...students[0], linked:true, status:'active'}
 assignments.clear()
}
if (practiceParams.has('coach-challenge')) seed.detail!.assignments[0].title='Challenge · Return depth'
if (practiceParams.has('coach-review-detail')) {
 const row = seed.detail!.assignments[0]
 row.assignment = {...row.assignment, detail: ('Split step before contact, then recover behind the baseline. ').repeat(36).slice(0, 2000),
  futurePrivateField: 'NOT_SHARED_WITH_COACH_REVIEW',
  playerCheckIn: {recap: ('Kept the return deep and recovered before the next ball. ').repeat(14).slice(0, 699) + '!',
   evidence: ('Self-rated proof 4/5. Eight of ten returns passed the service line. ').repeat(5).slice(0, 299) + '!', completedAt: '2026-10-30T12:00:00Z'}}
}
const practiceTracker = practiceParams.has('coach-practice')
const practiceFixture = {reads: 0}
if (practiceTracker) {
 Object.assign(window, {coachPracticeFixture: practiceFixture})
 const example = seed.detail!.assignments[0]
 const rows = assignments.get('student-one')!
 rows.push(
  {...example, id: 'practice-older', title: 'First-ball recovery', assignment: {...example.assignment, playerCheckIn: {recap: 'Recovered before the next ball.', evidence: '8/10', completedAt: '2026-10-29T12:00:00Z'}}},
  {...example, id: 'practice-reviewed', title: 'Reviewed serve targets', focus: 'Serve placement', assignment: {...example.assignment, coachReview: {note: 'Good net clearance.', nextFocus: 'First ball', reviewedAt: '2026-11-01T12:00:00Z'}}},
  {...example, id: 'practice-assigned', title: 'Serve plus one', focus: 'Wide serve pattern', status: 'assigned', dueDate: '2026-11-17', assignment: {detail: 'Five wide serves followed by a deep forehand.'}},
  {...example, id: 'practice-later', title: 'Volley control', focus: 'Net play', status: 'assigned', dueDate: '2026-11-30', assignment: {detail: 'Place ten volleys past the service line.'}},
  {...example, id: 'practice-draft', title: 'Draft return targets', status: 'draft', assignment: {detail: 'Five deep returns.'}},
  {...example, id: 'practice-archived', title: 'Archived serve practice', status: 'archived'},
  {...example, id: 'practice-recorded', title: 'Recorded footwork session', status: 'completed', assignment: {detail: 'Ten recovery steps.'}},
 )
 if (practiceParams.has('coach-practice-more')) rows.push(...Array.from({length: 92}, (_, i) => ({...example, id: 'practice-history-' + i, title: 'Earlier practice ' + i, status: 'archived' as const})))
 const other = {...seed.students[0], id: 'student-two', name: 'Morgan Lee'}
 students.push(other)
 assignments.set(other.id, [{...example, id: 'morgan-practice', studentLinkId: other.id, title: 'Approach and volley', status: 'assigned', assignment: {detail: 'Approach behind the return.'}}])
}
if (new URL(location.href).searchParams.has('coach-review-queue')) {
 const next = seed.detail!.assignments[0]
 assignments.get('student-one')!.push(
  {...next, id: 'assignment-older', title: 'First-ball recovery', updatedAt: '2026-11-01T12:00:00Z', assignment: {...next.assignment,
   playerCheckIn: {recap: 'Recovered before the next ball.', evidence: '8/10', completedAt: '2026-10-29T12:00:00Z'}}},
  {...next, id: 'assignment-reviewed', title: 'Reviewed serve practice', assignment: {...next.assignment,
   coachReview: {note: 'Reviewed earlier.', nextFocus: 'Height', reviewedAt: '2026-10-31T00:00:00Z'}}},
  {...next, id: 'assignment-archived', title: 'Archived practice', status: 'archived'},
 )
}
let lose = false, race = false, denied = false, writes = 0
const invitations = new Map<string, CoachInvitation[]>()
let connection:CoachConnection={owner:seed.owner,name:'Alex Rivera',level:'4.0',message:'Bring your return practice check-in.',expiresAt:'2030-01-01T00:00:00Z',state:'ready',revision:'a'.repeat(64)}
export function coachPreviewConnectionRequest(body?:BodyInit|null):Response{
 const intent=readCoachConnectionIntent(JSON.parse(String(body)))
 if(intent.token==='wrong-email')return Response.json({}, {status:403})
 if(intent.token==='private-unavailable'||intent.token==='private-changed'&&intent.action==='accept'){
  return Response.json({message:'Synthetic private detail'}, {status:412})
 }
 if(intent.action==='accept'){
  writes++;const counter=document.querySelector('[data-coach-writes]');if(counter)counter.textContent='Coach writes: '+writes
  if(intent.revision!==connection.revision)return Response.json({}, {status:409})
  connection={...connection,state:'connected',revision:'b'.repeat(64)}
  if(lose){lose=false;throw Error('Synthetic connection confirmation lost')}
 }
 return Response.json({ok:true,...connection})
}
export function coachPreviewInvitesRequest(method: string, url: URL, body?: BodyInit | null): Response {
 if (denied) return Response.json({ok: false}, {status: 403})
 let selected = url.searchParams.get('student') || ''
 if (method !== 'GET') {
  const draft = readCoachInviteIntent(JSON.parse(String(body))); selected = draft.student
  writes++; const counter = document.querySelector('[data-coach-writes]'); if (counter) counter.textContent = 'Coach writes: ' + writes
  const rows = invitations.get(selected) || []
  if (draft.action === 'create') {if (!rows.some(i => i.id === draft.id)) rows.unshift({id: draft.id, student: selected, email: draft.email, message: draft.message, status: 'pending', expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(), updatedAt: new Date().toISOString(), href: 'https://www.tenaceiq.com/coach/invite/77777777-7777-4777-8777-777777777777'})}
  else {const i = rows.find(i => i.id === draft.id); if (!i || i.updatedAt !== draft.expectedUpdatedAt || i.status !== 'pending') return Response.json({}, {status: 409}); i.status = 'revoked'; i.updatedAt = new Date(Date.parse(i.updatedAt) + 1).toISOString(); i.href = ''}
  invitations.set(selected, rows)
  if (lose) {lose = false; throw Error('Synthetic invitation confirmation lost')}
 }
 const s = students.find(s => s.id === selected)
 if (!s) return Response.json({}, {status: 404})
 return Response.json({ok: true, owner: seed.owner, student: {id: s.id, name: s.name, linked: s.linked, paused: s.status === 'paused', updatedAt: s.updatedAt}, invites: invitations.get(selected) || [], more: false})
}
export function coachPreviewControls(host: HTMLElement) {
 host.insertAdjacentHTML('beforeend', '<button type="button" data-coach-lose>Lose next Coach confirmation</button><button type="button" data-coach-race>Change Coach check-in before save</button><button type="button" data-coach-deny>Disable Coach access</button><p data-coach-writes>Coach writes: 0</p>')
 host.querySelector('[data-coach-lose]')?.addEventListener('click', () => {lose = true})
 host.querySelector('[data-coach-race]')?.addEventListener('click', () => {race = true})
 host.querySelector('[data-coach-deny]')?.addEventListener('click', () => {denied = true})
}
export function coachPreviewRequest(method: string, url: URL, body?: BodyInit | null, mode?:string|null): Response {
 if (practiceTracker && method === 'GET') practiceFixture.reads++
 if (denied) return Response.json({ok: false}, {status: 403})
 let selected = url.searchParams.get('student') || ''
 if (mode==='quick' && previewStudio && !selected && students.length===1 && students[0].linked && students[0].status!=='paused') selected=students[0].id
 if (method !== 'GET') {
  writes++; const counter = document.querySelector('[data-coach-writes]'); if (counter) counter.textContent = 'Coach writes: ' + writes
  if (method === 'POST') {
   const draft = readCoachCreate(JSON.parse(String(body)))
   if (draft.kind === 'student') {
    selected = draft.id
    if (!students.some(s => s.id === draft.id)) students.unshift({id: draft.id, name: draft.name, level: draft.level, notes: draft.notes, identity: 'relentless-competitor-4-0', linked: false, status: 'needs_assignment', updatedAt: new Date().toISOString()})
    assignments.set(draft.id, [])
   } else {
    selected = draft.student
    const rows = assignments.get(selected) || []
    const tacticsBoard=draft.tactics?tacticsPreviewCopy(draft.tactics):null
    if(draft.tactics&&!tacticsBoard)return Response.json({}, {status:409})
    const drill=tiqSkills.find(skill=>skill.id===draft.assessmentDrill)?.drill
    if (!rows.some(a => a.id === draft.id)) rows.unshift({id: draft.id, studentLinkId: selected, title: draft.title, focus: draft.focus, dueDate: draft.dueDate, status: draft.status, assignment: {...(draft.recipe?buildCoachLessonRecipe(draft.recipe).assignment:{}),detail: draft.instructions, expectedEvidence: draft.evidence,
      ...(tacticsBoard?{tactics:draft.tactics,tacticsBoard}:{}),...(drill?{cardId:drill.id}:{}),...(draft.tiqGrowth?{tiqGrowth:draft.tiqGrowth}:{})}, updatedAt: new Date().toISOString()})
    assignments.set(selected, rows)
   }
  } else {
   const value=JSON.parse(String(body))
   const draft='kind' in value?readCoachEdit(value):readCoachReview(value)
   if('kind' in draft&&draft.kind==='edit-student'){
    selected=draft.id;const s=students.find(s=>s.id===draft.id)
    if(!s)return Response.json({}, {status:404})
    if(race){s.updatedAt=new Date(Date.parse(s.updatedAt)+1).toISOString();race=false}
    if(s.updatedAt!==draft.expectedUpdatedAt)return Response.json({}, {status:409})
    Object.assign(s,{name:draft.name,level:draft.level,notes:draft.notes,status:draft.status,...(draft.identity===undefined?{}:{identity:draft.identity}),...(draft.email===undefined?{}:{email:draft.email}),...(draft.phone===undefined?{}:{phone:draft.phone}),...(draft.contactPreference===undefined?{}:{contactPreference:draft.contactPreference}),updatedAt:new Date(Math.max(Date.now(),Date.parse(s.updatedAt)+1)).toISOString()})
   }else{
   selected = draft.student
   const a = assignments.get(selected)?.find(a => a.id === draft.id)
   if (!a) return Response.json({ok: false}, {status: 404})
   if (race) {a.updatedAt = new Date().toISOString(); a.assignment.playerCheckIn = {recap: 'Newer player proof', evidence: '5/5', completedAt: a.updatedAt}; race = false}
   if (a.updatedAt !== draft.expectedUpdatedAt) return Response.json({ok: false}, {status: 409})
   if('kind' in draft){Object.assign(a,{title:draft.title,focus:draft.focus,dueDate:draft.dueDate,status:draft.status});a.assignment={...a.assignment,detail:draft.instructions,expectedEvidence:draft.evidence}}
   else a.assignment = buildCoachAssignmentReview(a.assignment, draft)
   a.updatedAt = new Date(Math.max(Date.now(),Date.parse(a.updatedAt)+1)).toISOString()
   }
  }
  if (lose) {lose = false; throw Error('Synthetic Coach confirmation lost')}
 }
 const s = students.find(s => s.id === selected)
 if (selected && !s) return Response.json({ok: false}, {status: 404})
 const q=(url.searchParams.get('q')||'').toLocaleLowerCase(),status=url.searchParams.get('status'),connection=url.searchParams.get('connection')
 const roster=students.filter(s=>(!q||s.name.toLocaleLowerCase().includes(q))&&(!status||s.status===status)&&(!connection||(connection==='connected'?s.linked:!s.linked)))
 return Response.json({ok: true, owner: seed.owner, checkedAt: new Date().toISOString(), ...(previewStudio?{studio:previewStudio==='pro'?{plan:'pro'}:{plan:'free',occupied:students.some(row=>row.status!=='paused'),more:false}}:{}), students:roster.slice(0,100), moreStudents: roster.length>100, detail: selected && s ? {student: s, assignments: (assignments.get(selected) || []).map(omitAssignmentBoard), moreAssignments: practiceTracker && selected === 'student-one' && practiceParams.has('coach-practice-more')} : null})
}

export function coachPreviewPlayerPractice(owner:string, url:URL, method:string, body?:BodyInit|null) {
 if(url.pathname!=='/api/player/coach-assignments')return null
 const player='22222222-2222-4222-8222-222222222222'
 const student=seed.detail!.student
 const rows=assignments.get(student.id) || []
 const practice=rows.filter(row=>row.status!=='draft'&&(row.assignment.tacticsBoard||row.assignment.cardId==='serve-target-call'))
 if(!practice.length)return null
 const id=url.searchParams.get('board')
 if(owner!==player)return id?Response.json({}, {status:404}):null
 if(id){
  const board=practice.find(row=>row.id===id)?.assignment.tacticsBoard
  return board?Response.json({ok:true,assignmentId:id,tactics:board}):Response.json({}, {status:404})
 }
 if(method==='PATCH'){
  const draft=JSON.parse(String(body))
  const row=practice.find(item=>item.id===draft.assignmentId)
  if(!row||row.updatedAt!==draft.expectedUpdatedAt||row.status!=='assigned')return Response.json({}, {status:409})
  row.assignment=buildPlayerAssignmentCompletion(row.assignment,draft)
  row.status='completed';row.updatedAt=new Date().toISOString()
  return Response.json({ok:true,assignment:omitAssignmentBoard(row)})
 }
 return Response.json({ok:true,coachLinks:[{id:student.id,playerUserId:player,identitySlug:student.identity,status:'active'}],
  assignments:practice.map(omitAssignmentBoard)})
}
