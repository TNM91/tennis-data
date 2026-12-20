import type { SupabaseClient } from '@supabase/supabase-js'
import {bindMedalCard} from './practice-medal-card'
import { medalHtml } from './practice-awards'
import { html } from './match-details'
import { loadTeamRoom, type TeamScope } from './team-room-data'
import { TeamChatDraft, postTeamChat } from './team-chat-send'


export function practiceCelebration(earned: (Parameters<typeof medalHtml>[0] & { name:string; achievement?:string })[], client: SupabaseClient,
  owner: string, active: () => boolean, coachAward?: { verify: () => Promise<boolean> }) {
  const panel = document.createElement('section')
  panel.className = 'practice-win'
  panel.setAttribute('aria-label', coachAward ? 'Coach achievement' : 'Practice achievement')
  const names = coachAward ? earned[0].name : earned.map(item => item.tier + ' ' + item.name).join(' + ')
  const message = coachAward ? 'My coach awarded me ' + names + ' in TenAceIQ! 🏅' : 'I unlocked ' + names + ' in TenAceIQ! 🏆'
  panel.innerHTML = `<div role="status" tabindex="-1"><span aria-hidden="true">${earned.map(medalHtml).join('')}</span><small>${coachAward ? 'Medal from your coach' : earned.length === 1 ? 'Trophy unlocked' : earned.length + ' trophies unlocked'}</small><h2>${html(names)}</h2></div>
    ${coachAward?'':`<div class="practice-reasons">${earned.map(item=>item.achievement?`<p>${earned.length>1?`<strong>${html(item.name)}</strong> `:''}${html(item.achievement)}</p>`:'').join('')}</div>
    <details data-medal-preview><summary>Preview medal graphic</summary>
      <button type="button" hidden>Share graphic</button>
      <p role="status"></p>
    </details>`}
    <button type="button" data-preview>Share in team chat</button>
    <div data-review hidden><p></p><label>Team · General<select></select></label>
    <button type="button" data-send disabled>Send to team</button>
    <button type="button" class="secondary" data-cancel>Cancel</button></div>
    <p role="status" data-result></p>`
  const preview = panel.querySelector<HTMLButtonElement>('[data-preview]')!
  const review = panel.querySelector<HTMLElement>('[data-review]')!
  const select = panel.querySelector('select')!
  const send = panel.querySelector<HTMLButtonElement>('[data-send]')!
  const cancel = panel.querySelector<HTMLButtonElement>('[data-cancel]')!
  const result = panel.querySelector<HTMLElement>('[data-result]')!
  const current = () => active() && panel.isConnected
  if(!coachAward)bindMedalCard(panel,owner,current,earned)
  let teams: TeamScope[] = []
  let draft: TeamChatDraft | undefined
  review.querySelector('p')!.textContent = message
  preview.onclick = async () => {
    if (!current() || preview.disabled) return
    preview.disabled = true
    result.textContent = 'Finding your teams…'
    try {
      const data = await loadTeamRoom(client, owner, current)
      if (!current()) return
      teams = data.teams.filter(team => !team.chatRoomId)
      if (!teams.length) { result.textContent = 'Join a team to share this trophy.'; return }
      select.replaceChildren(new Option('Choose a team', ''), ...teams.map((team, i) =>
        new Option([team.teamName, team.leagueLabel || team.leagueName, team.flight].filter(Boolean).join(' · '), String(i))))
      preview.hidden = true
      review.hidden = false
      result.textContent = 'Only this message will be shared.'
      select.focus()
    } catch {
      if (current()) result.textContent = 'Teams unavailable. Try again.'
    } finally { preview.disabled = false }
  }
  select.onchange = () => {
    send.disabled = !select.value
    result.textContent = select.value ? 'To ' + select.selectedOptions[0].text + ' · General' : 'Only this message will be shared.'
  }
  cancel.onclick = () => {
    if (draft?.sending) return
    review.hidden = true
    preview.hidden = false
    send.disabled = true
    result.textContent = draft?.pending ? 'Check team chat before sharing again.' : ''
    if (draft?.pending) preview.hidden = true
    else preview.focus()
  }
  send.onclick = async () => {
    const team = teams[select.selectedIndex - 1]
    if (!current() || !team || send.disabled) return
    if (!draft) {
      const { teamName, leagueName, flight } = team
      draft = new TeamChatDraft(action => postTeamChat(client, owner, current, { teamName, leagueName, flight }, action))
      draft.text = message
    }
    send.disabled = cancel.disabled = select.disabled = true
    result.textContent = 'Sending…'
    if (coachAward) {
      const valid = await coachAward.verify().catch(() => null)
      if (!current()) return
      if (!valid) {
        result.textContent = valid === null ? 'Couldn’t confirm this medal. Try again.' : 'This award changed. Reopen your coach feedback.'
        if (valid === false) {
          review.hidden = true
          draft.dispose()
          return
        }
        send.disabled = false
        cancel.disabled = false
        select.disabled = Boolean(draft.pending)
        if (!draft.pending) draft = undefined
        return
      }
    }
    const sent = await draft.submit()
    if (!current()) return
    if (sent) {
      review.hidden = true
      result.textContent = 'Shared with ' + team.teamName + ' · General.'
      return
    }
    result.textContent = draft.notice
    send.disabled = cancel.disabled = false
    select.disabled = Boolean(draft.pending)
    send.textContent = draft.pending ? 'Retry same message' : 'Send to team'
    if (!draft.pending) draft = undefined
  }
  return panel
}
