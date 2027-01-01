import './coach-studio.css'
import {rememberStudioShortcut} from './coach-shortcut'
import {studioNext,studioRoster} from './coach-studio'
import {practiceFocusFields,practiceFocusBlock} from './development-coach'
import {localCalendarDate} from './calendar-data'
import {firstWeek} from './first-week'
import {coachMedalHtml,coachMedalPicker} from './coach-medals'
import {challengeFields, challengePicker, isCoachChallenge} from './coach-challenge'
import {openCoachMessages} from './coach-messages-view'
import {directoryEntry} from './family-directory'
import {openFamily} from './family-access'
import {PLAYER_DEVELOPMENT_IDENTITIES} from '../../lib/player-development'
import {getCoachAssignmentPackProgress} from '../../lib/coach-storage'
import type {SupabaseClient} from '@supabase/supabase-js'
import {requestedDrillFields,type RequestedDrill} from './coach-practice-request'
import {readCoachCreate, readCoachReview, readCoachEdit, type NativeCoachSnapshot, type NativeCoachStudent, type CoachWrite} from '../../lib/native-coach-contract'
import {getCoachAssignmentSummary, getCoachAssignmentReview, getPlayerAssignmentCheckIn, type CoachAssignment} from '../../lib/coach-storage'
import {CoachWorkspaceError, loadCoachWorkspace, saveCoachWorkspace, type CoachSend} from './coach-workspace-data'
import {html} from './match-details'
import {openCoachInvitations} from './coach-invites-view'
import {openCoachAssessments} from './coach-assessments-view'
import {coachReviewQueue, coachReviewQueueHtml} from './coach-review-queue'
import {suggestedFollowUp, coachFollowUpFields, coachFollowUpHtml, coachFollowUpReferenceHtml} from './coach-follow-up'
import {coachRosterStatuses, coachRosterConnections, emptyCoachRosterFilter, readCoachRosterFilter} from '../../lib/coach-roster-filter'
import {emptyCoachPracticeFilter, mountCoachPracticeTracker} from './coach-practice-tracker'
import {loadCoachGrowthOverview, coachGrowthOverviewHtml,priorityDraft,type PriorityFilter} from './coach-growth-overview'
import type {CoachGrowthOverview} from '../../lib/coach-growth-overview'
import {coachPracticeBlock,editableCoachPracticeBlock} from '../../lib/coach-practice-block'
import {practiceBlockTiming,readPracticeBlock,type PracticeBlock} from '../../lib/tiq-growth'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {matchFocusFields} from './tiq-coach-loop'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'

type View = 'students' | 'student' | 'assignment' | 'add' | 'assign' | 'review' | 'confirm' | 'edit-student' | 'edit-assignment'
const statusLabel = (s: string) => ({active: 'Active', needs_assignment: 'Needs assignment', review_notes: 'Review notes', paused: 'Paused', draft: 'Draft', assigned: 'Assigned', completed: 'Completed', archived: 'Archived'})[s] || s
const feedbackLimits={note:700,nextFocus:300} as const
type FeedbackField=keyof typeof feedbackLimits
const writingCount=(value:string,limit:number)=>{
  const remaining=limit-value.length,count=Math.abs(remaining)
  return `${count} ${count===1?'character':'characters'} ${remaining<0?'over the limit':'left'}.`
}
const assignmentLimits={title:180,focus:300,dueDate:10,instructions:2000,evidence:300} as const
type AssignmentField=keyof typeof assignmentLimits
const assignmentIssue=(fields:Record<string,string>,badDate=false):{name:AssignmentField;message:string}|null=>{
  if(!fields.title?.trim())return {name:'title',message:'Add a title for this practice.'}
  if(fields.title.length>assignmentLimits.title)return {name:'title',message:'Keep the practice title to 180 characters.'}
  if((fields.focus||'').length>assignmentLimits.focus)return {name:'focus',message:'Keep the tennis focus to 300 characters.'}
  if(badDate||fields.dueDate&&!isValidCalendarDate(fields.dueDate))return {name:'dueDate',message:'Choose a valid due date or leave it blank.'}
  if(fields.planPace&&(!fields.dueDate||fields.dueDate<localCalendarDate()||practiceBlockTiming({reviewDate:fields.dueDate})!=='ready'))return {name:'dueDate',message:'Choose a review date within the next year.'}
  if(fields.planPace&&fields.instructions?.length>240)return {name:'instructions',message:'Keep the drill target to 240 characters.'}
  if(!fields.instructions?.trim())return {name:'instructions',message:'Add what your player should practise.'}
  if(fields.instructions.length>assignmentLimits.instructions)return {name:'instructions',message:'Keep the practice instructions to 2000 characters.'}
  if((fields.evidence||'').length>assignmentLimits.evidence)return {name:'evidence',message:'Keep the proof target to 300 characters.'}
  return null
}
const feedbackIssue=(fields:Record<string,string>):{name:FeedbackField;message:string}|null=>{
  if((fields.note||'').length>feedbackLimits.note)return {name:'note',message:'Keep your feedback to 700 characters.'}
  if((fields.nextFocus||'').length>feedbackLimits.nextFocus)return {name:'nextFocus',message:'Keep your next tennis focus to 300 characters.'}
  return !fields.note?.trim()&&!fields.nextFocus?.trim()?{name:'note',message:'Add feedback, a next tennis focus, or both before reviewing.'}:null
}
export function coachDraftPublishIntent(assignment:CoachAssignment,student:Pick<NativeCoachStudent,'id'|'status'>){
  if(assignment.studentLinkId!==student.id||assignment.status!=='draft'||student.status==='paused'||['tiqGrowth','playerCheckIn','coachReview'].some(key=>Object.hasOwn(assignment.assignment,key)))return null
  try{
    const intent=readCoachEdit({kind:'edit-assignment',id:assignment.id,student:student.id,expectedUpdatedAt:assignment.updatedAt,title:assignment.title,focus:assignment.focus,dueDate:assignment.dueDate,instructions:typeof assignment.assignment.detail==='string'?assignment.assignment.detail:'',evidence:typeof assignment.assignment.expectedEvidence==='string'?assignment.assignment.expectedEvidence:'',status:'assigned'})
    return intent.kind==='edit-assignment'?Object.freeze(intent):null
  }catch{return null}
}
function developmentPicker(){
 return `<details class="coach-development"><summary>Suggest a 30-day plan</summary>
  <p>Your player chooses whether to start and what to share at check-in.</p>
  <label>Focus skill<select data-focus-skill>${tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')}</select></label>
  <label>Practice days per week<select data-focus-pace><option value="1">1 day</option><option value="2" selected>2 days</option><option value="3">3 days</option></select></label>
  <div data-focus-preview aria-live="polite"></div>
  <button type="button" data-build-focus>Customize plan</button></details>`
}
function matchFocusPicker(){
 return `<details class="coach-match-builder"><summary>Set a Match Day focus</summary>
   <p>Pair a skill with a drill. Your player can try it in their game plan and choose what to share afterward.</p>
   <label>Match skill<select data-match-skill>${tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')}</select></label>
   <div data-match-target></div>
   <button type="button" data-build-match>Customize practice</button></details>`
}
function confirmationHtml(draft: CoachWrite, state: {linked: boolean; recipient?:string; publishingDraft:boolean; busy: boolean; attempted: boolean; uncertain: boolean; conflict: boolean}) {
  let content = '', label = 'Save feedback'
  if ('kind' in draft) {
    if (draft.kind === 'student'||draft.kind==='edit-student') {
      label = draft.kind==='student'?'Create student record':'Save student changes'
      content = `<p>${draft.kind==='student'?'Create a coach-only roster record. No invitation is sent and no player account is connected.':'Update your student’s roster details and private coaching notes.'}</p><h3>${html(draft.name)}</h3><p>${html(draft.level)}</p>${draft.kind==='edit-student'?'<p>'+html(statusLabel(draft.status))+'</p>':''}<p class="coach-written">${html(draft.notes)}</p>`
    } else if(draft.kind==='edit-assignment'&&draft.tiqGrowth){
      const block=draft.tiqGrowth;label='Save practice changes'
      content=`<h3>${html(draft.title)}</h3><p class="coach-written">${html(block.target)}</p><p>${block.sessions} ${block.sessions===1?'practice':'practices'} · Review <time datetime="${html(block.reviewDate)}">${html(formatCalendarDay(block.reviewDate))}</time></p><p>Update this shared block. The player’s saved plan and practice logs stay unchanged.</p>`
    } else if(draft.kind==='assignment'&&draft.assessmentDrill&&!draft.tiqGrowth&&draft.status==='assigned'&&state.linked&&state.recipient){
      label='Assign practice'
      content=`<section class="coach-review-context coach-drill-recipient" aria-label="Practice for">
       <small class="stat-eyebrow">Practice for</small><h3>${html(state.recipient)}</h3>
       <p>${draft.dueDate?`Due <time datetime="${html(draft.dueDate)}">${html(formatCalendarDay(draft.dueDate))}</time>`:'No due date'}${draft.focus?' · '+html(draft.focus):''}</p>
      </section><h3>${html(draft.title)}</h3>
      <p class="coach-written">${html(draft.instructions)}</p>
      ${draft.evidence?`<p class="coach-written"><strong>Player check-in</strong><br>${html(draft.evidence)}</p>`:''}
      <p class="coach-drill-notice">The player will see this in My Lab and may get a notification.</p>`
    } else {
      label = state.publishingDraft?'Assign practice':draft.kind==='edit-assignment'?'Save assignment changes':draft.status === 'draft' ? 'Save draft' : 'Assign practice'
      content = `<p>${state.publishingDraft?(state.linked?'Assign this saved draft to the connected player.':'Assign this saved draft to your coach roster. It appears in the player’s app after a coach connection is accepted.'):draft.kind==='edit-assignment'?'Update these practice details. Saved player check-ins and your feedback are retained.':draft.status === 'draft' ? 'Save a draft for your own planning.' : state.linked ? 'Make this assignment available to the connected student.' : 'Save this work to your coach roster. It appears in the student’s app after a coach connection is accepted.'}${state.linked && (state.publishingDraft||draft.kind==='assignment'&&draft.status==='assigned')?' The player can receive an update in Updates and optional phone alerts.':''}</p><h3>${html(draft.title)}</h3><p>${html(draft.focus)}</p><p>${html(statusLabel(draft.status))}${draft.dueDate ? ' · Due ' + html(draft.dueDate) : ' · No due date'}</p><p class="coach-written">${html(draft.instructions)}</p><p><strong>Proof:</strong> ${html(draft.evidence || 'No extra proof requested.')}</p>`
    }
  } else content = `<p>Save feedback on this check-in. The connected player can receive an update in Updates and optional phone alerts.</p>${draft.medal===null?'<p>Remove the medal for this check-in from the player’s Trophy Case.</p>':coachMedalHtml(draft.medal)}<dl class="coach-feedback-preview"><div><dt>Your feedback</dt><dd class="coach-written">${html(draft.note || 'No feedback note added.')}</dd></div><div><dt>Next tennis focus</dt><dd class="coach-written">${html(draft.nextFocus || 'No next focus added.')}</dd></div></dl>`
  if('kind' in draft&&draft.kind==='assignment'&&draft.assessmentDrill){
    if(draft.tiqGrowth)content+='<p>'+draft.tiqGrowth.sessions+' practices over four weeks. The player decides whether to share progress.</p>'
    const linkedTitle=tiqSkills.find(s=>s.id===draft.assessmentDrill)?.drill.title
    if(linkedTitle&&linkedTitle!==draft.title)content+=`<p>Linked drill · ${html(linkedTitle)}</p>`
  }
  return content + `<button type="button" data-coach-save ${state.busy || state.uncertain || state.conflict ? 'disabled' : ''}>${state.attempted ? 'Retry same update' : label}</button>${state.attempted ? `<button type="button" class="secondary" data-coach-check ${state.busy ? 'disabled' : ''}>Check saved work</button>` : '<button type="button" class="secondary" data-coach-edit>Edit details</button>'}`
}
function coachPlayerCheckInHtml(a: CoachAssignment) {
  const check = getPlayerAssignmentCheckIn(a.assignment)
  if (!check) return '<p>No player check-in is recorded.</p>'
  const checkedAt = Date.parse(check.completedAt)
  return `<section class="coach-proof coach-check-in-detail" aria-label="Player check-in"><h3>Player check-in</h3>${Number.isFinite(checkedAt) ? `<p class="coach-check-in-date">Checked in <time datetime="${new Date(checkedAt).toISOString()}">${html(new Date(checkedAt).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'}))}</time></p>` : '<p class="coach-check-in-date">Check-in date unavailable.</p>'}<dl><div><dt>Player recap</dt><dd class="coach-written">${html(check.recap || 'No recap added.')}</dd></div><div><dt>Player proof</dt><dd class="coach-written">${html(check.evidence || 'No proof added.')}</dd></div></dl><p class="coach-check-in-scope">Practice details are player-reported. Feedback does not change TiQ.</p></section>`
}
function coachReviewContextHtml(player: string, assignment: CoachAssignment) {
  return `<section class="coach-review-context" aria-label="Feedback for"><small class="stat-eyebrow">Feedback for</small><h3>${html(player)}</h3><p>${html(assignment.title)}</p></section>`
}
export function coachFeedbackReferenceHtml(assignment: CoachAssignment) {
  if (!getPlayerAssignmentCheckIn(assignment.assignment)) return ''
  return `<details class="coach-review-reference" data-coach-feedback-reference><summary>Player check-in</summary>${coachPlayerCheckInHtml(assignment)}</details>`
}
export function coachPracticeSavedHtml(assignment:CoachAssignment,student:Pick<NativeCoachStudent,'id'|'name'|'linked'|'status'>,notice:string){
  if(assignment.studentLinkId!==student.id||!['draft','assigned','completed'].includes(assignment.status))return ''
  const isDraft=assignment.status==='draft',label=isDraft?'Draft saved':assignment.status==='assigned'?'Practice assigned':'Practice saved'
  const availability=isDraft?'This draft stays in your Coach workspace.':assignment.status==='completed'?'This practice is marked completed.':student.status==='paused'?'Resume this coaching connection to share the practice.':student.linked?'Available in the connected player’s app.':'Connect their account to share this practice.'
  return `<p id="coach-workspace-status" role="status" tabindex="-1" class="coach-practice-saved" data-coach-practice-saved>${html(notice)}<strong>${label}: ${html(assignment.title)}</strong><span>For ${html(student.name)}. ${availability}</span></p><button type="button" class="secondary" data-coach-open-saved="${html(assignment.id)}" aria-describedby="coach-workspace-status">${isDraft?'Open draft':'Open practice'}</button>`
}
export function coachAssignmentHtml(a: CoachAssignment, options: {review?: boolean} = {}) {
  const pack=getCoachAssignmentPackProgress(a.assignment)
  const block=coachPracticeBlock(a)
  const summary = getCoachAssignmentSummary(a.assignment), review = getCoachAssignmentReview(a.assignment)
  const plan = `<section class="coach-plan"><small>${html(statusLabel(a.status))}${block?' · TiQ practice block':a.dueDate ? ' · Due ' + html(a.dueDate) : ''}</small><h3>${html(a.title)}</h3>${a.focus ? `<p>${html(a.focus)}</p>` : ''}${block?`<p>${block.sessions} ${block.sessions===1?'practice':'practices'} · Review <time datetime="${html(block.reviewDate)}">${html(formatCalendarDay(block.reviewDate))}</time></p>`:''}${block||summary.detail ? `<p class="coach-written">${html(block?.target??summary.detail)}</p>` : ''}${summary.volume ? `<p>${html(summary.volume)}</p>` : ''}${summary.tracker.length ? `<ul>${summary.tracker.map(t => `<li>${html(t)}</li>`).join('')}</ul>` : ''}${summary.expectedEvidence ? `<p><strong>Proof to bring:</strong> ${html(summary.expectedEvidence)}</p>` : ''}${summary.prompt ? `<p>${html(summary.prompt)}</p>` : ''}</section>`
  const packProof = pack ? `<section class="coach-proof"><h3>${html(pack.pack.title)}</h3><p>${pack.completed} of ${pack.total} reps completed</p><ul>${pack.pack.items.map(i=>`<li><strong>${html(i.title)}</strong> · ${html(i.status)}<p>${html(i.proof)}</p>${i.recap?`<p>${html(i.recap)}</p>`:""}${i.evidence?`<p>${html(i.evidence)}</p>`:""}</li>`).join("")}</ul></section>` : ''
  const feedback = review ? `<section><h3>Your feedback</h3>${coachMedalHtml(review.medal)}<p class="coach-written">${html(review.note)}</p><p><strong>Next focus:</strong> ${html(review.nextFocus)}</p></section>` : ''
  return options.review ? `${coachPlayerCheckInHtml(a)}<details class="coach-review-reference"><summary>Assignment details</summary>${plan}${packProof}</details>${feedback ? `<details class="coach-review-reference"><summary>Previous feedback</summary>${feedback}</details>` : ''}` : plan + packProof + coachPlayerCheckInHtml(a) + feedback
}
function practiceDateIssue(block:PracticeBlock){const timing=practiceBlockTiming(block);return timing==='ready'?'':timing==='future'?'Choose a nearer review date so your player can start this block.':'Choose a current review date so your player can start this block.'}
export function openCoachWorkspace(client: SupabaseClient, owner: string, current: () => boolean, send?: CoachSend, trigger?: HTMLElement, initial?: {student:string;assignment:string;practice?:never}|{student:string;practice:{snapshot:NativeCoachSnapshot;drill:RequestedDrill};assignment?:never}, openPlan?:()=>void) {
  const previous = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const dialog = document.createElement('dialog'); dialog.className = 'captain-lineup-dialog coach-workspace-dialog'; dialog.setAttribute('aria-label', 'Coach workspace')
  let disposed = false, busy = false, version = 0, selected = '', assignmentId = '', view: View = 'students', formView: View = 'add'
  let snapshot: NativeCoachSnapshot | null = null, draft: CoachWrite | null = null, fields: Record<string, string> = {}
  let attempted = false, uncertain = false, conflict = false, notice = '', leaving = false, leaveAction: (() => void) | null = null
  let invitations: ReturnType<typeof openCoachInvitations> | null = null
  let assessments: ReturnType<typeof openCoachAssessments> | null = null
  let followUpSourceId = ''
  let savedPracticeId=''
  let publishingDraft=false
  let followUpReferenceOpen=false
  let practiceDateError='',practiceFocus='instructions'
  let feedbackPlace:{name:FeedbackField;start:number;end:number;direction:'forward'|'backward'|'none';scrollTop:number}|null=null
  let rosterFilter = emptyCoachRosterFilter(), rosterDraft = emptyCoachRosterFilter(), initialAssignment = initial?.assignment
  let challengeDraft=false
  let recognition:ReturnType<typeof openCoachMessages>|null=null
  let families:ReturnType<typeof openFamily>|undefined
  let practiceFilter = emptyCoachPracticeFilter()
  let growthOverview: CoachGrowthOverview | null = null, growthError = ''
  let priorityFilter:PriorityFilter|undefined
  const quickEntry = !initial && trigger?.dataset.labFast==='students'
  let rosterPosition:{top:number;id:string}|undefined
  function restoreRosterPosition(){
    if (!rosterPosition || view!=='students' || !snapshot || !active()) return
    const {top,id}=rosterPosition
    rosterPosition=undefined
    const index=snapshot.students.findIndex(s=>s.id===id)
    const row=dialog.querySelector<HTMLElement>(`[data-coach-student="${index}"]`)
    if(!row)return
    dialog.scrollTop=top
    row.focus({preventScroll:true})
    if(row.getBoundingClientRect().top<dialog.getBoundingClientRect().top+80 || row.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom)row.scrollIntoView({block:'center'})
  }
  const active = () => !disposed && current(), focus = () => {
    const receipt=view==='student'?dialog.querySelector<HTMLElement>('[data-coach-feedback-saved],[data-coach-practice-saved]'):null
    if(receipt){dialog.scrollTop=0;receipt.focus({preventScroll:true});return}
    if(snapshot?.studio)dialog.scrollTop=0
    if (view === 'review' || view==='assign'&&followUpSourceId || view === 'confirm' && draft && (publishingDraft||!('kind' in draft)||draft.kind==='assignment'&&followUpSourceId)) dialog.scrollTop = 0
    dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll: true})
  }
  const dispose = () => {if (disposed) return; disposed = true; families?.(); families=undefined; recognition?.dispose(); recognition=null; invitations?.dispose(); invitations = null; assessments?.dispose(); assessments = null; version++; snapshot = null; draft = null; fields = {}; practiceDateError='';practiceFocus='instructions';feedbackPlace=null;rosterFilter = emptyCoachRosterFilter(); rosterDraft = emptyCoachRosterFilter(); practiceFilter = emptyCoachPracticeFilter(); initialAssignment = undefined; followUpSourceId = ''; savedPracticeId=''; publishingDraft=false; followUpReferenceOpen=false;leaveAction = null; document.removeEventListener('visibilitychange', visibility); dialog.close(); dialog.remove(); if (current() && previous?.isConnected) previous.focus({preventScroll: true})}
  const rememberFeedbackField=(input:HTMLTextAreaElement)=>{
    if(!active()||busy||leaving||view!=='review'||draft||attempted||!input.isConnected||!dialog.contains(input)||!['note','nextFocus'].includes(input.name))return
    feedbackPlace={name:input.name as FeedbackField,start:input.selectionStart,end:input.selectionEnd,direction:input.selectionDirection,scrollTop:input.scrollTop}
  }
  const rememberFeedback=()=>{const input=dialog.querySelector<HTMLTextAreaElement>(`[data-coach-form] [name=${feedbackPlace?.name??'note'}]`);if(input&&view==='review')rememberFeedbackField(input)}
  // Keep edits in memory through app switching; account changes still dispose the workspace.
  const visibility = () => {if (!current()) dispose()}
  const isEditing = () => ['add', 'assign', 'review', 'confirm','edit-student','edit-assignment'].includes(view)
  const requestLeave = (action?: () => void, retain = false) => {
    if(!active())return
    if(families){families();return}
    if (recognition?.isOpen()) {recognition.requestLeave(); return}
    if (invitations?.isOpen()) {invitations.back(); return}
    if (assessments?.isOpen()) {assessments.back(); return}
    if (busy||leaving) return
    rememberFeedback()
    if (isEditing()) {leaving = true; leaveAction = retain ? action ?? dispose : () => {dispose(); action?.()}; render(); focus()} else {dispose(); action?.()}
  }
  const clearDraft = () => {challengeDraft=false;draft = null; fields = {}; practiceDateError='';practiceFocus='instructions';feedbackPlace=null;attempted = uncertain = conflict = false; notice = ''; leaving = false; leaveAction = null;followUpReferenceOpen=false;savedPracticeId='';publishingDraft=false}
  const restoreEditingFocus=()=>{
    if(!active())return
    if(view==='review'&&!draft&&!attempted){
      const place=feedbackPlace,input=dialog.querySelector<HTMLTextAreaElement>(`[data-coach-form] [name=${place?.name??'note'}]`)
      if(input){if(place)input.setSelectionRange(place.start,place.end,place.direction);input.focus({preventScroll:true});input.scrollIntoView({block:'center'});if(place)input.scrollTop=place.scrollTop;rememberFeedbackField(input);return}
    }
    const form=dialog.querySelector('[data-coach-practice-edit]')
    const target=form?.querySelector<HTMLElement>('[name="'+practiceFocus+'"]')??(draft&&'kind' in draft&&draft.kind==='edit-assignment'&&draft.tiqGrowth?dialog.querySelector<HTMLElement>(attempted&&(uncertain||conflict)?'[data-coach-check]':'[data-coach-save]'):null)
    if(target){target.focus({preventScroll:true});target.scrollIntoView({block:practiceDateError?'center':'nearest'})}else focus()
  }
  const showPracticeDateError=()=>{
    const date=dialog.querySelector<HTMLInputElement>('[data-coach-practice-edit] [name=dueDate]'),error=dialog.querySelector<HTMLElement>('#coach-practice-edit-date-error')
    if(error){error.hidden=!practiceDateError;error.textContent=practiceDateError}
    if(date){if(practiceDateError){date.setAttribute('aria-invalid','true');date.setAttribute('aria-describedby','coach-practice-edit-date-error')}else{date.removeAttribute('aria-invalid');date.removeAttribute('aria-describedby')}}
  }
  const begin = (next: View, a?: CoachAssignment, preset?:Record<string,string>) => {
    if(!active()||busy)return
    clearDraft()
    challengeDraft=Boolean(next==='assign'&&preset&&!preset.assessmentDrill&&!preset.quickDrill || next==='edit-assignment'&&a&&isCoachChallenge(a))
    view = next; formView = next
    if (next === 'assign') {
      const seed = a && coachFollowUpFields(a)
      followUpSourceId = a && seed ? a.id : ''
      fields = preset ?? seed ?? {}
    }
    if (next === 'review' && a) {assignmentId = a.id; const review = getCoachAssignmentReview(a.assignment); fields = {medal: review?.medal || '', note: review?.note || '', nextFocus: review?.nextFocus || ''}}
    if(next==='edit-student'&&snapshot?.detail){const s=snapshot.detail.student;fields={name:s.name,level:s.level,notes:s.notes,status:s.status,identity:PLAYER_DEVELOPMENT_IDENTITIES.some(i=>i.slug===s.identity)?s.identity:s.identity?'__custom__':'',customIdentity:PLAYER_DEVELOPMENT_IDENTITIES.some(i=>i.slug===s.identity)?'':s.identity,email:s.email||'',phone:s.phone||'',contactPreference:s.contactPreference||'in_app'}}
    if(next==='edit-assignment'&&a){const block=coachPracticeBlock(a);assignmentId=a.id;fields={title:a.title,focus:a.focus,dueDate:block?.reviewDate??a.dueDate??'',instructions:block?.target??(typeof a.assignment.detail==='string'?a.assignment.detail:''),evidence:typeof a.assignment.expectedEvidence==='string'?a.assignment.expectedEvidence:'',...(block?{sessions:String(block.sessions)}:{})}}
    if(next==='assign' && preset?.quickDrill && snapshot?.detail?.student.linked){previewDraft('assigned');return}
    render(); focus()
  }
  const load = async (id = '', quick=false) => {
    if (!active() || busy) return
    if (id !== selected) practiceFilter = emptyCoachPracticeFilter()
    const visit = ++version; busy = true; notice = 'Loading your Coach records…'; selected = id; view = id ? 'student' : 'students'; snapshot = null; followUpSourceId = ''; savedPracticeId=''; publishingDraft=false; feedbackPlace=null; growthOverview = null; growthError = ''; render()

    try {const found = await loadCoachWorkspace(client, owner, () => active() && visit === version, id, send, rosterFilter, quick); if (active() && visit === version) {
      snapshot = found; notice = ''
      if(quick && found.detail){selected=found.detail.student.id;view='student'}
      if(found.studio && !id && !rosterFilter.q && rosterFilter.status==='all' && rosterFilter.connection==='all')
        rememberStudioShortcut(owner,found.students.some(s=>s.status!=='paused'))
      // No paid overview request or error panel on the free path.
      if (!selected && found.studio?.plan!=='free' && (!found.studio||found.students.length||rosterFilter.q||rosterFilter.status!=='all'||rosterFilter.connection!=='all')) void loadCoachGrowthOverview(client, owner, () => active() && visit === version, send).then(data => {
      if(active() && visit === version){growthOverview=data;paintGrowthOverview()}
    }).catch(() => {if(active() && visit === version){growthOverview=null;growthError='Coaching attention couldn’t load. Refresh records to try again.';paintGrowthOverview()}})
      if (initialAssignment) {
        const match = found.detail?.assignments.find(a => a.id === initialAssignment)
        if (match) {assignmentId = match.id; view = 'assignment'}
        else notice = 'That assignment is unavailable. Refresh this player’s work to check its current status.'
        initialAssignment = undefined
      }
    }}
    catch (error) {if (active() && visit === version) notice = error instanceof CoachWorkspaceError ? error.message : 'Coach records are unavailable. Try again when connected.'}
    finally {if (active() && visit === version) {busy = false; render(); focus(); restoreRosterPosition()}}
  }
  function paintGrowthOverview() {
    const host=dialog.querySelector<HTMLElement>('[data-growth-attention-host]')
    if(!host||view!=='students'||leaving||!active())return
    host.innerHTML=coachGrowthOverviewHtml(growthOverview,growthError,priorityFilter)
    host.querySelectorAll<HTMLButtonElement>('[data-priority-draft]').forEach(button=>button.onclick=async()=>{
      const row=growthOverview?.priorities?.[Number(button.dataset.priorityDraft)]
      const status=button.parentElement?.querySelector<HTMLElement>('[role=status]')
      const valid=()=>active()&&!busy&&view==='students'&&button.isConnected&&!recognition?.isOpen()
      if(!row||!status||!valid()||button.disabled||priorityFilter!==row.kind)return
      const buttons=host.querySelectorAll<HTMLButtonElement>('[data-priority-draft]')
      buttons.forEach(b=>b.disabled=true)
      status.textContent='Checking assignment…'
      try{
        const fresh=await loadCoachWorkspace(client,owner,valid,row.student,send)
        if(!valid())return
        const draft=priorityDraft(row,fresh.detail)
        if(!draft){status.textContent='This assignment or connection changed. Refresh records before messaging.';return}
        status.textContent=''
        recognition=openCoachMessages(client,owner,active,button,send,row.student,()=>{recognition=null},undefined,draft)
      }catch{if(valid())status.textContent='Couldn’t verify this assignment. Try again.'}
      finally{buttons.forEach(b=>b.disabled=false)}
    })
    host.querySelectorAll<HTMLButtonElement>('[data-priority-filter],[data-priority-clear]').forEach(button=>button.onclick=()=>{
      if(!active()||busy||!button.isConnected)return
      const choice=button.dataset.priorityFilter as PriorityFilter|undefined
      priorityFilter=choice===priorityFilter?undefined:choice
      paintGrowthOverview()
      host.querySelector<HTMLButtonElement>(choice?'[data-priority-filter="'+choice+'"]':'[data-priority-filter]')?.focus({preventScroll:true})
    })
    host.querySelectorAll<HTMLButtonElement>('[data-player-priority]').forEach(button=>button.onclick=()=>{
      const row=growthOverview?.priorities?.[Number(button.dataset.playerPriority)]
      if(!row||!active()||busy||!button.isConnected||priorityFilter!==row.kind)return
      initialAssignment=row.assignment
      void load(row.student)
    })
    host.querySelectorAll<HTMLButtonElement>('[data-growth-attention]').forEach(button=>{button.disabled=busy;button.onclick=()=>{
      const row=growthOverview?.rows[Number(button.dataset.growthAttention)]
      if(row&&!busy){initialAssignment=row.assignment??undefined;void load(row.student)}
    }})
  }
  const field = (name: string, label: string, max: number, required = false, multiline = false, type = 'text') => `<label for="coach-${name}">${label}</label>${multiline ? `<textarea id="coach-${name}" name="${name}" maxlength="${max}" ${required ? 'required' : ''}>${html(fields[name] || '')}</textarea>` : `<input id="coach-${name}" name="${name}" type="${type}" maxlength="${max}" value="${html(fields[name] || '')}" ${name==='sessions'?'min="1" max="12" step="1"':''} ${required ? 'required' : ''}>`}`
  const feedbackField=(name:FeedbackField,label:string)=>field(name,label,feedbackLimits[name],false,true)+`<p class="coach-feedback-count" id="coach-feedback-${name}-count" data-coach-feedback-count="${name}">${writingCount(fields[name]||'',feedbackLimits[name])}</p>`
  const assignmentLimit=(name:AssignmentField)=>fields.planPace&&name==='instructions'?240:assignmentLimits[name]
  const assignmentField=(name:'instructions'|'evidence',label:string,required=false)=>field(name,label,assignmentLimit(name),required,true)+`<p class="coach-assignment-count" id="coach-assignment-${name}-count" data-coach-assignment-count="${name}">${writingCount(fields[name]||'',assignmentLimit(name))}</p>`
  const paintFeedback=()=>{
    if(view!=='review'||leaving)return
    for(const name of ['note','nextFocus'] as const){const input=dialog.querySelector<HTMLTextAreaElement>(`[name=${name}]`);if(input)fields[name]=input.value}
    const issue=feedbackIssue(fields)
    for(const name of ['note','nextFocus'] as const){
      const input=dialog.querySelector<HTMLTextAreaElement>(`[name=${name}]`),count=dialog.querySelector(`[data-coach-feedback-count=${name}]`),invalid=issue?.name===name&&notice===issue.message
      if(count)count.textContent=writingCount(fields[name]||'',feedbackLimits[name])
      if(input){input.setAttribute('aria-describedby',`coach-feedback-${name}-count${invalid?' coach-workspace-status':''}`);if(invalid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid')}
    }
  }
  const currentAssignmentIssue=()=>assignmentIssue(fields,dialog.querySelector<HTMLInputElement>('[data-coach-form] [name=dueDate]')?.validity.badInput)
  const paintAssignment=()=>{
    if(view!=='assign'||leaving)return
    for(const name of Object.keys(assignmentLimits) as AssignmentField[]){const input=dialog.querySelector<HTMLInputElement|HTMLTextAreaElement>(`[data-coach-form] [name=${name}]`);if(input)fields[name]=input.value}
    const issue=currentAssignmentIssue()
    for(const name of Object.keys(assignmentLimits) as AssignmentField[]){
      const input=dialog.querySelector<HTMLInputElement|HTMLTextAreaElement>(`[data-coach-form] [name=${name}]`),count=dialog.querySelector(`[data-coach-assignment-count=${name}]`),invalid=issue?.name===name&&notice===issue.message,description=[...(count?[`coach-assignment-${name}-count`]:[]),...(invalid?['coach-workspace-status']:[])].join(' ')
      if(count)count.textContent=writingCount(fields[name]||'',assignmentLimit(name))
      if(input){if(description)input.setAttribute('aria-describedby',description);else input.removeAttribute('aria-describedby');if(invalid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid')}
    }
    if(issue&&notice===issue.message){const input=dialog.querySelector(`[data-coach-form] [name=${issue.name}]`),status=dialog.querySelector('#coach-workspace-status');if(input&&status&&status.nextElementSibling!==input)input.before(status)}
  }
  const submit = (event: SubmitEvent) => {
    event.preventDefault(); if (!active() || busy) return
    const form=event.currentTarget;if(!(form instanceof HTMLFormElement)||!form.isConnected||!dialog.contains(form))return
    for(const control of form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name]'))fields[control.name]=control.value
    if(challengeDraft && fields.title?.trim() && !fields.title.startsWith('Challenge · '))fields.title='Challenge · '+fields.title.trim()
    previewDraft((event.submitter as HTMLButtonElement|null)?.dataset.status)
  }
  function previewDraft(statusChoice?:string) {
    rememberFeedback()
    const s = snapshot?.detail?.student, a = snapshot?.detail?.assignments.find(a => a.id === assignmentId)
    try {
      if (view === 'add') draft = Object.freeze(readCoachCreate({kind: 'student', id: crypto.randomUUID(), name: fields.name || '', level: fields.level || '', notes: fields.notes || ''}))
      else if (view === 'assign' && s) draft = Object.freeze(readCoachCreate({kind: 'assignment', id: crypto.randomUUID(), student: s.id, expectedUpdatedAt: s.updatedAt, title: fields.title || '', focus: fields.focus || '', dueDate: fields.dueDate || null, instructions: fields.instructions || '', evidence: fields.evidence || '', status: statusChoice === 'draft' ? 'draft' : 'assigned',
        ...(fields.assessmentDrill?{assessmentDrill:fields.assessmentDrill}:{}),
        ...(fields.planPace?{tiqGrowth:practiceFocusBlock(fields)}:{})}))
      else if (view === 'review' && s && a) draft = Object.freeze(readCoachReview({id: a.id, student: s.id, expectedUpdatedAt: a.updatedAt, note: fields.note || '', nextFocus: fields.nextFocus || '', ...(s.linked&&s.status!=='paused'&&(fields.medal||getCoachAssignmentReview(a.assignment)?.medal)?{medal:fields.medal||null}:{})}))
      else if(view==='edit-student'&&s){if(fields.identity==='__custom__'&&!fields.customIdentity?.trim())throw Error('Name the custom identity');draft=Object.freeze(readCoachEdit({kind:'edit-student',id:s.id,expectedUpdatedAt:s.updatedAt,name:fields.name||'',level:fields.level||'',notes:fields.notes||'',status:fields.status||s.status,identity:fields.identity==='__custom__'?fields.customIdentity||'':fields.identity||'',email:fields.email||'',phone:fields.phone||'',contactPreference:fields.contactPreference||'in_app'}))}
      else if(view==='edit-assignment'&&s&&a){
        const block=coachPracticeBlock(a)
        if(block){
          if(!editableCoachPracticeBlock(a,s))throw Error('Refresh this practice block before editing it.')
          const next=readPracticeBlock({...block,target:fields.instructions||'',sessions:Number(fields.sessions),reviewDate:fields.dueDate||''}),issue=practiceDateIssue(next)
          if(issue){draft=null;practiceDateError=issue;practiceFocus='dueDate';notice='';render();restoreEditingFocus();return}
          practiceDateError=''
          draft=Object.freeze(readCoachEdit({kind:'edit-assignment',id:a.id,student:s.id,expectedUpdatedAt:a.updatedAt,title:a.title,focus:a.focus,dueDate:next.reviewDate,instructions:next.target,evidence:fields.evidence||'',status:'assigned',tiqGrowth:next}))
        }else{
          publishingDraft=a.status==='draft'&&statusChoice==='assigned'
          if(publishingDraft){
            draft=coachDraftPublishIntent({...a,title:fields.title||'',focus:fields.focus||'',dueDate:fields.dueDate||null,assignment:{...a.assignment,detail:fields.instructions||'',expectedEvidence:fields.evidence||''}},s)
            if(!draft)throw Error('Refresh this practice before assigning it.')
          }else draft=Object.freeze(readCoachEdit({kind:'edit-assignment',id:a.id,student:s.id,expectedUpdatedAt:a.updatedAt,title:fields.title||'',focus:fields.focus||'',dueDate:fields.dueDate||null,instructions:fields.instructions||'',evidence:fields.evidence||'',status:a.status}))
        }
      }
      else return
      formView = view; view = 'confirm'; notice = ''; render(); focus()
    } catch {
      if(view==='assign'){
        if(!dialog.querySelector('[data-coach-form]'))render()
        const issue=currentAssignmentIssue()
        notice=issue?.message||'Refresh this player’s work before reviewing practice.'
        const status=dialog.querySelector<HTMLElement>('#coach-workspace-status')
        if(status)status.textContent=notice
        paintAssignment()
        const target=dialog.querySelector<HTMLElement>(`[data-coach-form] [name=${issue?.name??'title'}]`)
        target?.focus();target?.scrollIntoView({block:'center'})
        return
      }
      if(view==='review'){
        const issue=feedbackIssue(fields)
        notice=issue?.message||'Refresh this player’s work before reviewing feedback.'
        const status=dialog.querySelector<HTMLElement>('#coach-workspace-status')
        if(status)status.textContent=notice
        paintFeedback()
        const target=dialog.querySelector<HTMLTextAreaElement>(`[name=${issue?.name??'note'}]`)
        target?.focus();target?.scrollIntoView({block:'center'})
        return
      }
      notice = view==='edit-assignment'&&a&&coachPracticeBlock(a)?'Check your practice target, count and review date.':'Complete the required fields and check your due date.'; render(); dialog.querySelector<HTMLElement>('[role="status"]')?.focus()
    }
  }
  const write = async (lookup: boolean) => {
    if (!draft || busy || !active() || (!lookup && (uncertain || conflict))) return
    if(!lookup&&!attempted&&'kind' in draft&&draft.kind==='edit-assignment'&&draft.tiqGrowth){const issue=practiceDateIssue(draft.tiqGrowth);if(issue){draft=null;practiceDateError=issue;practiceFocus='dueDate';view='edit-assignment';notice='';render();restoreEditingFocus();return}}
    const pending = draft,wasPublishingDraft=publishingDraft; busy = true; if (!lookup) {attempted = true; uncertain = true}; notice = lookup ? 'Checking saved work…' : 'Saving your Coach update…'; render()
    try {
      const result = await saveCoachWorkspace(client, owner, active, pending, lookup, send)
      if (!active()) return
      if (result.confirmed) {const practiceUpdate='kind' in pending&&pending.kind==='edit-assignment'&&Boolean(pending.tiqGrowth);snapshot = result.snapshot; if(snapshot.studio&&snapshot.detail?.student.status!=='paused')rememberStudioShortcut(owner,true); if (selected !== snapshot.detail!.student.id) practiceFilter = emptyCoachPracticeFilter(); selected = snapshot.detail!.student.id; clearDraft(); followUpSourceId = 'kind' in pending ? '' : pending.id; savedPracticeId='kind' in pending&&(pending.kind==='assignment'||wasPublishingDraft)?pending.id:'';view = practiceUpdate?'assignment':'student'; notice = practiceUpdate?'Practice block updated. Saved player plans and logs stay unchanged.':'Saved to your Coach workspace.'}
      else {snapshot = result.snapshot; uncertain = false;conflict=conflict||!result.retryable; notice = conflict ? 'The saved record differs. Discard these edits and refresh before making another change.' : 'This exact update was not found. You can retry the same update or discard it and refresh.'}
    } catch (error) {
      if (!active()) return
      if (error instanceof CoachWorkspaceError && (error.status === 401 || error.status === 402 || error.status === 403)) {snapshot = null; draft = null; fields = {}; followUpSourceId = ''; savedPracticeId=''; publishingDraft=false; feedbackPlace=null; view = 'students'; selected = ''; notice = error.message}
      else if (lookup && error instanceof CoachWorkspaceError && error.status === 404 && 'kind' in pending && pending.kind === 'student') {uncertain = false; notice = 'This student record was not found. You can retry this same record.'}
      else {if (error instanceof CoachWorkspaceError && error.status === 409) conflict = true; notice = error instanceof CoachWorkspaceError ? error.message : 'Save not confirmed. Check saved work before retrying.'}
    } finally {if (active()) {busy = false; render(); focus(); restoreRosterPosition()}}
  }
  const back = () => {
    if(!active())return false
    if(families){families();return true}
    if (recognition?.isOpen()) return recognition.back()
    if (invitations?.isOpen()) {invitations.back(); return true}
    if (assessments?.isOpen()) {assessments.back(); return true}
    if (busy) return true
    if (leaving) {leaving = false; leaveAction = null; render(); restoreEditingFocus(); return true}
    if (isEditing()) {requestLeave(() => {clearDraft(); if (snapshot) {view = selected ? 'student' : 'students'; render(); focus()} else void load(selected)}, true); return true}
    if (view === 'assignment') {view = 'student'; render(); const row = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-coach-assignment]')).find(button => button.dataset.coachAssignment === assignmentId); if (row) row.focus(); else focus(); return true}
    if (selected) {clearDraft(); void load(''); return true}
    requestLeave(); return true
  }
  const render = () => {
    if (!active()) return
    const detail = snapshot?.detail, s = detail?.student, a = detail?.assignments.find(a => a.id === assignmentId)
    if(detail?.assignments.some(row=>row.status==='assigned'||row.status==='completed'))firstWeek.reach(owner,'coach','student','assignment')
    else if(s||snapshot?.students.length)firstWeek.reach(owner,'coach','student')
    const block=a?coachPracticeBlock(a):null,editableBlock=a&&s?editableCoachPracticeBlock(a,s):null,hasBlock=Boolean(a&&Object.hasOwn(a.assignment,'tiqGrowth'))
    const followUp = detail?.assignments.find(assignment => assignment.id === followUpSourceId)
    const savedPractice=view==='student'?detail?.assignments.find(assignment=>assignment.id===savedPracticeId):undefined
    const practiceReceipt=savedPractice&&s?coachPracticeSavedHtml(savedPractice,s,notice):''
    const savedFeedback=view==='student'&&followUp&&getCoachAssignmentReview(followUp.assignment)&&notice==='Saved to your Coach workspace.'?followUp:null
    const waiting=savedFeedback?coachReviewQueue(detail!.assignments).length:0
    const reviewingFeedback=view==='review'&&Boolean(a&&s)&&!leaving
    const writingAssignment=view==='assign'&&Boolean(s)&&!leaving
    const feedbackStatus=view==='review'||view==='confirm'&&draft&&!('kind' in draft)
    const assignmentStatus=view==='assign'||view==='confirm'&&draft&&'kind' in draft&&(draft.kind==='assignment'||publishingDraft)
    const status=`<p id="coach-workspace-status" role="status" tabindex="-1"${savedFeedback?' class="coach-feedback-saved" data-coach-feedback-saved':feedbackStatus?' class="coach-feedback-status"':assignmentStatus?' class="coach-assignment-status"':''}>${html(notice)}${savedFeedback?`<strong>Feedback for ${html(savedFeedback.title)}</strong><span>${waiting?`${waiting} ${waiting===1?'check-in in this list still needs':'check-ins in this list still need'} feedback.`:'No more check-ins awaiting feedback in this list.'}</span>`:''}</p>`
    const receipt=practiceReceipt||(savedFeedback?status:'')
    const heading = leaving ? 'Leave these edits?' : view === 'students' ? 'Your students' : view === 'student' ? s?.name || 'Student' : view === 'assignment' ? 'Assignment' : view === 'add' ? 'Add a student' : view === 'assign' ? 'Assign practice' : view==='edit-student'?'Edit student':view==='edit-assignment'?(block?'Edit practice block':'Edit assignment'):view === 'review' ? 'Review check-in' : publishingDraft?'Review draft':draft&&!('kind' in draft)?'Confirm feedback':draft&&'kind' in draft&&draft.kind==='edit-assignment'&&draft.tiqGrowth?'Review practice changes':draft&&'kind' in draft&&draft.kind==='assignment'&&draft.assessmentDrill&&!draft.tiqGrowth&&draft.status==='assigned'?'Review practice':'Confirm Coach update'
    let content = ''
    if (leaving) content = `<p>${attempted ? 'The update may already be saved. Check saved work before sending it again.' : 'Your unsaved edits will be discarded.'}</p><button type="button" data-coach-keep>Keep editing</button><button type="button" class="secondary" data-coach-discard>Discard edits</button>`
    else if (view === 'confirm' && draft) {
      content = (publishingDraft&&s?`<section class="coach-review-context" aria-label="Practice for"><small class="stat-eyebrow">Practice for</small><h3>${html(s.name)}</h3></section>`:!('kind' in draft) && s && a ? coachReviewContextHtml(s.name, a) + coachFeedbackReferenceHtml(a) : 'kind' in draft&&draft.kind==='assignment'&&s?coachFollowUpReferenceHtml(followUp,s.name):'') + confirmationHtml(draft, {linked: Boolean(s?.linked), recipient:'kind' in draft&&draft.kind==='assignment'&&draft.student===s?.id?s.name:undefined, publishingDraft, busy, attempted, uncertain, conflict})
    } else if (view==='add' && snapshot?.studio) content=`<form data-coach-form class="studio-add">
      <p>Add a name to get started. Your coaching notes stay private.</p>
      ${field('name','Player name',150,true)}
      <details><summary>Level and private notes</summary>${field('level','Tennis level',80)}${field('notes','Private coaching notes',2000,false,true)}</details>
      <button type="submit">Review student record</button></form>`
    else if (view === 'add') content = `<p>Add a student to your private coach roster. Connecting their app account is a separate invitation step.</p><form data-coach-form>${field('name', 'Player name', 150, true)}${field('level', 'Tennis level', 80)}${field('notes', 'Private coaching notes', 2000, false, true)}<button type="submit">Review student record</button></form>`
    else if (view === 'assign' && s) content = `${coachFollowUpReferenceHtml(followUp,s.name)}<p>${followUp ? 'Adjust the practice and proof, then review it.' : `Plan the next rep for ${html(s.name)}.`}</p>
      ${fields.assessmentDrill?`<p>Linked drill · ${tiqSkills.find(skill=>skill.id===fields.assessmentDrill)?.drill.title}</p>`:''}
      ${fields.planPace?`<p>${fields.planPace} practice day${fields.planPace==='1'?'':'s'} a week · Four weeks and a retest</p>`:''}
      ${status}<form data-coach-form>${field('title', 'Assignment title', assignmentLimits.title, true)}${field('focus', 'Tennis focus', assignmentLimits.focus)}${field('dueDate', fields.planPace?'Review date':'Due date (optional)', assignmentLimits.dueDate, !!fields.planPace, false, 'date')}${assignmentField('instructions','What to practise',true)}${assignmentField('evidence','Proof to bring back')}<button type="submit" data-review-practice data-status="assigned">Review assignment</button>${fields.assessmentDrill?'':'<button type="submit" class="secondary" data-status="draft">Review as draft</button>'}</form>`
    else if(view==='edit-student'&&s)content=`<form data-coach-form>${field('name','Player name',300,true)}${field('level','Tennis level',160)}${field('notes','Private coaching notes',8000,false,true)}<label for="coach-identity">Development identity</label><select id="coach-identity" name="identity"><option value="">Choose a development identity</option>${PLAYER_DEVELOPMENT_IDENTITIES.map(i=>'<option value="'+i.slug+'" '+(fields.identity===i.slug?'selected':'')+'>'+html(i.title)+'</option>').join('')}<option value="__custom__" ${fields.identity==='__custom__'?'selected':''}>Custom identity</option></select>${fields.identity==='__custom__'?field('customIdentity','Custom development identity',240,true):''}${field('email','Contact email',320,false,false,'email')}${field('phone','Contact phone',80,false,false,'tel')}<label for="coach-contactPreference">Contact preference</label><select id="coach-contactPreference" name="contactPreference">${[['in_app','In app'],['text','Text'],['both','In app and text']].map(([id,label])=>'<option value="'+id+'" '+(fields.contactPreference===id?'selected':'')+'>'+label+'</option>').join('')}</select><label for="coach-status">Student status</label><select id="coach-status" name="status">${['active','needs_assignment','review_notes','paused'].map(status=>'<option value="'+status+'" '+((fields.status||s.status)===status?'selected':'')+'>'+statusLabel(status)+'</option>').join('')}</select><button type="submit">Review student changes</button></form>`
    else if(view==='edit-assignment'&&a&&block)content=`<p><strong>${html(tiqSkills.find(skill=>skill.id===block.skill)!.skill)}</strong> · ${html(a.title)}</p><p>Update the shared target, practice count and review date. Saved player plans and logs stay unchanged.</p><form data-coach-form data-coach-practice-edit>${field('instructions','Measurable target',240,true,true)}${field('sessions','Practices',2,true,false,'number')}${field('dueDate','Review date',10,true,false,'date')}<p id="coach-practice-edit-date-error" role="alert" ${practiceDateError?'':'hidden'}>${html(practiceDateError)}</p><button type="submit">Review practice changes</button></form>`
    else if(view==='edit-assignment'&&a)content=`<p>${html(statusLabel(a.status))} practice</p><form data-coach-form>${field('title','Assignment title',300,true)}${field('focus','Tennis focus',1000)}${field('dueDate','Due date (optional)',10,false,false,'date')}${field('instructions','What to practise',8000,false,true)}${field('evidence','Proof to bring back',2000,false,true)}<button type="submit">Review assignment changes</button>${a.status==='draft'&&s&&coachDraftPublishIntent(a,s)?'<button type="submit" class="secondary" data-status="assigned">Review and assign practice</button>':''}</form>`
    else if (view === 'review' && a && s) content = `${coachReviewContextHtml(s.name, a)}${coachAssignmentHtml(a, {review: true})}<p id="coach-feedback-guidance">Add feedback, a next focus, or both. Review before sharing with ${html(s.name)}.</p>${status}<form data-coach-form aria-describedby="coach-feedback-guidance">${feedbackField('note','Your feedback')}${feedbackField('nextFocus','Next tennis focus')}${s.linked&&s.status!=='paused'?coachMedalPicker(fields.medal):''}<button type="submit">Review feedback</button></form>`
    else if (view === 'assignment' && a) content = coachAssignmentHtml(a) + (s?.linked&&s.status!=='paused'&&a.status==='completed'&&getPlayerAssignmentCheckIn(a.assignment)?'<button type="button" data-challenge-recognize>Recognize in private chat</button>':'') + (s&&coachDraftPublishIntent(a,s)?'<button type="button" data-coach-publish-draft>Review and assign practice</button>':'') + (a.status!=='archived'?'<button type="button" class="secondary" data-coach-archive>Archive assignment</button>':'') + (!hasBlock?'<button type="button" class="secondary" data-coach-edit-assignment>Edit assignment</button>':editableBlock?'<button type="button" class="secondary" data-coach-edit-assignment>Edit practice block</button>':`<p>${!block?'Refresh this assignment to check its practice details.':s&&(!s.linked||s.status==='paused')?'Resume the player’s coaching connection to edit this block.':'Recorded work stays unchanged. Plan a new block in Player & coach view.'}</p>`) + (a.status === 'completed' && getPlayerAssignmentCheckIn(a.assignment) ? `<button type="button" data-coach-review>${getCoachAssignmentReview(a.assignment) ? 'Update feedback' : 'Review player check-in'}</button>` : '') + (coachFollowUpFields(a) ? `<button type="button" class="secondary" data-coach-follow-up="${html(a.id)}" ${s?.status === 'paused' ? 'disabled' : ''}>Plan follow-up</button>` : '')
    else if (s) content = `<p class="coach-student-meta">${html([s.level,snapshot?.studio&&!s.linked?'':PLAYER_DEVELOPMENT_IDENTITIES.find(i=>i.slug===s.identity)?.title||s.identity, statusLabel(s.status)].filter(Boolean).join(' · '))}</p>${snapshot?.studio&&!s.linked?'':'<p class="coach-connection">'+(s.linked ? 'Connected to a player account' : 'Roster only · an accepted coach invitation is needed before work appears in the player’s app.')+'</p>'}
      ${coachReviewQueueHtml(detail!.assignments, detail!.moreAssignments)}
      ${snapshot?.studio&&detail?studioNext(detail,!!quickEntry):''}
      ${coachFollowUpHtml(followUp ?? (detail!.moreAssignments || s.status === 'paused' ? undefined : suggestedFollowUp(detail!.assignments)), s.status === 'paused')}
      ${s.notes ? `<details><summary>Private coaching notes</summary><p class="coach-written">${html(s.notes)}</p></details>` : ''}<div class="coach-student-actions"><button type="button" class="secondary" data-coach-edit-student>Edit student</button><button type="button" data-coach-assign ${snapshot?.studio?'class="secondary"':''} ${s.status === 'paused' ? 'disabled' : ''}>${snapshot?.studio?'Create custom practice':'Assign practice'}</button></div>${s.status === 'paused' ? '<p>This connection is paused. Use Edit student to resume it before assigning work.</p>' : ''}${s.linked&&s.status!=='paused'?(s.status==='active'&&snapshot?.studio?.plan!=='free'?developmentPicker():'')+matchFocusPicker()+challengePicker(s.name,detail!.assignments,detail!.moreAssignments):''}<div data-coach-practice-tracker></div>`
    else if (snapshot) content = snapshot.studio?.plan==='free' ? '' : `${snapshot.studio?'':`<p class="coach-count">${snapshot.students.length}${snapshot.moreStudents ? '+' : ''} player${snapshot.students.length === 1 && !snapshot.moreStudents ? '' : 's'} shown · ${snapshot.students.filter(s => s.linked).length} connected</p><button type="button" data-coach-add>Add a student</button>`}<div class="coach-record-list">${snapshot.students.map((s, i) => `<button type="button" class="secondary coach-record" data-coach-student="${i}"><span class="coach-avatar" aria-hidden="true">${html(s.name.trim().slice(0, 1).toUpperCase())}</span><span><strong>${html(s.name)}</strong><small>${html([s.level, statusLabel(s.status), s.linked ? 'Connected' : 'Roster only'].filter(Boolean).join(' · '))}</small></span><span aria-hidden="true">›</span></button>`).join('') || (rosterFilter.q || rosterFilter.status !== 'all' || rosterFilter.connection !== 'all' ? '<p>No players match these filters. Try another name or clear the filters.</p>' : snapshot.studio?'':'<p>No students are saved to your Coach account yet. Add a roster record to start planning.</p>')}</div>${snapshot.moreStudents ? '<p>Showing the first 100 matching players. Search by name or narrow the filters to find another player.</p>' : ''}`
    const filtered=!!rosterFilter.q||rosterFilter.status!=='all'||rosterFilter.connection!=='all'
    if (view === 'students' && !leaving && snapshot && snapshot.studio?.plan!=='free' && (!snapshot.studio||filtered||snapshot.students.length)) content = `<form class="coach-roster-filter" data-coach-roster role="search" aria-label="Find a player">
      <label for="coach-roster-q">Search players</label><input id="coach-roster-q" type="search" name="q" maxlength="100" value="${html(rosterDraft.q)}" placeholder="Player name" ${busy ? 'disabled' : ''}>
      <div class="coach-roster-options"><div><label for="coach-roster-status">Status</label><select id="coach-roster-status" name="status" ${busy ? 'disabled' : ''}>${coachRosterStatuses.map(status => `<option value="${status}" ${rosterDraft.status === status ? 'selected' : ''}>${status === 'all' ? 'All statuses' : html(statusLabel(status))}</option>`).join('')}</select></div>
      <div><label for="coach-roster-connection">Connection</label><select id="coach-roster-connection" name="connection" ${busy ? 'disabled' : ''}>${coachRosterConnections.map(connection => `<option value="${connection}" ${rosterDraft.connection === connection ? 'selected' : ''}>${({all: 'All players', connected: 'Connected', roster: 'Roster only'})[connection]}</option>`).join('')}</select></div></div>
      <div class="coach-roster-actions"><button type="submit" class="secondary" ${busy ? 'disabled' : ''}>Find players</button><button type="button" class="secondary" data-coach-roster-clear ${busy ? 'disabled' : ''}>Clear filters</button></div>
      <small>Search and filters cover your whole roster. Private connections require two adults. Roster-only players receive no messages.</small></form>` + content
    if(view==='students'&&!leaving&&snapshot)content=studioRoster(snapshot,filtered)+directoryEntry(owner)+content
    dialog.classList.toggle('studio-ready',!!snapshot?.studio)
    dialog.setAttribute('aria-busy',String(busy))
    if(busy&&!snapshot)content='<div class="studio-loading" aria-hidden="true"><i></i><i></i><i></i></div>'
    dialog.innerHTML = `<header class="coach-workspace-header"><small>${snapshot?.studio?'Coach Studio':'Coach workspace'}</small><h2 tabindex="-1">${html(heading)}</h2><button type="button" class="secondary" data-coach-close ${busy ? 'disabled' : ''} aria-label="Close Coach workspace">Close</button></header>${receipt}${content}${receipt||reviewingFeedback||writingAssignment?'':status}${!leaving && !isEditing() ? `<div class="coach-footer"><button type="button" class="secondary" data-coach-refresh ${busy ? 'disabled' : ''}>Refresh records</button>${view !== 'students' || selected ? `<button type="button" class="secondary" data-coach-back ${busy ? 'disabled' : ''}>${view === 'assignment' ? 'Back to student' : 'All students'}</button>` : ''}</div>` : !leaving ? `<button type="button" class="secondary" data-coach-back ${busy ? 'disabled' : ''}>Back</button>` : ''}`
    const bind=(selector:string,action:()=>void)=>{
      const button=dialog.querySelector<HTMLButtonElement>(selector)
      button?.addEventListener('click',()=>{if(active()&&dialog.open&&!busy&&button.isConnected&&dialog.contains(button))action()})
    }
    bind('[data-coach-families]',()=>{
      const button=dialog.querySelector<HTMLButtonElement>('[data-coach-families]')
      if(!button||families||!directoryEntry(owner))return
      families=openFamily(client,owner,active,button,'',undefined,{closed:()=>{families=undefined}})
    })
    bind('[data-challenge-list]',()=>{
      if(view!=='student'||!s?.linked||s.status==='paused')return
      practiceFilter={q:'',status:'challenge'}
      render()
      const results=dialog.querySelector<HTMLElement>('[data-practice-results]')
      const target=results?.querySelector('button')??dialog.querySelector<HTMLElement>('#coach-practice-status')
      target?.focus({preventScroll:true})
      target?.scrollIntoView({block:'center'})
    })
    const focusSkill=dialog.querySelector<HTMLSelectElement>('[data-focus-skill]')
    const focusPace=dialog.querySelector<HTMLSelectElement>('[data-focus-pace]')
    if(focusSkill&&focusPace){
      const preset=()=>practiceFocusFields(focusSkill.value,Number(focusPace.value))
      const preview=()=>{
        const fields=preset()
        if(fields)dialog.querySelector('[data-focus-preview]')!.innerHTML=`<strong>${html(fields.focus)}</strong>${html(fields.instructions)}<p>Review · ${html(formatCalendarDay(fields.dueDate))}</p>`
      }
      focusSkill.onchange=focusPace.onchange=preview
      preview()
      bind('[data-build-focus]',()=>{
        const fields=preset()
        if(fields&&focusSkill.isConnected&&view==='student'&&s?.linked&&s.status==='active')begin('assign',undefined,fields)
      })
    }
    const matchSkill=dialog.querySelector<HTMLSelectElement>('[data-match-skill]')
    if(matchSkill){
      const preview=()=>{
        const skill=tiqSkills.find(row=>row.id===matchSkill.value)!
        dialog.querySelector('[data-match-target]')!.innerHTML=`<strong>${skill.drill.title}</strong>${skill.target}`
      }
      matchSkill.onchange=preview
      preview()
      bind('[data-build-match]',()=>{
        if(!matchSkill.isConnected||view!=='student'||!s?.linked||s.status==='paused')return
        const preset=matchFocusFields(matchSkill.value)
        if(preset)begin('assign',undefined,preset)
      })
    }
    bind('[data-challenge-build]',()=>{
      if(view!=='student'||!s?.linked||s.status==='paused')return
      const preset=challengeFields(Number(dialog.querySelector<HTMLSelectElement>('[data-challenge-drill]')?.value),Number(dialog.querySelector<HTMLSelectElement>('[data-challenge-target]')?.value))
      if(preset)begin('assign',undefined,preset)
    })
    bind('[data-challenge-recognize]',()=>{
      if(!s?.linked||s.status==='paused'||!a||a.studentLinkId!==s.id||a.status!=='completed'||!getPlayerAssignmentCheckIn(a.assignment)||recognition?.isOpen())return
      recognition=openCoachMessages(client,owner,active,dialog.querySelector<HTMLElement>('[data-challenge-recognize]')!,send,s.id,()=>{recognition=null},undefined,
        'Nice work checking in on “'+a.title+'”! What helped you most on court?')
    })
    bind('[data-coach-close]',()=>requestLeave())
    bind('[data-studio-pro]',()=>{if(openPlan){dispose();openPlan()}else notice='Open Account to review Pro.'})
    if(!openPlan)dialog.querySelector('[data-studio-pro]')?.replaceWith('Review Pro in Account.')
    const picker=dialog.querySelector<HTMLSelectElement>('#studio-drill')
    if(picker){
      picker.onchange=()=>{
        const skill=tiqSkills.find(item=>item.id===picker.value)
        const target=dialog.querySelector('[data-studio-target]')
        if(skill&&target)target.textContent=skill.target
      }
      bind('[data-studio-drill]',()=>{
        const skill=tiqSkills.find(item=>item.id===picker.value)
        if(!skill||!s||s.status==='paused'||view!=='student')return
        begin('assign',undefined,{title:skill.drill.title,focus:skill.skill,instructions:skill.target,
          evidence:'Share your result and one thing to work on next.',quickDrill:'1',...(s.linked?{assessmentDrill:skill.id}:{})})
      })
    }
    if(view==='students'&&!leaving&&snapshot&&snapshot.studio?.plan!=='free'&&(!snapshot.studio||snapshot.students.length||filtered)){
      const host=document.createElement('div');host.dataset.growthAttentionHost=''
      ;(dialog.querySelector('.studio-roster')??dialog.querySelector('.coach-lanes')??dialog.querySelector('.coach-workspace-header'))?.after(host)
      paintGrowthOverview()
    }
    bind('[data-coach-back]',()=>{back()})
    bind('[data-coach-refresh]',()=>{void load(selected)})
    bind('[data-coach-publish-draft]',()=>{
      if(leaving||view!=='assignment'||!a||!s||snapshot?.detail!==detail)return
      const intent=coachDraftPublishIntent(a,s)
      if(!intent)return
      clearDraft();assignmentId=a.id;draft=intent;publishingDraft=true;formView='edit-assignment';view='confirm'
      fields={title:intent.title,focus:intent.focus,dueDate:intent.dueDate??'',instructions:intent.instructions,evidence:intent.evidence}
      render();focus()
    })
    bind('[data-coach-open-saved]',()=>{
      if(view!=='student'||!savedPractice||savedPractice.id!==savedPracticeId||snapshot?.detail!==detail)return
      assignmentId=savedPractice.id;notice='';view='assignment';render();dialog.scrollTop=0;focus()
    })
    const rosterForm = dialog.querySelector<HTMLFormElement>('[data-coach-roster]')
    rosterForm?.addEventListener('input', () => {rosterDraft = readCoachRosterFilter(new URLSearchParams(Array.from(new FormData(rosterForm), ([key,value]) => [key,String(value)])))})
    rosterForm?.addEventListener('submit', event => {event.preventDefault(); if (!active() || busy) return; rosterFilter = {...rosterDraft}; void load('')})
    dialog.querySelector('[data-coach-roster-clear]')?.addEventListener('click', () => {if (!active() || busy) return; rosterFilter = emptyCoachRosterFilter(); rosterDraft = emptyCoachRosterFilter(); void load('')})
    dialog.querySelector('[data-coach-add]')?.addEventListener('click', () => begin('add'))
    dialog.querySelector('[data-coach-assign]')?.addEventListener('click', () => begin('assign'))
    dialog.querySelector('[data-coach-archive]')?.addEventListener('click',()=>{if(a&&s){draft=readCoachEdit({kind:'edit-assignment',id:a.id,student:s.id,expectedUpdatedAt:a.updatedAt,title:a.title,focus:a.focus,dueDate:a.dueDate,instructions:typeof a.assignment.detail==='string'?a.assignment.detail:'',evidence:typeof a.assignment.expectedEvidence==='string'?a.assignment.expectedEvidence:'',status:'archived'});formView='assignment';view='confirm';render();focus()}})
    dialog.querySelector('[data-coach-review]')?.addEventListener('click', () => {if (a) begin('review', a)})
    dialog.querySelectorAll<HTMLButtonElement>('[data-coach-follow-up]').forEach(button => {button.onclick = () => {
      if (busy || !active() || !s || s.status === 'paused'||leaving||!['student','assignment'].includes(view)||!button.isConnected||!dialog.contains(button)) return
      const source = detail?.assignments.find(assignment => assignment.id === button.dataset.coachFollowUp)
      if (source && coachFollowUpFields(source)) begin('assign', source)
    }})
    const followUpReference=dialog.querySelector<HTMLDetailsElement>('[data-coach-follow-up-reference]')
    if(followUpReference&&followUp){
      followUpReference.open=followUpReferenceOpen
      followUpReference.ontoggle=()=>{if(active()&&followUpReference.isConnected&&followUpSourceId===followUp.id)followUpReferenceOpen=followUpReference.open}
    }
    dialog.querySelectorAll<HTMLButtonElement>('[data-coach-review-next]').forEach(action => action.addEventListener('click', event => {
      const button=event.currentTarget as HTMLButtonElement
      if (busy || !active() || leaving || view!=='student' || !button.isConnected || !dialog.contains(button) || snapshot?.detail!==detail) return
      const id = button.dataset.coachReviewNext
      const next = detail && coachReviewQueue(detail.assignments).find(assignment => assignment.id === id)
      if (next) begin('review', next)
    }))
    dialog.querySelector('[data-coach-edit-student]')?.addEventListener('click',()=>begin('edit-student'))
    const editAssignment=dialog.querySelector<HTMLButtonElement>('[data-coach-edit-assignment]')
    editAssignment?.addEventListener('click',()=>{if(!editAssignment.isConnected||!active()||busy||leaving||view!=='assignment'||!a||!s||snapshot?.detail?.student!==s||snapshot.detail.assignments.find(row=>row.id===a.id)!==a||hasBlock&&!editableCoachPracticeBlock(a,s))return;begin('edit-assignment',a)})
    if (view === 'student' && s) {
      const tracker = dialog.querySelector<HTMLElement>('[data-coach-practice-tracker]')
      if (tracker && detail && (!snapshot?.studio || detail.assignments.length || detail.moreAssignments)) mountCoachPracticeTracker(tracker, detail.assignments, detail.moreAssignments, practiceFilter,
        () => active() && !busy && view === 'student' && selected === s.id && snapshot?.detail?.student.id === s.id,
        filter => {practiceFilter = filter}, id => {
          if (!snapshot?.detail?.assignments.some(assignment => assignment.id === id)) return
          assignmentId = id; view = 'assignment'; render(); focus()
        })
      const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary'; button.textContent = 'Student invitations'; button.dataset.coachInvites = ''
      const start=dialog.querySelector<HTMLButtonElement>('[data-studio-invite]')
      if(start){start.replaceWith(button);button.className='';button.textContent='Invite student'}
      else dialog.querySelector('[data-coach-assign]')?.after(button)
      button.onclick = () => {if (!busy && !invitations?.isOpen()) invitations = openCoachInvitations(client, owner, s.id, active, button, send)}
      if (s.linked && s.status !== 'paused') {
        const assess = document.createElement('button')
        assess.type = 'button'; assess.className = 'secondary'; assess.textContent = 'Coach assessments'; assess.dataset.coachAssessments = ''
        const actions=dialog.querySelector('.coach-student-actions')
        const edit=actions?.querySelector('[data-coach-edit-student]')
        if(snapshot?.studio && actions && edit){
          const manage=document.createElement('details')
          manage.className='studio-manage'
          manage.innerHTML='<summary>Manage student</summary>'
          manage.append(edit,button)
          actions.append(assess)
          actions.after(manage)
        }else button.after(assess)
        assess.onclick = () => {
          if (busy || assessments?.isOpen()) return
          assessments = openCoachAssessments(client, owner, active, {trigger: assess, student: s,
            assignmentIds: detail?.assignments.map(assignment => assignment.id),
            onDrillAssigned: updated => {
              snapshot = updated
              render()
              dialog.querySelector<HTMLButtonElement>('[data-coach-assessments]')?.focus({preventScroll: true})
            },
          }, send)
        }
      }
    }
    dialog.querySelectorAll<HTMLButtonElement>('[data-coach-student]').forEach(b => {b.onclick = () => {const s = snapshot?.students[Number(b.dataset.coachStudent)]; if (s) {rosterPosition={top:dialog.scrollTop,id:s.id};void load(s.id)}}})
    dialog.querySelector<HTMLFormElement>('[data-coach-form]')?.addEventListener('submit', submit)
    dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement|HTMLSelectElement>('[data-coach-form] [name]').forEach(el => {
      el.onfocus=()=>{if(active()&&el.isConnected&&el.closest('[data-coach-practice-edit]'))practiceFocus=el.name;if(el instanceof HTMLTextAreaElement)rememberFeedbackField(el)}
      if(el instanceof HTMLTextAreaElement){el.addEventListener('select',()=>rememberFeedbackField(el));el.addEventListener('blur',()=>rememberFeedbackField(el))}
      const capture=()=>{if(!active()||busy||leaving||!el.isConnected||!dialog.contains(el))return;fields[el.name]=el.value;if(el.name==='medal'){const preview=dialog.querySelector('[data-medal-preview]');if(preview)preview.innerHTML=coachMedalHtml(el.value)}if(view==='review'||view==='assign'){notice='';const status=dialog.querySelector<HTMLElement>('#coach-workspace-status');if(status)status.textContent='';if(view==='review')paintFeedback();else paintAssignment()}if(el.name==='dueDate'&&practiceDateError){practiceDateError='';showPracticeDateError()}if(el.name==='identity'){render();dialog.querySelector<HTMLElement>('[name=customIdentity]')?.focus({preventScroll:true})}}
      el.oninput=capture;el.onchange=capture
    })
    showPracticeDateError()
    paintFeedback()
    paintAssignment()
    bind('[data-coach-save]',()=>{void write(false)})
    bind('[data-coach-check]',()=>{void write(true)})
    bind('[data-coach-edit]',()=>{if (!attempted&&view==='confirm'&&draft&&!leaving) {draft = null; view = formView; render(); restoreEditingFocus()}})
    bind('[data-coach-keep]',()=>{if(!leaving)return;leaving = false; leaveAction = null; render(); restoreEditingFocus()})
    bind('[data-coach-discard]',()=>{if(!leaving)return;const action = leaveAction; clearDraft(); action?.()})
  }
  dialog.oncancel = e => {e.preventDefault(); back()}
  dialog.onclose=dispose
  document.addEventListener('visibilitychange', visibility); document.body.append(dialog); render(); dialog.showModal()
  const request=initial?.practice, detail=request?.snapshot.detail
  if(request&&detail&&request.snapshot.owner===owner&&detail.student.id===initial?.student&&detail.student.linked&&detail.student.status!=='paused'){
    selected=detail.student.id
    snapshot=request.snapshot
    const existing=detail.assignments.find(a=>a.studentLinkId===selected&&a.status==='assigned'&&
      a.assignment.cardId===request.drill.skill.drill.id&&!a.assignment.levelUpPack&&!a.assignment.tactics&&!a.assignment.tacticsBoard)
    if(existing){
      assignmentId=existing.id; view='assignment'; notice='This drill is already assigned.'; render(); focus()
    }else begin('assign',undefined,requestedDrillFields(request.drill))
  }else void load(initial?.student,quickEntry)
  return {dispose, back, requestLeave, isOpen: () => !disposed}
}
