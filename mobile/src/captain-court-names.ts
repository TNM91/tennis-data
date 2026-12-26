import { maxTeamResultCourts } from '../../lib/team-results-contract'
import { courtNameLimit, type CourtNames, type TeamScoreDraftSession } from './team-score-drafts'
import { html } from './match-details'
import websiteUi from '../generated/website-ui.json'

export function openCourtNames(drafts: TeamScoreDraftSession, key: string, label: string, courtCount: number,
  current: () => boolean, done: () => void) {
  const dialog = document.createElement('dialog')
  dialog.className = 'team-invite-dialog captain-courtside'
  dialog.setAttribute('aria-label', 'Courtside names')
  dialog.innerHTML = `
    <div class="captain-head"><span aria-hidden="true">${websiteUi.icons.teams}</span><small>Captain’s notes</small><h2 tabindex="-1">Courtside names</h2></div>
    <strong>${html(label)}</strong>
    <p>First names are fine. Enter both partners for doubles. Edit names later on this device.</p>
    <form><div data-names-list></div>
      <button type="button" class="secondary" data-more-names disabled>Add another court</button>
      <p>These notes clear when you sign out. Link teammates in Team results with Confirm who played.</p>
      <p role="status">Loading names…</p>
      <button type="submit" disabled>Save names</button>
      <button type="button" class="secondary" data-back>Cancel</button>
    </form>`
  const form = dialog.querySelector('form')!
  const list = dialog.querySelector<HTMLElement>('[data-names-list]')!
  const more = dialog.querySelector<HTMLButtonElement>('[data-more-names]')!
  const save = dialog.querySelector<HTMLButtonElement>('[type=submit]')!
  const back = dialog.querySelector<HTMLButtonElement>('[data-back]')!
  const status = dialog.querySelector<HTMLElement>('[role=status]')!
  const dispose = () => dialog.remove()
  const active = () => dialog.open && current()
  let saving = false
  const close = () => {
    if (saving) return
    dispose()
    done()
  }
  const add = (names?: CourtNames) => {
    const number = list.childElementCount + 1
    if (number > maxTeamResultCourts) return
    list.insertAdjacentHTML('beforeend', `<fieldset><legend>Court ${number}</legend>
      <label>Our side<input type="text" name="team" maxlength="${courtNameLimit}" autocomplete="off" autocapitalize="words"
        placeholder="Alex &amp; Sam" value="${html(names?.team ?? '')}"></label>
      <label>Opponents<input type="text" name="opponent" maxlength="${courtNameLimit}" autocomplete="off" autocapitalize="words"
        placeholder="Jordan &amp; Lee" value="${html(names?.opponent ?? '')}"></label></fieldset>`)
    more.hidden = number === maxTeamResultCourts
  }
  dialog.oncancel = event => { event.preventDefault(); close() }
  back.onclick = close
  document.body.append(dialog)
  dialog.showModal()
  dialog.querySelector('h2')!.focus()
  void drafts.load().then(() => {
    if (!active()) return
    const names = drafts.names(key)
    for (let i = 0; i < Math.max(1, names.length, courtCount); i++) add(names[i])
    status.textContent = ''
    save.disabled = more.disabled = false
  })
  more.onclick = () => {
    add()
    list.lastElementChild?.querySelector('input')?.focus()
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (!active() || save.disabled || saving) return
    const values = new FormData(form)
    const opponents = values.getAll('opponent')
    const names = values.getAll('team').map((team, i) => ({
      team: String(team).trim(), opponent: String(opponents[i]).trim(),
    }))
    saving = save.disabled = more.disabled = back.disabled = true
    for (const input of list.querySelectorAll('input')) input.readOnly = true
    drafts.setNames(key, names)
    await drafts.flush()
    if (!active()) return
    saving = back.disabled = false
    if (drafts.namesPersisted()) { close(); return }
    status.textContent = 'Names are available for this session only. Device storage is unavailable.'
    back.textContent = 'Done'
  }
  return { close, dispose }
}
