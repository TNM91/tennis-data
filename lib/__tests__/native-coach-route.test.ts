vi.mock('../native-coach-activity-push',()=>({scheduleCoachActivityPush:vi.fn()}))
import {beforeEach, expect, it, vi} from 'vitest'
const state = vi.hoisted(() => ({allowed: 200, freeSlot:undefined as undefined|{id:string|null;paused:boolean;more:boolean}, client: {} as unknown}))
vi.mock('../coach-api-auth', () => ({getCoachApiAuth: async () => state.allowed === 200 ? {ok: true, supabase: state.client, freeSlot:state.freeSlot, userId: '11111111-1111-4111-8111-111111111111'} : {ok: false, response: Response.json({ok: false}, {status: state.allowed})}}))
import {GET, POST, PATCH} from '../../app/api/mobile/coach/route'
import {coachOwner, coachRevision, coachStudentDraft, coachAssignmentDraft, coachReviewDraft} from '../../tests/fixtures/native-coach'
import {createTacticalTemplate} from '../tactical/templates'
import {tiqSkills} from '../tiq-assessment-skills'
type Row = Record<string, unknown>
let tables: Record<string, Row[]>, calls: {table: string; operation: string; filters: [string, unknown][]; payload?: Row}[], race = false, failure = false
function client() {return {rpc(name:string){
 expect(name).toBe('coach_owned_roster')
 return this.from('coach_player_links')
},from: (table: string) => {
 const call = {table, operation: 'read', filters: [] as [string, unknown][], payload: undefined as Row | undefined}; calls.push(call); let limit = 999
 const run = (single = false) => {
  if (failure) return {data: null, error: {message: 'private database error'}}
  if (call.operation === 'insert') {if (tables[table].some(r => r.id === call.payload!.id)) return {data: null, error: {code: '23505'}}; tables[table].unshift({...call.payload}); return {data: null, error: null}}
  if (race && call.operation === 'update') tables[table][0].updated_at = '2026-10-30T14:00:00Z'
  const rows = tables[table].filter(r => call.filters.every(([key, value]) => r[key] === value)).slice(0, limit)
  if (call.operation === 'update') rows.forEach(r => Object.assign(r, call.payload))
  return {data: single ? rows[0] ?? null : rows, error: null}
 }
 const q = {select: () => q, eq: (k: string, v: unknown) => {call.filters.push([k, v]); return q}, order: () => q, limit: (n: number) => {limit = n; return q}, abortSignal: () => q, insert: (payload: Row) => {call.operation = 'insert'; call.payload = payload; return q}, update: (payload: Row) => {call.operation = 'update'; call.payload = payload; return q}, maybeSingle: async () => run(true), then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve)}
 return q
}}}
const url = 'https://synthetic.invalid/api/mobile/coach'
const request = (method: string, body: unknown) => new Request(url, {method, body: JSON.stringify(body)})
beforeEach(() => {
 state.freeSlot=undefined;state.allowed = 200; calls = []; race = failure = false
 tables = {coach_player_links: [{id: 'student-one', coach_user_id: coachOwner, player_user_id: 'linked-player', player_name: 'Alex Rivera', identity_slug: 'relentless-competitor-4-0', level_label: '4.0', status: 'active', notes: 'Private coach note', updated_at: coachRevision, player_email: 'private@example.test'}, {id: 'foreign', coach_user_id: 'other', player_name: 'Foreign player'}], coach_assignments: [{id: 'assignment-one', coach_user_id: coachOwner, student_link_id: 'student-one', title: 'Return practice', focus: 'Depth', due_date: null, status: 'completed', assignment_json: {futureField: 'keep', playerCheckIn: {recap: 'Four deep returns', evidence: '4/5', completedAt: '2026-10-30T12:00:00Z'}}, updated_at: coachRevision}]}
 state.client = client()
})
it('Free excludes a second student before reads, invitations, assignment or feedback alerts',async()=>{
 state.freeSlot={id:'student-one',paused:false,more:true}
 tables.coach_player_links.push({...tables.coach_player_links[0],id:'student-two',player_name:'Saved elsewhere'})
 const r=await GET(new Request(url))
 expect(await r.json()).toMatchObject({studio:{plan:'free',occupied:true,more:true},students:[{id:'student-one'}]})
 calls=[]
 expect((await GET(new Request(url+'?student=student-two'))).status).toBe(402)
 expect((await POST(request('POST',coachStudentDraft))).status).toBe(402)
 expect((await POST(request('POST',{...coachAssignmentDraft,student:'student-two'}))).status).toBe(402)
 expect((await PATCH(request('PATCH',{...coachReviewDraft,student:'student-two'}))).status).toBe(402)
 expect(calls).toEqual([])
})
it('returns only the newly reserved student after the first free save',async()=>{
 state.freeSlot={id:null,paused:false,more:false}
 const r=await POST(request('POST',coachStudentDraft))
 expect(await r.json()).toMatchObject({studio:{plan:'free',occupied:true},students:[{id:coachStudentDraft.id}]})
})
it.each([401, 403])('checks existing Coach access before data reads (%s)', async status => {state.allowed = status; for (const method of [GET, POST, PATCH]) {const r = await method(new Request(url)); expect(r.status).toBe(status); expect(r.headers.get('Cache-Control')).toContain('no-store')} expect(calls).toEqual([])})
it('scopes every read to the caller and strips linked account IDs and returns contact details only for the selected owned student', async () => {
 const r = await GET(new Request(url + '?student=student-one')); expect(r.status).toBe(200); const body = await r.text()
 expect(body).toContain('Alex Rivera'); expect(JSON.parse(body).detail.student.email).toBe('private@example.test');expect(JSON.stringify(JSON.parse(body).students)).not.toContain('private@example'); expect(body).not.toContain('linked-player'); expect(body).not.toContain('Foreign player'); expect(body).not.toContain('coach_user_id')
 expect(calls.every(c => c.filters.some(([k, v]) => k === 'coach_user_id' && v === coachOwner))).toBe(true)
 expect((await GET(new Request(url + '?student=foreign'))).status).toBe(404)
})
it('validates input and forbids account injection before writes', async () => {
 for (const suffix of ['?student=x&student=y', '?owner=other', '?student=../bad']) expect((await GET(new Request(url + suffix))).status).toBe(400)
 for (const b of [null, [], {...coachStudentDraft, coachUserId: 'other'}, {...coachAssignmentDraft, status: 'completed'}]) expect((await POST(request('POST', b))).status).toBe(400)
 const oversized = await POST(request('POST', {...coachStudentDraft, notes: '🎾'.repeat(2000)})); expect(oversized.status).toBe(413)
 expect(calls).toEqual([])
})
it('updates an owned TiQ block through PATCH with a consistent date and target',async()=>{
 const date=new Date();date.setUTCDate(date.getUTCDate()+14);const reviewDate=date.toISOString().slice(0,10),block={version:1,skill:'return',target:'Make 9 of 10 returns deep.',sessions:4,reviewDate},a=tables.coach_assignments[0]
 a.status='assigned';a.assignment_json={cardId:tiqSkills.find(s=>s.id==='return')!.drill.id,tiqGrowth:{...block,sessions:3,target:'Make 8 of 10 returns deep.'},detail:'Make 8 of 10 returns deep.',futureField:'keep'}
 const body={kind:'edit-assignment',id:a.id,student:'student-one',expectedUpdatedAt:coachRevision,title:a.title,focus:a.focus,dueDate:reviewDate,instructions:block.target,evidence:'Bring court results.',status:'assigned',tiqGrowth:block}
 const response=await PATCH(request('PATCH',body));expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toContain('no-store');expect(tables.coach_assignments).toHaveLength(1);expect(tables.coach_assignments[0]).toMatchObject({due_date:reviewDate,assignment_json:{tiqGrowth:block,detail:block.target,futureField:'keep'}})
 const writes=calls.filter(c=>c.operation==='update').length
 for(const patch of [{dueDate:'2026-02-30'},{instructions:'Another target'},{status:'completed'}])expect((await PATCH(request('PATCH',{...body,...patch}))).status).toBe(400)
 expect(calls.filter(c=>c.operation==='update')).toHaveLength(writes)
})
it('creates a manual roster record with no player link, invitation or overwrite', async () => {
 expect((await POST(request('POST', coachStudentDraft))).status).toBe(200)
 const payload = calls.find(c => c.operation === 'insert')!.payload!
 expect(payload).toMatchObject({coach_user_id: coachOwner, player_user_id: null, setup_status: 'manual', contact_preference: 'in_app', status: 'needs_assignment'})
 expect(calls.some(c => c.table.includes('invite'))).toBe(false)
 expect((await POST(request('POST', coachStudentDraft))).status).toBe(409)
})
it('requires a current owned active student before inserting an assignment', async () => {
 for (const patch of [{student: 'foreign'}, {expectedUpdatedAt: '2026-10-29T00:00:00Z'}]) expect((await POST(request('POST', {...coachAssignmentDraft, ...patch}))).status).toBe(patch.student ? 404 : 409)
 tables.coach_player_links[0].status = 'paused'; expect((await POST(request('POST', coachAssignmentDraft))).status).toBe(409)
 expect(calls.some(c => c.operation === 'insert')).toBe(false)
 tables.coach_player_links[0].status = 'active'; expect((await POST(request('POST', coachAssignmentDraft))).status).toBe(200)
 expect(calls.find(c => c.operation === 'insert')!.payload).toMatchObject({coach_user_id: coachOwner, student_link_id: 'student-one', assignment_json: {detail: coachAssignmentDraft.kind === 'assignment' ? coachAssignmentDraft.instructions : '', expectedEvidence: 'Five patterns'}})
})
it('copies an exact owned board for a connected student and keeps private notes out of the assignment', async () => {
 const board = {...createTacticalTemplate('crosscourt'), note: 'Private practice note'}
 board.cues.push({id: 'private-cue', role: 'coach', text: 'Private cue'})
 const tactics = {id: board.id, updatedAt: coachRevision}
 const draft = {...coachAssignmentDraft, tactics}
 tables.tactical_scenarios = [{id: board.id, user_id: 'other', updated_at: coachRevision, scenario_json: board}]
 expect((await POST(request('POST', draft))).status).toBe(409)
 tables.tactical_scenarios[0].user_id = coachOwner
 tables.coach_player_links[0].player_user_id = null
 expect((await POST(request('POST', draft))).status).toBe(409)
 tables.coach_player_links[0].player_user_id = 'linked-player'
 expect((await POST(request('POST', {...draft, tactics: {...tactics, updatedAt: '2026-10-29T00:00:00Z'}}))).status).toBe(409)
 const response = await POST(request('POST', draft))
 expect(response.status).toBe(200)
 const receipt = (await response.json()).detail.assignments[0].assignment
 expect(receipt).toMatchObject({tactics})
 expect(receipt).not.toHaveProperty('tacticsBoard')
 expect(tables.coach_assignments[0].assignment_json).toMatchObject({
  tactics, tacticsBoard: {reference: tactics, board: {note: '', cues: board.cues.filter(cue => cue.role === 'player')}},
 })
 expect((await POST(request('POST', draft))).status).toBe(409)
 expect(tables.coach_assignments).toHaveLength(2)
})
it('uses the Starter TiQ drill to create a regular check-in assignment', async () => {
 const response = await POST(request('POST', {...coachAssignmentDraft, assessmentDrill: 'serve'}))
 expect(response.status).toBe(200)
 expect((await response.json()).detail.assignments[0]).toMatchObject({status: 'assigned', assignment: {cardId: 'serve-target-call'}})
})
it('reviews only an unchanged completed check-in and preserves player proof and future fields', async () => {
 expect((await PATCH(request('PATCH', coachReviewDraft))).status).toBe(200)
 const update = calls.find(c => c.operation === 'update')!
 expect(update.filters).toEqual(expect.arrayContaining([['coach_user_id', coachOwner], ['student_link_id', 'student-one'], ['id', 'assignment-one'], ['updated_at', coachRevision]]))
 expect(update.payload!.assignment_json).toMatchObject({futureField: 'keep', playerCheckIn: {evidence: '4/5'}, coachReview: {note: coachReviewDraft.note, nextFocus: coachReviewDraft.nextFocus}})
 expect(update.payload).not.toHaveProperty('status')
})
it('rejects stale review, missing proof and a concurrent update', async () => {
 expect((await PATCH(request('PATCH', {...coachReviewDraft, expectedUpdatedAt: '2026-10-29T00:00:00Z'}))).status).toBe(409)
 tables.coach_assignments[0].assignment_json = {}; expect((await PATCH(request('PATCH', coachReviewDraft))).status).toBe(409)
 tables.coach_assignments[0].assignment_json = {playerCheckIn: {recap: 'done', completedAt: '2026-10-30T12:00:00Z'}}; race = true
 expect((await PATCH(request('PATCH', coachReviewDraft))).status).toBe(409)
 expect(tables.coach_assignments[0].assignment_json).not.toHaveProperty('coachReview')
})
it('contains backend errors without exposing SQL or private details', async () => {failure = true; const r = await GET(new Request(url)); expect(r.status).toBe(503); expect(await r.text()).not.toContain('private database')})

const editStudent=()=>({kind:'edit-student',id:'student-one',expectedUpdatedAt:coachRevision,name:'Alex Court',level:'4.5',notes:'Work on return height',status:'paused'})
const editAssignment=()=>({kind:'edit-assignment',id:'assignment-one',student:'student-one',expectedUpdatedAt:coachRevision,title:'Updated return practice',focus:'Height',dueDate:'2026-11-07',instructions:'Clear the net by three feet.',evidence:'Five deep returns',status:'completed'})
it('edits only exposed student fields and retains contact, identity and player connection',async()=>{
 const r=await PATCH(request('PATCH',editStudent()));expect(r.status).toBe(200)
 const update=calls.find(c=>c.operation==='update')!
 expect(Object.keys(update.payload!).sort()).toEqual(['level_label','notes','player_name','status','updated_at'])
 expect(update.filters).toEqual(expect.arrayContaining([['coach_user_id',coachOwner],['id','student-one'],['updated_at',coachRevision]]))
 expect(tables.coach_player_links[0]).toMatchObject({player_user_id:'linked-player',player_email:'private@example.test',identity_slug:'relentless-competitor-4-0',status:'paused'})
 expect(Date.parse(String(update.payload!.updated_at))).toBeGreaterThan(Date.parse(coachRevision))
})
it('preserves completed proof, coach feedback, practice packs and unknown assignment fields',async()=>{
 Object.assign(tables.coach_assignments[0].assignment_json as object,{coachReview:{note:'Keep this',nextFocus:'Height'},pack:{id:'pack-one'}})
 expect((await PATCH(request('PATCH',editAssignment()))).status).toBe(200)
 expect(tables.coach_assignments[0]).toMatchObject({status:'completed',assignment_json:{futureField:'keep',playerCheckIn:{evidence:'4/5'},coachReview:{note:'Keep this'},pack:{id:'pack-one'},detail:'Clear the net by three feet.',expectedEvidence:'Five deep returns'}})
 expect(calls.find(c=>c.operation==='update')!.filters).toEqual(expect.arrayContaining([['coach_user_id',coachOwner],['student_link_id','student-one'],['updated_at',coachRevision]]))
})
it('rejects stale or foreign edits and concurrent student or player updates without overwriting them',async()=>{
 for(const draft of [editStudent(),editAssignment()]){
  expect((await PATCH(request('PATCH',{...draft,expectedUpdatedAt:'2020-01-01T00:00:00Z'}))).status).toBe(409)
  race=true;expect((await PATCH(request('PATCH',draft))).status).toBe(409);race=false
  tables.coach_player_links[0].updated_at=coachRevision;tables.coach_assignments[0].updated_at=coachRevision
 }
 expect((await PATCH(request('PATCH',{...editStudent(),id:'foreign'}))).status).toBe(404)
 expect(tables.coach_player_links[0].player_name).toBe('Alex Rivera');expect(tables.coach_assignments[0].title).toBe('Return practice')
})
it('permits publishing a draft for an active student while rejecting reopens and paused publication',async()=>{
 expect((await PATCH(request('PATCH',{...editAssignment(),status:'assigned'}))).status).toBe(409)
 tables.coach_assignments[0].status='draft';tables.coach_player_links[0].status='paused'
 expect((await PATCH(request('PATCH',{...editAssignment(),status:'assigned'}))).status).toBe(409)
 tables.coach_player_links[0].status='active';expect((await PATCH(request('PATCH',{...editAssignment(),status:'assigned'}))).status).toBe(200)
})
it('rejects unsafe edit fields and invalid dates and statuses before reading data',async()=>{
 for(const draft of [{...editStudent(),player_user_id:'other'},{...editStudent(),status:'admin'},{...editAssignment(),dueDate:'2026-02-30'},{...editAssignment(),assignment_json:{}}])expect((await PATCH(request('PATCH',draft))).status).toBe(400)
 expect(calls).toEqual([])
})

it('limits the response after an edit on Free and never includes a second student',async()=>{
 state.freeSlot={id:'student-one',paused:false,more:true}
 tables.coach_player_links.push({...tables.coach_player_links[0],id:'student-two',player_name:'Unrelated player'})
 const response=await PATCH(request('PATCH',editStudent()))
 expect(response.status).toBe(200)
 const body=await response.json()
 expect(body.students.map((r:Row)=>r.id)).toEqual(['student-one'])
 expect(body.studio).toEqual({plan:'free',occupied:false,more:true})
 expect(JSON.stringify(body)).not.toContain('Unrelated player')
})
it('loads a selected roster student and assignments in two reads',async()=>{
 state.freeSlot={id:'student-one',paused:false,more:false}
 const response=await GET(new Request(url+'?student=student-one'))
 expect(response.status).toBe(200)
 expect(calls.map(c=>c.table)).toEqual(['coach_player_links','coach_assignments'])
})

const studioRead=(mode:string,query='')=>GET(new Request(url+query,{headers:{'X-TenAceIQ-Studio':'1','X-TenAceIQ-Roster':mode}}))
it('omits private notes and contacts until an authorized detail is opened, preserving older clients',async()=>{
 const summary=await (await studioRead('summary')).json()
 expect(summary).toMatchObject({students:[{notes:''}],detail:null})
 expect(JSON.stringify(summary)).not.toMatch(/private/i)
 expect(calls).toHaveLength(1)
 const detail=await (await studioRead('quick')).json()
 expect(detail).toMatchObject({students:[{notes:''}],detail:{student:{id:'student-one',notes:'Private coach note',email:'private@example.test'}}})
 expect(await (await GET(new Request(url))).json()).toMatchObject({students:[{notes:'Private coach note'}],detail:null})
})
it('only opens a single active connected student within the authorized roster',async()=>{
 tables.coach_player_links.push({...tables.coach_player_links[0],id:'student-two'})
 expect(await (await studioRead('quick')).json()).toMatchObject({detail:null})
 state.freeSlot={id:'student-one',paused:false,more:true}
 expect(await (await studioRead('quick')).json()).toMatchObject({detail:{student:{id:'student-one'}}})
 expect(calls).toHaveLength(3)
 tables.coach_player_links[0].player_user_id=null
 expect(await (await studioRead('quick')).json()).toMatchObject({detail:null})
 tables.coach_player_links[0].player_user_id='linked-player'
 tables.coach_player_links[0].status='paused'
 expect(await (await studioRead('quick')).json()).toMatchObject({detail:null})
})

it('returns only the selected student after a Studio save, even with other active students',async()=>{
 tables.coach_player_links.push({...tables.coach_player_links[0],id:'student-two',notes:'Private to another student'})
 const result=await POST(new Request(url,{method:'POST',headers:{'X-TenAceIQ-Studio':'1'},body:JSON.stringify(coachAssignmentDraft)}))
 expect(result.status).toBe(200)
 const data=await result.json()
 expect(data.students).toHaveLength(1)
 expect(data.students[0]).toMatchObject({id:'student-one',notes:''})
 expect(data.detail.student.notes).toBe('Private coach note')
 expect(JSON.stringify(data)).not.toContain('Private to another student')
})
