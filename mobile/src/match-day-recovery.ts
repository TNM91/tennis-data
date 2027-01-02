import type { MatchDay } from '../../lib/team-match-day'
import { matchScoreSlot } from './match-day-drafts'
import { scoreForms } from './match-score-pad'
import type { TeamScoreDraftSession } from './team-score-drafts'
import { html } from './html'

export function mountDraftRecovery(host: HTMLElement, session: TeamScoreDraftSession, key: string, version: string,
  day: MatchDay, labels: string[], active: () => boolean) {
  const drafts = session.matchDay
  const forms = [...host.querySelectorAll<HTMLFormElement>(scoreForms)].map(form => {
    const court = Number(form.dataset.final ?? form.dataset.line)
    const kind = form.dataset.board === 'report' ? 'report' : form.dataset.board === 'games' ? 'games' : 'final'
    return { form, slot: matchScoreSlot(key, version, day, court, kind) }
  })
  drafts.reconcile(key, forms.map(f => f.slot))
  const list = document.createElement('div')
  list.className = 'day-drafts'
  host.querySelector('.md-tally')!.before(list)
  for (const { form, slot } of forms) {
    const field = form.querySelector('input')!
    const section = form.closest('details')!
    const original = field.defaultValue
    const label = labels[slot.court - 1] + ' · ' + (slot.kind === 'games' ? 'Live games' : 'Final score')
    let draft = drafts.find(slot, original)
    if (draft && !draft.stale) field.value = draft.score
    let comparison: HTMLDivElement | undefined
    if (draft?.stale) {
      comparison = document.createElement('div')
      comparison.className = 'day-compare'
      comparison.innerHTML = `<small>Previous draft</small><strong>${html(draft.score)}</strong>
        <small>${original ? 'Current score' : 'Latest update'}</small><strong>${html(original || 'No score yet')}</strong>
        <span>Check the court before making a correction.</span>`
      form.prepend(comparison)
    }
    let resume: HTMLButtonElement | undefined, local: HTMLDivElement | undefined
    function show() {
      resume?.remove()
      if (!draft || !section.open) { local?.remove(); local = undefined }
      if (!draft) return
      if (!section.open) {
        const action = draft.stale ? 'Compare' : 'Resume'
        resume ??= document.createElement('button')
        resume.type = 'button'
        resume.className = 'secondary day-resume'
        resume.onclick = () => {
          if (!active()) return
          section.open = true
          section.querySelector('summary')?.focus({ preventScroll: true })
          section.scrollIntoView({ block: 'start' })
        }
        resume.dataset.stale = String(draft.stale)
        resume.innerHTML = `<span>${draft.stale ? 'Court changed' : 'Private draft'}</span>
          <b>${html(label)}</b><strong>${html(draft.score)}</strong><em>${action} <span aria-hidden="true">›</span></em>`
        list.append(resume)
        return
      }
      const copy = draft.stale ? 'Previous draft only' :
        session.canPersist() ? 'Private draft · This device' : 'Private draft · This session only'
      // An ordinary score tap changes the draft value, not its controls.
      if (local?.querySelector('small')?.textContent === copy) return
      const status = local ??= document.createElement('div')
      status.className = 'day-local'
      if (!status.parentNode) form.append(status)
      status.innerHTML = `<small>${html(copy)}</small><button type="button">Discard draft</button>`
      status.querySelector('button')!.onclick = () => {
        if (!active()) return
        status.innerHTML = '<small>Discard this draft?</small><button type="button">Keep</button><button type="button">Discard</button>'
        const [keep, discard] = status.querySelectorAll('button')
        keep.focus()
        keep.onclick = () => { show(); status.querySelector('button')?.focus() }
        discard.onclick = () => {
          if (!active()) return
          drafts.remove(slot)
          void session.flush()
          draft = undefined
          comparison?.remove()
          form.reset()
          show()
          section.querySelector('summary')?.focus()
        }
      }
    }
    function edit() {
      if (!active() || !form.isConnected) return
      drafts.edit(slot, field.value, original)
      draft = drafts.find(slot, original)
      show()
    }
    field.addEventListener('input', edit)
    field.addEventListener('scoretap', edit)
    section.addEventListener('toggle', () => {
      if (!section.open) void session.flush()
      show()
    })
    show()
  }
  void session.flush()
}
