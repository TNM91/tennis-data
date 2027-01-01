import {getCoachApiAuth} from '@/lib/coach-api-auth'
import {coachId, coachRecord, readCoachCreate, readCoachReview,readCoachEdit} from '@/lib/native-coach-contract'
import {createNativeCoach, loadNativeCoach, NativeCoachFault, reviewNativeCoach,editNativeCoach} from '@/lib/native-coach'
import {emptyCoachRosterFilter, readCoachRosterFilter} from '@/lib/coach-roster-filter'
import {scheduleCoachActivityPush} from '@/lib/native-coach-activity-push'

export const runtime = 'nodejs'
export const maxDuration = 30
const json = (body: unknown, status: number) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer'}})
async function handle(request: Request, method: 'GET' | 'POST' | 'PATCH') {
  const auth = await getCoachApiAuth(request, 'student')
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'private, no-store')
    auth.response.headers.set('Referrer-Policy', 'no-referrer')
    return auth.response
  }
  let selected = '', body: unknown, filter = emptyCoachRosterFilter()
  try {
    const params = new URL(request.url).searchParams
    if ([...params.keys()].some(k => !['student','q','status','connection'].includes(k) || params.getAll(k).length !== 1) || (method !== 'GET' && [...params].length)) throw Error('Invalid selection')
    filter = readCoachRosterFilter(params)
    if (params.has('student')) selected = coachId(params.get('student'))
    if (method !== 'GET') {
      const raw = await request.text()
      const bytes=new TextEncoder().encode(raw).byteLength
      if (bytes > (method==='PATCH'?48000:8000)) return json({ok: false, message: 'Use a shorter coach note.'}, 413)
      const parsed=coachRecord(JSON.parse(raw))
      if(method==='PATCH'&&!('kind' in parsed)&&bytes>8000)return json({ok:false,message:'Use a shorter coach note.'},413)
      body = method === 'POST' ? readCoachCreate(parsed) : 'kind' in parsed?readCoachEdit(parsed):readCoachReview(parsed)
    }
  } catch {return json({ok: false, message: 'Review the student and coach details, then try again.'}, 400)}
  const slot = auth.freeSlot
  if (slot) {
    const write = method === 'GET' ? null : coachRecord(body)
    const target = write ? (write.kind === 'edit-student' ? write.id : write.student) : selected
    if (write?.kind === 'student' ? slot.id && !slot.paused :
        (method !== 'GET' || selected) && (!slot.id || target !== slot.id)) {
      return json({ok:false, message:'Free includes one active student. Open your student or review Pro.'},402)
    }
    if (write && (write.tactics || write.tiqGrowth)) return json({ok:false,message:'This advanced plan requires Pro.'},402)
  }
  try {
    const studio = request.headers.get('x-tenaceiq-studio') === '1'
    const mode = studio ? request.headers.get('x-tenaceiq-roster') : null
    const saved = studio ? 'summary' : 'legacy'
    const data = method === 'GET' ? await loadNativeCoach(auth.supabase, auth.userId, selected, filter, slot, mode==='quick'||mode==='summary'?mode:'legacy')
      : method === 'POST' ? await createNativeCoach(auth.supabase, auth.userId, readCoachCreate(body), slot, saved)
        : 'kind' in coachRecord(body)?await editNativeCoach(auth.supabase,auth.userId,readCoachEdit(body),slot,saved):await reviewNativeCoach(auth.supabase, auth.userId, readCoachReview(body), slot, saved)
    if (method !== 'GET') {
      const write = coachRecord(body)
      if (!('kind' in write)) scheduleCoachActivityPush({actor: auth.userId, assignment: String(write.id), kind: 'feedback'})
      else if ((write.kind === 'assignment' || write.kind === 'edit-assignment') && write.status === 'assigned') scheduleCoachActivityPush({actor: auth.userId, assignment: String(write.id), kind: 'assignment'})
    }
    return json({ok:true, ...data, studio:slot
      ? {plan:'free', occupied:data.detail ? data.detail.student.status!=='paused' : !!slot.id && !slot.paused, more:slot.more}
      : {plan:'pro'}}, 200)
  } catch (error) {
    return error instanceof NativeCoachFault ? json({ok: false, message: error.message}, error.status)
      : json({ok: false, message: method === 'GET' ? 'Coach records are unavailable. Try again when connected.' : 'The save could not be confirmed. Check saved work before trying again.'}, 503)
  }
}
export const GET = (request: Request) => handle(request, 'GET')
export const POST = (request: Request) => handle(request, 'POST')
export const PATCH = (request: Request) => handle(request, 'PATCH')
