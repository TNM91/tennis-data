import {slotChange} from './tournament-live'
import {openWeatherDelay} from './weather-delay-view'
import {openSandboxEntries} from './sandbox-entries-view'
import {openTournamentOperations,type TournamentDeskMatchTarget} from './tournament-operations-view'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatCalendarDay } from '../../lib/calendar-date'
import { tournamentDraftFormats } from '../../lib/native-tournament-draft-contract'
import { readTournamentPlan, readTournamentScore, readTournamentSlot, tournamentSlotMinutes, type TournamentPlan, type TournamentPlanWrite, type TournamentScore } from '../../lib/native-tournament-plan-contract'
import { tennisMatchScoreText } from '../../lib/tennis-match-result'
import { formatTournamentEventTime } from '../../lib/tournament-event-presentation'
import type { TournamentMatch } from '../../lib/native-tournaments-contract'
import { scenarioOwner, type ScenarioSend } from './captain-scenarios-data'
import { html } from './match-details'
import {readEventDaySnapshot} from '../../lib/native-tournament-operations'
import {tournamentRescheduleGuard} from '../../lib/native-tournament-courts'
import { openTournamentEntry } from './tournament-entry-view'
import type { createTournamentPractice } from './tournament-practice'
import { openTournamentTrophy } from './tournament-trophy'
import type {CompletedDraw} from '../../lib/native-tournament-trophy-contract'
import { tournamentCourtLabel } from './tournament-match-filters'

const errors: Record<string, string> = {
  active: 'This match is called or on court. Return to event day and return it to the queue before changing its time or court.',
  stale: 'The draw or schedule changed. Refresh it before saving again.',
  review: 'Review pending requests and confirm at least two entries before publishing.',
  court: 'That court is already booked during this slot. Choose a different time or court.',
  player: 'A player in this match is already scheduled during this slot.',
  round: 'Leave at least an hour between a match and the next round it feeds.',
  closed: 'This match is no longer available to schedule. Refresh the draw.',
  not_ready: 'Wait until both sides are known before entering the result.',
  downstream: 'A later match involving this winner already has a result. You can correct the score while keeping the recorded winner.',
  trophy_locked: 'Withdraw the champion trophy before changing a match winner.',
  invalid: 'Choose a time and court on or after the tournament date.',
}

type ResultEditor = { match: TournamentMatch; award?:boolean; draft: Omit<TournamentScore, 'side'> & { side: TournamentScore['side'] | '' } }
type SlotDraft = { date: string; time: string; court: string;reason:string }

export function openTournamentPlan(
  client: SupabaseClient, owner: string, event: string, current: () => boolean, send: ScenarioSend,
  trigger: HTMLElement, close: (changed: boolean) => void, practice?: ReturnType<typeof createTournamentPractice>,
  target?: TournamentDeskMatchTarget,
) {
  const dialog = document.createElement('dialog')
  const titleId = 'tournament-plan-' + crypto.randomUUID()
  dialog.className = 'captain-lineup-dialog competitions-dialog league-entry-dialog tournament-entry-dialog' + (target ? ' event-day-dialog' : '')
  dialog.setAttribute('aria-labelledby', titleId)
  let plan: TournamentPlan | null = null
  let editor: TournamentMatch | null = null
  let slotDraft: SlotDraft | null = null, slotOriginal: SlotDraft | null = null
  let lastSlotField: HTMLInputElement | null = null, slotReturnScroll = 0
  let slotExit: { dialog: HTMLDialogElement; keep: () => void } | null = null
  let resultEditor: ResultEditor | null = null
  let resultOriginal: ResultEditor['draft'] | null = null, lastResultField: HTMLInputElement | HTMLSelectElement | null = null, resultReturnScroll = 0
  let review: ReturnType<typeof openTournamentEntry> | null = null
  let delay:ReturnType<typeof openWeatherDelay>|null=null
  let samples:ReturnType<typeof openSandboxEntries>|null=null
  let operations:ReturnType<typeof openTournamentOperations>|null=null
  let trophy: ReturnType<typeof openTournamentTrophy> | null = null
  let busy = false
  let disposed = false
  let confirm = false
  let pending: TournamentPlanWrite | null = null
  let notice = ''
  let error = false
  let refreshRequired = false
  let changed = false, targetNotice = ''
  const active = () => !disposed && current()
  const focus = (selector: string) => dialog.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
  const top = () => { dialog.scrollTop = 0 }
  const liveControl = (control: HTMLElement) => active() && !busy && !slotExit && !samples?.isOpen() && control.isConnected && dialog.contains(control)
  const clearSlotDraft = () => { slotDraft = null; slotOriginal = null; lastSlotField = null }
  const slotChanged = () => Boolean(slotDraft && slotOriginal && (['date', 'time', 'court','reason'] as const).some(key => slotDraft![key] !== slotOriginal![key]))
  const clearResultDraft = () => { resultOriginal = null; lastResultField = null }
  const resultChanged = () => Boolean(resultEditor && resultOriginal && (['outcome', 'score', 'side'] as const).some(key => resultEditor!.draft[key] !== resultOriginal![key]))

  function requestEditorExit(action: 'back' | 'refresh') {
    const result = !!resultEditor
    if (pending || !(result ? resultChanged() : editor && slotChanged())) return false
    if (!active() || busy || slotExit) return true
    const prompt = document.createElement('dialog'), scroll = dialog.scrollTop
    const last = result ? lastResultField : lastSlotField
    const field = last?.isConnected ? last : dialog.querySelector<HTMLInputElement | HTMLSelectElement>(`[${result ? 'data-plan-result-form' : 'data-plan-form'}] [name="${CSS.escape(last?.name || (result ? 'score' : 'court'))}"]`)
    const input = field instanceof HTMLInputElement ? field : null
    const start = input?.selectionStart ?? null, end = input?.selectionEnd ?? null
    prompt.className = 'captain-lineup-dialog competitions-dialog tournament-slot-discard'
    prompt.setAttribute('aria-label', result ? 'Unsaved result' : 'Unsaved time and court')
    prompt.innerHTML = `<h2>${action === 'refresh' ? 'Refresh the draw?' : result ? 'Discard result edits?' : 'Discard changes?'}</h2><p>Your ${result ? 'result' : 'time and court'} edits haven’t been saved.${action === 'refresh' ? ' Discard them and load the current draw?' : ''}</p><button type="button" data-slot-keep>Keep editing</button><button type="button" class="secondary" data-slot-discard>${action === 'refresh' ? 'Discard and refresh' : 'Discard changes'}</button>`
    const currentPrompt = () => active() && slotExit?.dialog === prompt && prompt.isConnected && dialog.contains(prompt)
    const keep = () => {
      if (!currentPrompt()) return
      prompt.remove(); slotExit = null; dialog.scrollTop = scroll
      if (field?.isConnected && !field.disabled) {
        field.focus({ preventScroll: true })
        if (field instanceof HTMLInputElement && field.type === 'text' && start !== null && end !== null) field.setSelectionRange(start, end)
      } else focus('[data-plan-refresh]')
    }
    slotExit = { dialog: prompt, keep }
    prompt.querySelector<HTMLButtonElement>('[data-slot-keep]')!.onclick = keep
    prompt.querySelector<HTMLButtonElement>('[data-slot-discard]')!.onclick = () => {
      if (!currentPrompt()) return
      prompt.remove(); slotExit = null; clearSlotDraft(); clearResultDraft()
      if (action === 'back') back()
      else { editor = null; resultEditor = null; void run(target?.division ?? plan?.division, undefined, true) }
    }
    prompt.oncancel = event => { event.preventDefault(); keep() }
    dialog.append(prompt); prompt.showModal(); prompt.querySelector<HTMLButtonElement>('[data-slot-keep]')!.focus()
    return true
  }

  function dispose() {
    if (disposed) return
    disposed = true
    slotExit?.dialog.remove(); slotExit = null; clearSlotDraft()
    resultEditor = null; clearResultDraft()
    delay?.dispose()
    delay=null
    samples?.dispose();samples=null
    operations?.dispose()
    operations=null
    review?.dispose()
    trophy?.dispose()
    review = null
    dialog.remove()
    close(changed)
    if (current() && trigger.isConnected) trigger.focus({ preventScroll: true })
  }

  function back() {
    if (!active()) { dispose(); return true }
    if(samples?.isOpen())return samples.back()
    if (slotExit) { slotExit.keep(); return true }
    if (delay?.isOpen())return delay.back()
    if (operations?.isOpen())return operations.back()
    if (review?.isOpen()) return review.back()
    if (trophy?.isOpen()) return trophy.back()
    if (busy) { if (target && !pending) dispose(); return true }
    if (requestEditorExit('back')) return true
    if (target) { dispose(); return true }
    if (editor || resultEditor || confirm) {
      const match = editor?.id ?? resultEditor?.match.id, score = !!resultEditor
      editor = null
      clearSlotDraft()
      resultEditor = null
      clearResultDraft()
      confirm = false
      pending = null
      notice = ''
      render()
      const opener = match ? dialog.querySelector<HTMLButtonElement>(`[data-plan-${score ? 'score' : 'edit'}="${CSS.escape(match)}"]`) : null
      if (opener) { dialog.scrollTop = score ? resultReturnScroll : slotReturnScroll; opener.focus({ preventScroll: true }); opener.scrollIntoView({ block: 'nearest' }) }
      else { top(); focus('h2') }
    } else dispose()
    return true
  }

  async function checkReschedule(write?: Extract<TournamentPlanWrite,{action:'slot'}>) {
    if(target?.action!=='reschedule')return null
    const session=await scenarioOwner(client,owner,active)
    const query=new URLSearchParams({event,division:target.division})
    const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/tournaments/operations?'+query,method:'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store'},responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
    await scenarioOwner(client,owner,active)
    if(response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error('unavailable')
    const day=readEventDaySnapshot(response.data.day,owner,event)
    if(plan&&day.plan.id!==plan.id)throw Error('unavailable')
    const state=tournamentRescheduleGuard(day,target,write)
    if(state!=='ready'&&state!=='saved')throw Error(state)
    return {state,plan:day.plan}
  }

  async function request(division?: string, write?: TournamentPlanWrite) {
    if (practice) return practice.plan(division, write)
    if(target?.action==='reschedule'&&write?.action==='slot') {
      const checked=await checkReschedule(write)
      if(checked?.state==='saved')return checked.plan
    }
    const session = await scenarioOwner(client, owner, active)
    const query = new URLSearchParams({ event, ...(division && !write ? { division } : {}) })
    const response = await send({
      url: 'https://www.tenaceiq.com/api/mobile/first-party/tournaments/plan?' + query,
      method: write ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + session.access_token, 'Cache-Control': 'no-store',
        ...(write ? { 'Content-Type': 'application/json' } : {}) },
      ...(write ? { data: write } : {}),
      webFetchExtra: { cache: 'no-store' }, disableRedirects: true, responseType: 'json',
      connectTimeout: 12000, readTimeout: 15000,
    })
    await scenarioOwner(client, owner, active)
    const value = response.data
    if (value?.scope === 'first-party' && value.ok === false && Object.hasOwn(errors, value.code)) throw Error(value.code)
    if (response.status !== 200 || value?.scope !== 'first-party' || value.ok !== true ||
        value.owner !== owner || value.event !== event) throw Error('unavailable')
    const result = readTournamentPlan(value.plan)
    if ((write?.division ?? division) && result.division !== (write?.division ?? division) ||
        (plan && result.id !== plan.id)) throw Error('unavailable')
    if (write?.action === 'publish' && result.divisions.find(item => item.id === result.division)?.status === 'open') {
      throw Error('unavailable')
    }
    if (write?.action === 'slot') {
      const match = result.matches.find(item => item.id === write.match)
      const slot = write.slot ?? { date: '', time: '', court: '' }
      if (!match || match.date !== slot.date || match.time !== slot.time || match.court !== slot.court) throw Error('unavailable')
    }
    if (write?.action === 'result') {
      const match = result.matches.find(item => item.id === write.match)
      const { outcome, score, side } = write.result
      if (!match || match.a !== write.sides[0] || match.b !== write.sides[1] ||
          match.winner !== (side === 'A' ? match.a : match.b) || match.score !== score ||
          (match.outcome ?? 'played') !== outcome) throw Error('unavailable')
    }
    if(target?.action==='reschedule'&&!write){
      const checked=await checkReschedule()
      if(checked?.plan.revision!==result.revision||checked.plan.id!==result.id)throw Error('stale')
    }
    return result
  }

  async function run(division?: string, write?: TournamentPlanWrite, reload = false) {
    if (!active() || busy || slotExit || samples?.isOpen()) return
    let completed:CompletedDraw|undefined
    busy = true
    notice = write ? 'Saving…' : 'Loading draw and courts…'
    error = false
    if (write) { pending = write; changed = true }
    render()
    try {
      plan = await request(division, write)
      if (!active()) return
      const savedDivision=plan.divisions.find(item=>item.id===plan?.division)
      if(write?.action==='result'&&resultEditor?.award&&resultEditor.match.id===write.match&&
        savedDivision?.status==='completed'&&plan.division===write.division&&plan.matches.every(m=>m.winner)){
        completed={division:write.division,revision:plan.revision,testMode:!!plan.testMode,
          finalWinner:savedDivision.format==='single_elimination'?write.sides[write.result.side==='A'?0:1]:undefined}
      }
      editor = null
      clearSlotDraft()
      resultEditor = null
      clearResultDraft()
      confirm = false
      pending = null
      refreshRequired = false
      targetNotice = ''
      if (target && !write) {
        const match = plan.matches.find(match => match.id === target.match)
        if (target.action === 'result' && match?.winner) {
          targetNotice = 'A result is already recorded. Return to event day to review the current result.'
        } else if (plan.division !== target.division || !match || match.winner || plan.divisions.find(division => division.id === target.division)?.status !== 'scheduled') {
          targetNotice = target.action === 'result' ? 'This match is no longer available for a result. Return to event day to review the current draw.' : 'This match is no longer available to schedule. Return to event day to review the current draw.'
        } else if (target.action === 'result') {
          if (match.ready === false || match.a !== target.sides[0] || match.b !== target.sides[1] || [match.date, match.time, match.court].some((value,index) => value !== target.slot[index])) {
            targetNotice = 'Match details changed. Return to event day and review the current match before recording a result.'
          } else {
            resultEditor = { match, draft: { outcome: 'played', score: '', side: '' } }
            resultOriginal = { ...resultEditor.draft }
          }
        } else if (target.action!=='reschedule' && match.date && match.time && match.court) {
          targetNotice = 'Time and court are already assigned. Return to event day to review the current match.'
        } else {
          editor = match
          slotDraft = { date: match.date || plan.date, time: match.time, court: match.court,reason:'' }
          slotOriginal = { ...slotDraft }
        }
      }
      notice = write?.action === 'publish' ? (practice ? 'Practice draw published.' : 'Draw published. Entries are closed for this division.') :
        write?.action === 'slot' ? (write.slot ? 'Court assignment saved to the tournament schedule.' : 'Court assignment cleared.') :
        write?.action === 'result' ? 'Result saved. The draw is up to date.' : ''
      if (target && !completed && (write?.action === 'slot' || write?.action === 'result')) { dispose(); return }
    } catch (failure) {
      if (!active()) return
      const code = failure instanceof Error ? failure.message : ''
      error = true
      notice = errors[code] ?? (write ? 'Couldn’t confirm the save. Retry to check the same change.' : 'Couldn’t load the draw and courts. Refresh to try again.')
      if (Object.hasOwn(errors, code)) pending = null
      refreshRequired ||= ['stale', 'closed', 'review', 'not_ready', 'active'].includes(code)
      if (target && !write) { plan = null; editor = null; resultEditor = null; clearSlotDraft(); clearResultDraft(); targetNotice = '' }
    } finally {
      busy = false
      if (active()) {
        render()
        if(completed){
          const trigger=dialog.querySelector<HTMLElement>('[data-plan-trophy]')??dialog
          trophy=openTournamentTrophy(client,owner,event,completed.division,active,send,trigger,()=>{
            trophy=null
            if(target)dispose()
          },practice?.trophy,completed,!!target)
        }else if (notice && (write || reload || error)) {
          top()
          focus('[data-plan-notice]')
        }
        else if (target || !division || reload) focus('h2')
        else focus('[data-plan-division]')
      }
    }
  }

  function formAlert(message: string) {
    error = true
    notice = message
    const alert = dialog.querySelector<HTMLElement>('[data-plan-notice]')!
    alert.hidden = false
    alert.setAttribute('role', 'alert')
    alert.textContent = notice
    top()
    focus('[data-plan-notice]')
  }

  function render() {
    const division = plan?.divisions.find(item => item.id === plan?.division)
    const locked = busy || refreshRequired || !!pending
    const view = resultEditor ? resultEditor.match.winner ? 'Edit result' : 'Record result' :
      target?.action === 'result' ? 'Record result' : target?.action==='reschedule' ? 'Change time & court' : editor || target ? 'Assign match' : confirm ? 'Publish draw' : 'Draw & courts'
    const matches = plan?.matches ?? []
    const assigned = matches.filter(match => match.court && match.time && match.date).length
    dialog.innerHTML = `<header class="competition-header">
      <button type="button" class="secondary" data-plan-back ${busy && (!target || pending) ? 'disabled' : ''}>${target ? 'Back to event day' : editor || resultEditor || confirm ? 'Back to draw' : practice ? 'End practice' : 'Back to tournament'}</button>
      <button type="button" class="secondary" data-plan-refresh ${busy || target && pending ? 'disabled' : ''}>Refresh</button>
    </header>
    <div class="competition-hero entry-hero"><h2 id="${titleId}" tabindex="-1">${view}</h2>
      ${plan ? `<p>${html(plan.name)} · ${html(plan.zone.replaceAll('_', ' '))}</p>` : ''}
      ${practice ? '<p>Sample players only. Changes are cleared when you end practice.</p>' : ''}
      ${plan?.testMode ? '<p class="entry-note">Private test · Only you can open this tournament.</p>' : ''}
    </div>
    <p role="${error ? 'alert' : 'status'}" tabindex="-1" data-plan-notice${notice ? '' : ' hidden'}>${html(notice)}</p>
    ${pending && !busy ? '<button type="button" data-plan-retry>Retry save</button>' : ''}
    ${target && !editor && !resultEditor ? targetNotice ? `<p>${html(targetNotice)}</p>` : '' : plan && division ? confirm ? `
      <section class="entry-receipts" aria-label="Publish draw"><article>
        <strong>${html(division.name)}</strong><p>${practice ? 'Publish these sample pairings to start scheduling matches.' :
          'Players will see these pairings. Publishing closes entries for this division and locks its approved field.'}</p>
        <button type="button" data-plan-publish ${locked ? 'disabled' : ''}>Publish draw</button>
      </article></section>` : resultEditor ? resultForm(resultEditor, locked,
        division.status==='scheduled'&&!resultEditor.match.winner&&matches.every(m=>m.id===resultEditor?.match.id||m.winner),
        !!practice||!!plan.testMode) :
      editor ? matchForm(editor, plan, locked, matches.some(match => match.id === editor?.id && !!match.court), slotDraft ?? undefined, target?.action==='reschedule') : `
${!practice?'<button type="button" class="secondary" data-plan-operations>Event day & entries</button><button type="button" class="secondary" data-plan-delay>Weather delay</button>':''}
      ${plan.testMode && plan.divisions.every(item=>item.entries===0&&item.pending===0) ? `<button type="button" class="secondary" data-plan-samples ${locked?'disabled':''}>Load sample participants</button>` : ''}
      <fieldset class="entry-fields"><legend>Division</legend><label>Choose division<select data-plan-division ${locked ? 'disabled' : ''}>
        ${plan.divisions.map(item => `<option value="${html(item.id)}"${division.id === item.id ? ' selected' : ''}>${html(item.name)}</option>`).join('')}
      </select></label></fieldset>
      <section class="entry-receipts" aria-label="Draw status"><article>
        <strong>${division.status === 'open' ? 'Approved entries' : division.status === 'completed' ? 'Division complete' : 'Published draw'}</strong>
        <p>${division.entries} approved · ${html(tournamentDraftFormats[division.format])}${division.status === 'open'
          ? ` · ${division.pending} pending` : division.status === 'completed'
            ? ` · ${matches.length} results` : ` · ${assigned} of ${matches.length} assigned`}</p>
        ${division.status === 'open' ? `
          ${practice ? '' : `<button type="button" class="secondary" data-plan-review ${locked ? 'disabled' : ''}>Review entries</button>`}
          ${division.drawNotice ? `<p>${html(division.drawNotice)}</p>` : !matches.length ? '<p>Approve at least two entries to preview pairings.</p>' :
            division.pending ? '<p>Review pending requests before publishing.</p>' :
            `<button type="button" data-plan-confirm ${locked ? 'disabled' : ''}>Review and publish draw</button>`}` :
          division.status === 'scheduled' ? `<p>${tournamentSlotMinutes}-minute slots${practice ? '' : ' · Saved times and courts appear in the player schedule.'}</p>` : ''}
        ${division.status === 'completed' ? `<button type="button" data-plan-trophy ${locked ? 'disabled' : ''}>Champion trophy</button>` : ''}
      </article></section>
      ${matches.length ? `<section class="entry-receipts" aria-label="${division.status === 'open' ? 'Draw preview' : 'Matches'}">${matches.map(match => `<article>
        <small>${html(match.label)}</small><strong>${html(match.a)} vs ${html(match.b)}</strong>
        ${division.status === 'open' ? '' : match.winner
          ? `<p>${html([match.winner + ' won', tennisMatchScoreText(match.score, match.outcome)].filter(Boolean).join(' · '))}</p>`
          : `<p>${match.court && match.time && match.date
            ? html([formatCalendarDay(match.date), formatTournamentEventTime(match.time), tournamentCourtLabel(match.court)].join(' · ')) : 'Awaiting time and court'}</p>`}
        ${match.playerOverlap ? '<p class="entry-note">A player has an overlapping match. Review this assignment.</p>' : ''}
        ${division.status !== 'open' && match.ready !== false
          ? `<button type="button" class="secondary" data-plan-score="${match.id}" ${locked ? 'disabled' : ''}>${match.winner ? 'Edit result' : 'Record result'}<span class="sr-only"> for ${html(match.a)} vs ${html(match.b)}</span></button>` : ''}
        ${division.status === 'scheduled' && !match.winner
          ? `<button type="button" class="secondary" data-plan-edit="${match.id}" ${locked ? 'disabled' : ''}>${match.court ? 'Edit assignment' : 'Assign time and court'}<span class="sr-only"> for ${html(match.a)} vs ${html(match.b)}</span></button>` : ''}
      </article>`).join('')}</section>` : ''}
    ` : ''}`

    dialog.querySelector<HTMLButtonElement>('[data-plan-back]')?.addEventListener('click', event => { const button=event.currentTarget as HTMLButtonElement;if(liveControl(button)||target&&busy&&!pending&&active()&&button.isConnected&&dialog.contains(button))back() })
    dialog.querySelector<HTMLButtonElement>('[data-plan-samples]')?.addEventListener('click',click=>{
      const button=click.currentTarget as HTMLButtonElement
      if(!plan?.testMode||!liveControl(button)||samples?.isOpen())return
      const resource=plan.id
      samples=openSandboxEntries(client,owner,'tournament',resource,()=>active()&&plan?.id===resource,button,refresh=>{
        samples=null
        if(active()&&plan?.id===resource&&refresh){changed=true;void run(plan?.division,undefined,true)}
      },send)
    })
    dialog.querySelector<HTMLButtonElement>('[data-plan-delay]')?.addEventListener('click',click=>{if(!plan||busy||delay?.isOpen())return;delay=openWeatherDelay(client,owner,'tournament',event,active,send,click.currentTarget as HTMLButtonElement,changed=>{delay=null;if(active()&&changed)void run(plan?.division,undefined,true)})})
    dialog.querySelector<HTMLButtonElement>('[data-plan-operations]')?.addEventListener('click',click=>{if(!plan||busy||operations?.isOpen())return;operations=openTournamentOperations(client,owner,event,active,send,click.currentTarget as HTMLButtonElement,(changed,drawDivision)=>{operations=null;if(active()&&(changed||drawDivision))void run(drawDivision??plan?.division,undefined,true)},plan.division,(selection,trigger,closed)=>active()&&operations?.isOpen()?openTournamentPlan(client,owner,event,()=>active()&&!!operations?.isOpen(),send,trigger,closed,undefined,selection):null)})
    dialog.querySelector<HTMLButtonElement>('[data-plan-refresh]')?.addEventListener('click', event => { if (liveControl(event.currentTarget as HTMLButtonElement) && !(target && pending) && !requestEditorExit('refresh')) void run(target?.division ?? plan?.division, undefined, true) })
    if (!plan || !division) return
    const base = { division: division.id, revision: plan.revision }
    dialog.querySelector<HTMLSelectElement>('[data-plan-division]')?.addEventListener('change', event => {
      void run((event.currentTarget as HTMLSelectElement).value)
    })
    dialog.querySelector('[data-plan-review]')?.addEventListener('click', event => {
      if (!plan || review?.isOpen()) return
      review = openTournamentEntry(client, owner, active, plan.id, division.id, () => {
        review = null
        void run(division.id)
      }, send, event.currentTarget as HTMLElement, { allowCalendar: false, organizerOnly: true, backLabel: 'Back to draw' })
    })
    dialog.querySelector('[data-plan-trophy]')?.addEventListener('click', click => {
      if (trophy?.isOpen()) return
      trophy = openTournamentTrophy(client, owner, event, division.id, active, send,
        click.currentTarget as HTMLElement, () => { trophy = null }, practice?.trophy)
    })
    dialog.querySelector('[data-plan-confirm]')?.addEventListener('click', () => {
      confirm = true
      render()
      top()
      focus('h2')
    })
    dialog.querySelector('[data-plan-publish]')?.addEventListener('click', () => {
      void run(division.id, { ...base, action: 'publish' })
    })
    dialog.querySelectorAll<HTMLButtonElement>('[data-plan-edit]').forEach(button => {
      button.onclick = () => {
        if (!liveControl(button) || locked) return
        editor = matches.find(match => match.id === button.dataset.planEdit) ?? null
        slotDraft = editor ? { date: editor.date || plan!.date, time: editor.time, court: editor.court,reason:'' } : null
        slotOriginal = slotDraft ? { ...slotDraft } : null
        lastSlotField = null; slotReturnScroll = dialog.scrollTop
        render()
        top()
        focus('h2')
      }
    })
    dialog.querySelectorAll<HTMLButtonElement>('[data-plan-score]').forEach(button => {
      button.onclick = () => {
        if (!liveControl(button) || locked) return
        const match = matches.find(item => item.id === button.dataset.planScore)
        if (!match) return
        resultEditor = { match, draft: {
          outcome: match.outcome ?? 'played', score: match.score,
          side: match.winner ? (match.winner === match.a ? 'A' : 'B') : '',
        } }
        resultOriginal = { ...resultEditor.draft }; lastResultField = null; resultReturnScroll = dialog.scrollTop
        error = false
        notice = ''
        render()
        top()
        focus('h2')
      }
    })
    const scoreForm = dialog.querySelector<HTMLFormElement>('[data-plan-result-form]')
    if (scoreForm && resultEditor) {
      const model = resultEditor, draft = model.draft
      const currentForm = () => liveControl(scoreForm) && !locked && resultEditor === model && dialog.querySelector('[data-plan-result-form]') === scoreForm
      const read = () => {
        const fields = new FormData(scoreForm)
        model.award=fields.has('award')
        const outcome = fields.get('outcome')
        const side = fields.get('side')
        draft.outcome = outcome === 'walkover' || outcome === 'retirement' ? outcome : 'played'
        if (fields.has('side')) draft.side = side === 'A' || side === 'B' ? side : ''
        if (fields.has('score')) draft.score = String(fields.get('score') ?? '')
      }
      for (const name of ['input','change','focusin']) scoreForm.addEventListener(name,event => {
        if (!currentForm()) return
        const field=event.target
        if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement) && ['outcome','side','score'].includes(field.name)) { lastResultField=field; read() }
      })
      scoreForm.querySelector('[name="outcome"]')?.addEventListener('change', event => {
        if (!currentForm()) return
        lastResultField=event.currentTarget as HTMLSelectElement
        read()
        render()
        focus('[name="outcome"]')
      })
      scoreForm.onsubmit = event => {
        event.preventDefault()
        if (!resultEditor || !currentForm()) return
        read()
        try {
          const result = readTournamentScore({
            outcome: draft.outcome, score: draft.outcome === 'walkover' ? '' : draft.score,
            ...(draft.outcome !== 'played' ? { side: draft.side } : {}),
          })
          const { id, a, b } = resultEditor.match
          void run(division.id, { ...base, action: 'result', match: id, sides: [a, b], result })
        } catch (failure) {
          formAlert(failure instanceof Error ? failure.message : 'Check the match result.')
        }
      }
    }
    const form = dialog.querySelector<HTMLFormElement>('[data-plan-form]')
    if (form && editor) {
      const matchId = editor.id
      const currentForm = () => liveControl(form) && !locked && editor?.id === matchId && dialog.querySelector('[data-plan-form]') === form
      const readDraft = () => {
        const fields = new FormData(form)
        slotDraft = { date: String(fields.get('date') ?? ''), time: String(fields.get('time') ?? ''), court: String(fields.get('court') ?? ''),reason:String(fields.get('reason')??'') }
        const preview=form.querySelector<HTMLElement>('[data-slot-change]')
        if(preview&&slotOriginal&&plan){
          const {date,time,court}=slotDraft
          preview.textContent=date&&time&&court.trim()&&form.matches(':valid')
            ?slotChange({...slotOriginal,zone:plan.zone},{date,time,court:court.trim(),zone:plan.zone}):''
        }
      }
      for (const name of ['input', 'change', 'focusin']) form.addEventListener(name, event => {
        if (!currentForm()) return
        const field = event.target
        if (field instanceof HTMLInputElement && ['date', 'time', 'court','reason'].includes(field.name)) { lastSlotField = field; readDraft() }
      })
      const currentMatch = matches.find(match => match.id === editor?.id)
      form.onsubmit = event => {
        event.preventDefault()
        if (!editor || !currentForm()) return
        readDraft()
        const fields = Object.fromEntries(new FormData(form))
        try {
          const slot = readTournamentSlot({date:fields.date,time:fields.time,court:fields.court}),reason=String(fields.reason??'').trim()
          void run(division.id, { ...base, action: 'slot', match: editor.id, slot,...(reason?{reason}:{}) })
        } catch {
          formAlert('Choose a valid date, start time and court.')
        }
      }
      if (currentMatch?.court) dialog.querySelector<HTMLButtonElement>('[data-plan-clear]')?.addEventListener('click', event => {
        if (liveControl(event.currentTarget as HTMLButtonElement) && !locked){readDraft();const reason=slotDraft?.reason.trim();void run(division.id, { ...base, action: 'slot', match: currentMatch.id, slot: null,...(reason?{reason}:{}) })}
      })
    }
    dialog.querySelector('[data-plan-retry]')?.addEventListener('click', () => {
      if (pending) void run(pending.division, pending)
    })
  }

  dialog.oncancel = event => { event.preventDefault(); back() }
  document.body.append(dialog)
  dialog.showModal()
  void run(target?.division)
  return { dispose, back, isOpen: () => !disposed }
}

function matchForm(match: TournamentMatch, plan: TournamentPlan, locked: boolean, canClear: boolean, draft: SlotDraft = { date: match.date || plan.date, time: match.time, court: match.court,reason:'' }, reschedule=false) {
  return `${reschedule?`<div class="tournament-slot-current"><small>Current assignment</small><p title="${html(formatCalendarDay(match.date))}">${html([new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(new Date(match.date+'T12:00:00Z')),formatTournamentEventTime(match.time),tournamentCourtLabel(match.court)].join(' · '))}</p></div>`:''}<form data-plan-form>
    <fieldset class="entry-fields" ${locked ? 'disabled' : ''}><legend>${html(match.a)} vs ${html(match.b)}</legend>
      <label>Date<input type="date" name="date" min="${html(plan.date)}" value="${html(draft.date)}" required></label>
      <label>Start time<input type="time" name="time" value="${html(draft.time)}" required></label>
      <label>Court<input type="text" name="court" value="${html(draft.court)}" maxlength="40" placeholder="Court 1" required></label>
      ${match.date||match.time||match.court?`<label>Reason for the change <span class="rating-context">Optional</span><input type="text" name="reason" value="${html(draft.reason)}" maxlength="200" placeholder="e.g. Rain delay or court closure"></label>`:''}
    </fieldset>
    ${reschedule?'<p class="event-shift" data-slot-change role="status"></p>':''}
    <button type="submit" ${locked ? 'disabled' : ''}>Save time and court</button>
    ${canClear ? `<button type="button" class="secondary" data-plan-clear ${locked ? 'disabled' : ''}>Clear assignment</button>` : ''}
  </form>`
}

function resultForm(editor: ResultEditor, locked: boolean, last:boolean, privateEvent:boolean) {
  const { match, draft } = editor
  return `<form data-plan-result-form>
    <fieldset class="entry-fields" ${locked ? 'disabled' : ''}><legend>${html(match.a)} vs ${html(match.b)}</legend>
      <label>Outcome<select name="outcome">
        ${Object.entries({ played: 'Played', walkover: 'Walkover', retirement: 'Retirement' }).map(([value, label]) =>
          `<option value="${value}"${value === draft.outcome ? ' selected' : ''}>${label}</option>`).join('')}
      </select></label>
      ${draft.outcome !== 'played' ? `<label>Winner<select name="side" required>
        <option value="">Choose the winner</option>
        <option value="A"${draft.side === 'A' ? ' selected' : ''}>${html(match.a)}</option>
        <option value="B"${draft.side === 'B' ? ' selected' : ''}>${html(match.b)}</option>
      </select></label>` : ''}
      ${draft.outcome === 'walkover' ? '' :
        `<label>${draft.outcome === 'retirement' ? 'Score when play stopped (optional)' : 'Set scores'}
          <input name="score" type="text" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false"
            value="${html(draft.score)}" placeholder="${draft.outcome === 'retirement' ? '6-4, 2-1' : '6-4, 7-5'}">
        </label><p>Enter ${html(match.a)}’s games first in each set.</p>`}
    </fieldset>
    ${last?`<div class="title-finish">
      <label><input type="checkbox" name="award" aria-describedby="title-finish-note" ${editor.award?'checked':''} ${locked?'disabled':''}>
      <strong>${privateEvent?'Award a sample trophy':'Award champion trophy'}</strong></label>
      <small id="title-finish-note">Award on save unless there’s a tie. Withdraw the trophy before changing the winner.${privateEvent?' Stays in this event.':''}</small>
    </div>`:''}
    <button type="submit" ${locked ? 'disabled' : ''}>Save result</button>
  </form>`
}
