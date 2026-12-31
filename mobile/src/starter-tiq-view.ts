import { APP_STORY } from '../../lib/product-story'
import { formatCalendarDay } from '../../lib/calendar-date'
import {nativeActionIcon} from './native-action-icons'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readTiqAnswers, type TiqHistory, type TiqWrite} from '../../lib/tiq-self-assessment'
import { tiqSkillLevels } from '../../lib/tiq-assessment-skills'
import './player-details.css'
import { localCalendarDate } from './calendar-data'
import { html } from './match-details'
import type { ReviewCard as Scorecard } from './tiq-match-review'
import {openPerformance,type WeeklyPlanAction} from './tiq-performance-view'
import {weekActivity} from './tiq-week-report'
import {loadTiqAccount, writeTiqAccount, readPendingTiq, rememberPendingTiq, clearPendingTiq, TiqAccountError} from './tiq-account-data'
import type {DeviceAssessment} from './tiq-account-view'
import {
  legacyStarterResult, readStarterAnswers, starterQuestionGroups, starterResult, starterStorage,
  type StarterAnswers,
} from './starter-tiq'

const formatLabels = { singles: 'Singles', doubles: 'Doubles' } as const
const formats = ['singles', 'doubles'] as const

export function mountStarterTiq(
  host: HTMLElement, owner: string, current: () => boolean,
  openDrill: (id: string, trigger: HTMLButtonElement, pressure?:boolean,practiceCue?:string) => void,
  openMatchLog: () => void,
  openAssessments: (trigger: HTMLButtonElement, self?: StarterAnswers) => void,
  openProgress?: (trigger: HTMLButtonElement) => void,
  account?: {practiceForMatch?:import('./tiq-coach-loop').PracticeForMatch;upcoming?:()=>import('./calendar-data').CalendarOccurrence[];client: SupabaseClient; weekly?:WeeklyPlanAction; focusChanged?:()=>void; review?: (card:Scorecard,trigger:HTMLButtonElement,sessionId?:string)=>boolean; openPlan?: (trigger: HTMLElement) => void; openHistory: (trigger: HTMLElement, device: DeviceAssessment[], changed: (page: TiqHistory) => void, closed: () => void) => void
    ratingChanged?:(score:number|undefined,editing:boolean,focus?:{id:string;date:string},coaches?:TiqHistory['coaches'])=>void
    assignment?:(trigger:HTMLButtonElement,id:string)=>void;message?:(trigger:HTMLButtonElement,id:string,name:string,draft:string)=>void},
) {
  const storage = starterStorage(owner)
  const active = () => current() && host.isConnected
  const focus = (selector: string) => {
    const target = host.querySelector<HTMLElement>(selector)
    if (target?.id === 'starter-tiq-step') {
      target.focus({ preventScroll: true })
      // My Lab refreshes the cards above this form after a change of step.
      requestAnimationFrame(() => {
        if (active() && document.activeElement === target) {
          target.closest('.lab-starter-tiq')?.scrollIntoView({ block: 'start', behavior: 'instant' })
        }
      })
    } else target?.focus()
  }
  let saved: Awaited<ReturnType<typeof storage.read>> = { history: null, legacy: undefined }
  let step: number | null = null
  let draft: StarterAnswers = {}
  let initialDraft: StarterAnswers = {}
  let leaving = false
  let pendingLeave: (()=>void) | undefined
  let navigating = false
  let lastQuestion: keyof StarterAnswers | undefined
  let scoreHistory: readonly Scorecard[] = []
  let busy = false
  let deviceSaved: Awaited<ReturnType<typeof storage.read>> = saved
  let accountHistory: TiqHistory | null = null, accountSource = false, accountLoading = false, pendingChecked = false
  let accountNotice = '', editToAccount = false
  let pendingSave: Extract<TiqWrite, {kind: 'save'}> | null = null

  const rememberQuestion = (event: Event) => {
    if (event.target instanceof HTMLSelectElement) lastQuestion = event.target.name as keyof StarterAnswers
  }
  host.addEventListener('focusin',rememberQuestion)
  host.addEventListener('change',rememberQuestion)

  function collectCurrentAnswers() {
    if (step === null || leaving || busy) return
    const form = host.querySelector<HTMLFormElement>('.starter-tiq-form')
    if (!form) return
    const fields = new FormData(form)
    for (const {id} of starterQuestionGroups[step].questions) {
      const value = fields.get(id)
      if (value === '0' || value === '1' || value === '2' || value === '3') draft[id] = Number(value) as NonNullable<StarterAnswers[typeof id]>
      else delete draft[id]
    }
  }

  const hasChanges = () => starterQuestionGroups.some(group => group.questions.some(question => draft[question.id] !== initialDraft[question.id]))

  function navigate(action:()=>void) {
    if (!active() || busy) return
    navigating = true
    try { action() } finally { navigating = false }
  }

  function requestLeave(action:()=>void) {
    if (!active()) return
    if (busy) {
      const status = host.querySelector<HTMLElement>('.starter-tiq-form [role="status"]')
      if (status) {status.textContent='Your assessment is still saving. Try leaving again when it finishes.';status.tabIndex=-1;status.focus()}
      return
    }
    if (step === null || navigating) {navigate(action);return}
    collectCurrentAnswers()
    if (!hasChanges()) {navigate(action);return}
    pendingLeave = action
    leaving = true
    render()
    focus('#starter-tiq-cancel-title')
  }

  function applyAccount(page: TiqHistory) {
    accountHistory = page
    accountSource = Boolean(page.head)
    saved = page.head ? {history: {current: {date: page.head.date, answers: page.head.answers},
      previous: page.items[1] ? {date: page.items[1].date, answers: page.items[1].answers} : null}, legacy: undefined} : deviceSaved
  }
  async function refreshAccount() {
    if (!account || accountLoading || !active()) return
    accountLoading = true
    try {
      const [page, pending] = await Promise.all([loadTiqAccount(account.client, owner, active), readPendingTiq(owner)])
      if (!active()) return
      accountHistory = page; pendingSave = pending; pendingChecked = true; accountNotice = ''
      if (step === null && !document.querySelector('dialog[open]')) {applyAccount(page); renderAccountRefresh()}
    } catch {
      if (active()) {accountNotice = 'Account sync is unavailable. You can still rate on this device.'; if (step === null && !document.querySelector('dialog[open]')) renderAccountRefresh()}
    } finally {accountLoading = false}
  }

  function renderAccountRefresh() {
    const keepHistoryFocus = document.activeElement === host.querySelector('[data-starter-account]')
    render()
    if (keepHistoryFocus) focus('[data-starter-account]')
  }

  function paintMatchForm() {
    const pulse=host.querySelector<HTMLElement>('[data-lab-week]')
    if(pulse&&active()){
      const {week}=weekActivity(scoreHistory,localCalendarDate())
      pulse.innerHTML=week.count?`<strong>${week.wins}W · ${week.count-week.wins}L</strong><span>Last 7 days · All formats</span>`:
        '<span>See your match patterns and next drill</span>'
    }
    const recent=scoreHistory.slice(0,5)
    const context = host.querySelector<HTMLElement>('[data-starter-match-form]')
    if (!context || !active()) return
    const link = context.querySelector<HTMLButtonElement>('button')!
    const summary = context.querySelector<HTMLElement>('[data-starter-match-record]')!
    summary.innerHTML = recent.length ? `
      <p>Last ${recent.length} ${recent.length === 1 ? 'scorecard' : 'scorecards'}</p>
      <dl>${formats.map(format => {
        const matches = recent.filter(match => match.format === format)
        if (!matches.length) return ''
        const wins = matches.filter(match => match.outcome === 'Won').length
        return `<div><dt>${formatLabels[format]}</dt><dd>${wins}W · ${matches.length - wins}L</dd></div>`
      }).join('')}</dl>` : ''
    link.onclick = () => { if (active()) openMatchLog() }
  }

  function cancelAssessment() {
    step = null
    leaving = false
    draft = {}
    initialDraft = {}
    pendingLeave = undefined
    lastQuestion = undefined
    render()
    focus('[data-starter-edit]')
  }

  function editHtml() {
    if (step === null) return ''
    if (leaving) return `<form class="starter-tiq-form" aria-labelledby="starter-tiq-cancel-title" aria-describedby="starter-tiq-cancel-detail">
      <header class="starter-tiq-step"><h3 id="starter-tiq-cancel-title" tabindex="-1">Discard unsaved answers?</h3>
        <p id="starter-tiq-cancel-detail">${pendingLeave ? 'Leaving My Lab discards the answers you have not saved.' : 'Keep answering to finish your assessment.'}</p></header>
      <div class="starter-tiq-actions"><button type="button" data-starter-keep>Keep answering</button>
        <button type="button" class="secondary" data-starter-discard>Discard answers</button></div>
    </form>`
    const group = starterQuestionGroups[step]
    const optional = step === starterQuestionGroups.length - 1
    return `<form class="starter-tiq-form" aria-labelledby="starter-tiq-step">
      <header class="starter-tiq-step">
        <p>Step ${step + 1} of ${starterQuestionGroups.length}</p>
        <progress max="${starterQuestionGroups.length}" value="${step + 1}" aria-label="Self-assessment steps"></progress>
        <h3 id="starter-tiq-step" tabindex="-1">${group.title}</h3>
        <p>${optional ? 'Answer both questions for each format you play, or skip a format.' : 'Think about what you can repeat in recent matches. Choose the closest answer.'}</p>
        ${optional && account ? `<p>${editToAccount ? 'Save privately to your account across devices. Sharing with a coach is a separate choice.' : 'This assessment will be saved on this device. You can add it to your account from Rating history.'}</p>` : ''}
      </header>
      ${group.questions.map(question => `<label>${question.prompt}
        <span class="starter-tiq-choice"><select name="${question.id}" ${optional ? '' : 'required'}>
          <option value="">${optional ? 'Skip' : 'Choose an answer'}</option>
          ${question.answers.map((answer, index) =>
            `<option value="${index}"${draft[question.id] === index ? ' selected' : ''}>${html(answer)}</option>`).join('')}
        </select><span aria-hidden="true">${nativeActionIcon('down')}</span></span></label>`).join('')}
      <p role="status"></p>
      <div class="starter-tiq-actions">
        ${step > 0 ? '<button type="button" class="secondary" data-starter-back>Back</button>' : ''}
        <button type="submit">${optional ? editToAccount ? 'Save to my account' : 'Save my rating' : 'Continue'}</button>
        <button type="button" class="secondary" data-starter-cancel>Cancel</button>
      </div>
    </form>`
  }

  let recommendation:{id:string;title:string}|undefined
  let openProfile:((trigger:HTMLButtonElement,prep:boolean)=>void)|undefined
  let openWeek:((button:HTMLButtonElement)=>void)|undefined
  function render() {
    const { history, legacy } = saved
    const previousLevel = legacy ? legacyStarterResult(legacy) : null
    const result = history ? starterResult(history.current.answers) : null
    const recommendedDrill = result?.focus.drill ?? previousLevel?.drill
    const previous = history?.previous
    const last = previous && starterResult(previous.answers)
    const previousScore = last?.score
    const viewing = step === null
    recommendation=viewing?result?.focus.drill:undefined
    openWeek=undefined
    openProfile=undefined
    account?.ratingChanged?.(result?.score,!viewing,result&&history?{id:result.focus.drill.id,date:history.current.date}:undefined,accountNotice?undefined:accountHistory?.coaches)
    host.innerHTML = `<section class="lab-starter-tiq" ${viewing?'data-lab-summary':''} aria-labelledby="starter-tiq-title" ${account ? `data-tiq-account="${accountHistory ? 'ready' : 'unavailable'}"` : ''}>
      <div class="tiq-headline">
      <div class="starter-tiq-heading">
        <div>
          <h2 id="starter-tiq-title" tabindex="-1">Your TiQ</h2>
          ${viewing && result && history ? `<p id="starter-tiq-context">Self-assessed · ${accountSource ? 'Saved to your account' : 'Private on this device'}</p>` : viewing && previousLevel ?
            `<p>Saved level · ${previousLevel.level}</p><p>Complete the updated assessment for a 1–10 rating.</p>` :
            viewing ? `<p>${APP_STORY.tiq}</p>` : ''}
        </div>
      </div>
      ${viewing && result && history ? `<div class="starter-tiq-level" tabindex="-1" aria-describedby="starter-tiq-context starter-tiq-date">
        <span class="starter-tiq-score">${result.score}<span> / 10</span></span>
        <strong>${result.level}</strong>
        <div class="tiq-scale" aria-hidden="true">${Array.from({length:10},(_,i)=>`<span class="${i < result.score ? 'filled' : ''}"></span>`).join('')}</div>
        <div class="tiq-milestone">${result.milestone ? `Next · ${result.milestone.level} at&nbsp;${result.milestone.score}` : 'Highest level reached'}</div>
        ${previousScore ? `<div class="tiq-change">${previousScore === result.score ? 'Same as last assessment' : `${result.score > previousScore ? '+' : ''}${result.score - previousScore} since last assessment`}</div>` : ''}
      </div>
      <p id="starter-tiq-date">Assessed <time datetime="${html(history.current.date)}">${html(formatCalendarDay(history.current.date))}</time></p>` : ''}
      </div>
      ${account && viewing ? `<p class="starter-tiq-account-status" role="status">${html(pendingSave ? 'An account save needs confirmation. Open Rating history to check your kept answers.' : accountNotice)}</p>` : ''}
      ${!viewing ? editHtml() : `
        ${result ? `<p class="starter-tiq-focus">Assessment focus · <strong>${result.focus.skill}</strong></p>
          ${result.nextSkill ? `<p class="tiq-skill-goal">Next goal · “${html(result.nextSkill)}”</p>` : ''}
          ${'target' in result.focus ? `<p>${html(result.focus.target)}</p>` : ''}` : ''}
        <div class="tiq-next-action">
          ${result && recommendedDrill ? `<button type="button" data-starter-drill>Try ${recommendedDrill.title}</button>` : ''}
          <button type="button" ${result && recommendedDrill ? 'class="secondary" ' : ''}data-starter-edit>${result ? 'Retake' : previousLevel ? 'Update my rating' : 'Find my level'}</button>
          ${!result && recommendedDrill ? `<button type="button" class="secondary" data-starter-drill>Try ${recommendedDrill.title}</button>` : ''}
        </div>
        ${result ? `<details class="starter-tiq-breakdown lab-skill-track">
          <summary>Skill breakdown<span aria-hidden="true">${nativeActionIcon('down')}</span></summary>
          <p class="starter-tiq-explanation">Your six skill answers count equally toward your 1–10 TiQ.</p>
          ${result.skills.map(({skill,id,value})=>{
            const before=last?.skills.find(row=>row.id===id)?.value
            const change=before!==undefined&&before!==value?'<small>Previous · '+tiqSkillLevels[before]+'</small>':''
            return `<div><span>${html(skill)}</span><strong>${tiqSkillLevels[value]}</strong>
              <meter min="0" max="4" value="${value+1}" aria-label="${html(skill)}" aria-valuetext="${tiqSkillLevels[value]}"></meter>${change}</div>`
          }).join('')}
          ${formats.some(format => result[format] !== null) ? `<dl class="starter-tiq-formats">
            ${formats.map(format => result[format] === null ? '' :
              `<div><dt>${formatLabels[format]}</dt><dd>${result[format]} / 10</dd></div>`).join('')}
          </dl><p>Each format rating combines your six skill answers with your two answers for that format.</p>` : ''}
          <p>Retake the assessment to update this score. Review coach assessments and your match record alongside it.</p>
          ${previous ? `<p>Previous self-assessment · ${previousScore} / 10 · ${html(formatCalendarDay(previous.date))}</p>` : ''}
          ${!accountSource ? '<button type="button" class="secondary starter-tiq-clear" data-starter-clear>Clear saved assessments</button><p role="status" data-starter-clear-status></p>' : ''}
        </details>` : ''}
        ${account?`<div class="lab-game" role="group" aria-label="Your game">
          <button class="secondary" type="button" data-tiq-performance data-lab-page="report">
           <span><small>Player profile</small>Match performance</span><span aria-hidden="true">›</span></button>
          <div data-lab-week></div>
          <button type="button" class="secondary" data-lab-page="iq"><span>Match IQ</span><span>Review &amp; prepare <b aria-hidden="true">›</b></span></button>
          <button type="button" class="secondary" data-lab-page="dna">Tennis DNA</button>
          <button type="button" class="secondary" data-lab-page="week">Weekly report</button>
        </div>`:''}
        <div class="starter-tiq-actions lab-tiq-tools">
          <button type="button" class="secondary" data-starter-coach>Coach assessments</button>
          ${openProgress ? '<button type="button" class="secondary" data-starter-progress>Your progress</button>' : ''}
          ${account ? '<button type="button" class="secondary" data-starter-account>Rating history & sharing</button>' : ''}
          ${account?.openPlan ? '<button type="button" class="secondary" data-starter-plan>My improvement plan</button>' : ''}
          ${previousLevel ? '<button type="button" class="secondary" data-starter-clear>Clear saved assessment</button>' : ''}
        </div>
        ${previousLevel ? '<p role="status" data-starter-clear-status></p>' : ''}
        ${result ? `<div class="starter-tiq-match-form" data-starter-match-form>
          <div data-starter-match-record></div>
          <button type="button" class="secondary">View match log</button>
        </div>` : ''}
      `}
    </section>`

    const form = host.querySelector<HTMLFormElement>('.starter-tiq-form')
    if (form && step !== null) {
      if (leaving) {
        form.onsubmit = event => event.preventDefault()
        form.querySelector<HTMLButtonElement>('[data-starter-keep]')!.onclick = () => {
          if (!active() || busy) return
          const restoreQuestion = Boolean(pendingLeave)
          pendingLeave = undefined
          leaving = false
          render()
          const question = restoreQuestion && lastQuestion ? host.querySelector<HTMLFormElement>('.starter-tiq-form')?.elements.namedItem(lastQuestion) : null
          if (question instanceof HTMLElement) question.focus()
          else focus('#starter-tiq-step')
        }
        form.querySelector<HTMLButtonElement>('[data-starter-discard]')!.onclick = () => {
          if (!active() || busy) return
          const action = pendingLeave
          cancelAssessment()
          if (action) navigate(action)
        }
        return
      }
      const status = form.querySelector<HTMLElement>('[role="status"]')!
      form.onsubmit = async event => {
        event.preventDefault()
        if (!active() || busy || step === null || !form.reportValidity()) return
        collectCurrentAnswers()
        if (step < starterQuestionGroups.length - 1) {
          step++
          render()
          focus('#starter-tiq-step')
          return
        }
        const answers = readStarterAnswers(draft)
        if (!answers) {
          status.textContent = 'Answer both questions for a format or leave both blank.'
          return
        }
        const next = { current: { date: localCalendarDate(), answers }, previous: history?.current ?? null }
        const controls = form.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('button, select')
        busy = true
        controls.forEach(control => { control.disabled = true })
        status.textContent = 'Saving your rating…'
        try {
          if (editToAccount && account) {
            const write: Extract<TiqWrite, {kind: 'save'}> = {kind: 'save', id: crypto.randomUUID(), date: next.current.date,
              answers: readTiqAnswers(answers), expectedHead: accountHistory?.head?.id ?? null, version: 1}
            await rememberPendingTiq(owner, write)
            pendingSave = write
            if (!active()) return
            await writeTiqAccount(account.client, owner, active, write)
            if (!active()) return
            await clearPendingTiq(owner); pendingSave = null; accountSource = true
          } else {
            await storage.save(next)
            deviceSaved = {history: next, legacy: undefined}; accountSource = false
          }
          if (!active()) return
          saved = { history: next, legacy: undefined }
          step = null
          render()
          focus('.starter-tiq-level')
          if (editToAccount) void refreshAccount()
        } catch (error) {
          if (active() && editToAccount && pendingSave) {
            step = null
            accountNotice = error instanceof TiqAccountError ? error.message : 'The account save wasn’t confirmed. Your answers are kept in Rating history.'
            render(); focus('[data-starter-account]')
          } else if (active()) status.textContent = 'Couldn’t save your rating. Try again.'
        } finally {
          busy = false
          controls.forEach(control => { control.disabled = false })
        }
      }
      const back = form.querySelector<HTMLButtonElement>('[data-starter-back]')
      if (back) back.onclick = () => {
        if (!active() || busy || step === null || step === 0) return
        collectCurrentAnswers()
        step--
        render()
        focus('#starter-tiq-step')
      }
      form.querySelector<HTMLButtonElement>('[data-starter-cancel]')!.onclick = () => {
        if (!active() || busy) return
        collectCurrentAnswers()
        if (hasChanges()) {
          leaving = true
          render()
          focus('#starter-tiq-cancel-title')
        } else cancelAssessment()
      }
      return
    }

    host.querySelector<HTMLButtonElement>('[data-starter-edit]')!.onclick = () => {
      if (!active() || busy) return
      if (pendingSave) {focus('[data-starter-account]'); return}
      editToAccount = Boolean(accountHistory && pendingChecked)
      draft = { ...(history?.current.answers ?? previousLevel?.prefill) }
      initialDraft = { ...draft }
      pendingLeave = undefined
      lastQuestion = undefined
      leaving = false
      step = 0
      render()
      focus('#starter-tiq-step')
    }
    const drill = host.querySelector<HTMLButtonElement>('[data-starter-drill]')
    if (drill && recommendedDrill) drill.onclick = () => { if (active() && !busy) openDrill(recommendedDrill.id, drill) }
    const coach = host.querySelector<HTMLButtonElement>('[data-starter-coach]')!
    coach.onclick = () => { if (active() && !busy) openAssessments(coach, history?.current.answers) }
    const progress = host.querySelector<HTMLButtonElement>('[data-starter-progress]')
    if (progress) progress.onclick = () => {if (active() && !busy) openProgress?.(progress)}
    const accountButton = host.querySelector<HTMLButtonElement>('[data-starter-account]')
    const planButton = host.querySelector<HTMLButtonElement>('[data-starter-plan]')
    if (planButton) planButton.onclick = () => {if(active() && !busy && !document.querySelector('dialog[open]')) account?.openPlan?.(planButton)}
    if (accountButton && account) accountButton.onclick = () => {
      if (!active() || busy || document.querySelector('dialog[open]')) return
      const device = deviceSaved.history ? [deviceSaved.history.current, ...(deviceSaved.history.previous ? [deviceSaved.history.previous] : [])] : []
      account.openHistory(accountButton, device, page => {if (active()) applyAccount(page)}, () => {
        if (active()) {render(); focus('[data-starter-account]'); void refreshAccount()}
      })
    }
    const clear = host.querySelector<HTMLButtonElement>('[data-starter-clear]')
    if (clear) clear.onclick = async () => {
      if (!active() || busy) return
      busy = true
      clear.disabled = true
      const status = host.querySelector<HTMLElement>('[data-starter-clear-status]')!
      status.textContent = 'Clearing saved assessments…'
      try {
        await storage.clear()
        if (!active()) return
        saved = { history: null, legacy: undefined }
        deviceSaved = saved
        render()
        focus('[data-starter-edit]')
      } catch {
        if (active()) status.textContent = 'Couldn’t clear the saved assessments. Try again.'
      } finally {
        busy = false
        clear.disabled = false
      }
    }
    if(account){
     const openPage=(button:HTMLButtonElement,tab?:string)=>{
      if(active()&&!busy&&!document.querySelector('dialog[open]'))openPerformance(account.client,owner,active,button,result,scoreHistory,openDrill,account.review,account.weekly,account.focusChanged,openMatchLog,
        {prep:tab==='prep',practiceForMatch:account.practiceForMatch,upcoming:account.upcoming,page:tab==='dna'||tab==='week'||tab==='iq'?tab:'report',message:account.message,assignment:account.assignment})
     }
     openProfile=(button,prep)=>openPage(button,prep?'prep':'report')
     openWeek=button=>openPage(button,'week')
     for(const button of host.querySelectorAll<HTMLButtonElement>('[data-lab-page]'))button.onclick=()=>openPage(button,button.dataset.labPage)
    }
    paintMatchForm()
  }

  void storage.read().catch(() => saved).then(assessment => {
    if (!active()) return
    saved = assessment
    deviceSaved = assessment
    render()
    if (account) void refreshAccount()
  })
  return {
    recommendedTitle:()=>recommendation?.title,
    startRecommended(button:HTMLButtonElement){
      if(active()&&!busy&&recommendation&&!document.querySelector('dialog[open]'))openDrill(recommendation.id,button)
    },
    playerProfile:(button:HTMLButtonElement,prep:boolean)=>openProfile?.(button,prep),
    weeklyReport:(button:HTMLButtonElement)=>openWeek?.(button),
    isEditing: () => active() && step !== null && !navigating,
    matchHistory: () => active()?scoreHistory:[],
    requestLeave,
    showRecentMatches(scorecards: readonly Scorecard[]) {
      scoreHistory = scorecards
      paintMatchForm()
    },
  }
}
