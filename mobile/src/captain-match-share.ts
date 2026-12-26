import { Share } from '@capacitor/share'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatCalendarDay } from '../../lib/calendar-date'
import { isTeamCourtDefault, teamCourtDefaults, teamResultOutcome, type TeamResultEntry } from '../../lib/team-results-contract'
import { html } from './match-details'
import { openPlayerChats, playerChatsForAccount } from './player-chats-view'
import websiteUi from '../generated/website-ui.json'

export function matchRecap(team: string, { match, score }: TeamResultEntry) {
  if (!score) throw Error('Post the score before sharing a recap.')
  const outcome = { wins: 'Won', losses: 'Lost', ties: 'Tied' }[teamResultOutcome(score)]
  return [
    team + ' vs ' + match.opponent,
    formatCalendarDay(match.date), outcome + ' ' + score.won + '–' + score.lost + ' on courts',
    ...(score.courtScores ?? []).map((value, index) =>
      'Court ' + (index + 1) + '  ·  ' + (isTeamCourtDefault(value) ? teamCourtDefaults[value] : value)),
  ].join('\n')
}

export function openCaptainShare(client: SupabaseClient, owner: string, current: () => boolean,
  kind: 'lineup' | 'result', text: string, onClose: () => void) {
  const dialog = document.createElement('dialog')
  const lineup = kind === 'lineup'
  const title = lineup ? 'Share with co-captain' : 'Share match recap'
  const invite = 'Join me on TenAceIQ\nhttps://www.tenaceiq.com/get-app'
  let chat: ReturnType<typeof openPlayerChats> | undefined
  let sharing = false
  dialog.className = 'team-invite-dialog captain-courtside'
  dialog.setAttribute('aria-label', title)
  dialog.innerHTML = `
    <div class="captain-head"><span aria-hidden="true">${lineup ? websiteUi.icons.leagues : websiteUi.icons.tournaments}</span>
      <small>${lineup ? 'Private draft' : 'Final score'}</small><h2 tabindex="-1">${title}</h2></div>
    <div class="captain-preview">${text.split('\n').map((line,i) => i===2 && !lineup ?
      '<strong>'+html(line)+'</strong>' : '<span>'+html(line)+'</span>').join('')}</div>
    <p>${lineup ? 'Share a copy with someone you trust. Only publishing changes your team’s courts.' :
      'Your private notes and player details stay out of the recap.'}</p>
    <div class="captain-channel">
      <label>My players<select data-captain-recipient disabled><option>Loading contacts…</option></select></label>
      <button type="button" data-captain-open disabled>Review in private chat</button>
    </div>
    <div class="captain-channel">
      ${lineup ? '' : '<label class="captain-invite"><input type="checkbox" data-captain-invite> Include the app download link</label><p data-invite-copy></p>'}
      <button type="button" class="secondary" data-captain-text>Text or share</button>
    </div>
    <p role="status"></p><button type="button" class="secondary" data-captain-back>Back to ${lineup ? 'lineup' : 'results'}</button>`
  const select = dialog.querySelector('select')!
  const open = dialog.querySelector<HTMLButtonElement>('[data-captain-open]')!
  const share = dialog.querySelector<HTMLButtonElement>('[data-captain-text]')!
  const link = dialog.querySelector<HTMLInputElement>('[data-captain-invite]')
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!
  const active = () => dialog.open && current()
  const dispose = () => { chat?.dispose(); dialog.remove() }
  const close = () => {
    if (chat?.isOpen()) { chat.back(); return }
    dispose()
    onClose()
  }
  dialog.oncancel = e => { e.preventDefault(); close() }
  dialog.querySelector<HTMLButtonElement>('[data-captain-back]')!.onclick = close
  document.body.append(dialog)
  dialog.showModal()
  dialog.querySelector('h2')!.focus()
  if (link) link.onchange = () => { dialog.querySelector<HTMLElement>('[data-invite-copy]')!.textContent = link.checked ? invite : '' }
  share.onclick = async () => {
    if (!active() || sharing || chat?.isOpen()) return
    sharing = share.disabled = true
    status.textContent = ''
    try {
      await Share.share({title, text: text + (link?.checked ? '\n\n' + invite : ''), dialogTitle: title})
    } catch (error) {
      if (active() && !/cancel|abort/i.test(String(error))) status.textContent = 'Couldn’t open sharing. Try again or use private chat.'
    } finally { sharing = share.disabled = false }
  }
  void playerChatsForAccount(client,owner,active).inbox().then(inbox => {
    if (!active()) return
    const people = inbox.contacts.filter(person => person.id !== owner)
    select.replaceChildren(new Option(people.length ? 'Choose a player' : 'No saved players', ''))
    for (const person of people) select.add(new Option(person.name, person.id))
    select.disabled = !people.length
    select.onchange = () => { open.disabled = !select.value }
    open.onclick = () => {
      if (!active() || sharing || chat?.isOpen() || !people.some(person => person.id === select.value)) return
      chat = openPlayerChats(client,owner,active,() => {
        chat = undefined
        if (active()) open.focus()
      },{closeToSource:true,captainDraft:{target:select.value,text}})
    }
  }).catch(() => {
    if (active()) select.replaceChildren(new Option('Contacts unavailable', ''))
  })
  return { close, dispose }
}
