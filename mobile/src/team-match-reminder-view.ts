import {matchReminderData, ReminderChanged} from './team-match-reminder-data'
import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCalendarDay} from '../../lib/calendar-date'
import {type MatchReminderReview, type MatchReminderSend} from '../../lib/native-team-match-reminder-contract'
import {type ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {html} from './match-details'
import type {TeamMatchRoom} from './team-room-data'
import websiteUi from '../generated/website-ui.json'

export function openTeamMatchReminder(client: SupabaseClient, owner: string, room: TeamMatchRoom,
  revision: string, match: ReviewedNextMatch, current: () => boolean, onBack: (sent: boolean) => void,
  lineupVersion?: string, revisedIds?: ReadonlySet<string>, season=false) {
  const dialog = document.createElement('dialog')
  dialog.className = 'captain-lineup-dialog training-dialog practice-reminder-dialog match-reminder-dialog'
  dialog.setAttribute('aria-label', lineupVersion ? 'Court assignment reminder' : 'Match RSVP reminder')
  let disposed = false, busy = false, stale = false
  let review: MatchReminderReview | null = null, pending: MatchReminderSend | null = null, count: number | null = null
  let notice = ''

  const active = () => !disposed && current()
  const dispose = () => { disposed = true; dialog.remove() }
  const close = () => {
    if (busy || !active()) return
    dispose()
    onBack(count !== null || review?.alreadySent === true)
  }
  const focus = () => dialog.querySelector<HTMLElement>('h1')?.focus({preventScroll: true})

  const data = matchReminderData(client,owner,room,revision,active,lineupVersion,season)

  async function load() {
    if (!active() || busy) return
    busy = true
    review = null
    pending = null
    stale = false
    notice = ''
    render()
    try {
      const value = await data.review()
      const recipients = value.recipients
      review = {alreadySent: value.alreadySent, recipients: revisedIds ? recipients.filter(item => revisedIds.has(item.id)) : recipients}
    } catch (error) {
      notice = error instanceof ReminderChanged ? lineupVersion
        ? 'The match or published lineup changed. Close this reminder and check the latest assignments.'
        : 'This match is no longer available for reminders. Check the latest match.'
        : 'Couldn’t check recipients. Refresh to try again.'
    } finally {
      busy = false
      render()
      if (active()) focus()
    }
  }

  async function send() {
    if (!active() || busy || stale || count !== null || !review?.recipients.length || review.alreadySent) return
    pending ??= {requestId: crypto.randomUUID(), recipientIds: review.recipients.map(item => item.id)}
    busy = true
    notice = ''
    render()
    try {
      count = await data.send(pending)
    } catch (error) {
      stale = error instanceof ReminderChanged
      notice = stale ? 'The match or recipient list changed, or a reminder was already sent. Refresh before sending.'
        : 'Send could not be confirmed. Retry this same reminder to check it.'
    } finally {
      busy = false
      render()
      if (active()) focus()
    }
  }

  function render() {
    if (!active()) return
    const recipients = review?.recipients ?? []
    dialog.innerHTML = `<header class="practice-reminder-heading"><span aria-hidden="true">${websiteUi.icons.alerts}</span>
      <h1 tabindex="-1">${count !== null ? 'Reminder sent' : lineupVersion ? 'Remind players' : 'Match reminder'}</h1></header>
      <section class="practice-reminder-context"><h2>vs ${html(match.opponent)}</h2><p>${html(formatCalendarDay(match.date, false))}</p></section>
      ${count !== null ? `<section class="practice-reminder-outcome"><p>Reminder added to Updates for ${count} ${count === 1 ? 'teammate' : 'teammates'}.</p></section>`
        : review?.alreadySent ? `<section class="practice-reminder-outcome"><p>A reminder was already sent for this ${lineupVersion ? 'published lineup' : 'match slot'}.</p></section>`
        : recipients.length ? `<section class="practice-reminder-recipients" aria-labelledby="match-reminder-recipients">
          <h2 id="match-reminder-recipients">${recipients.length} ${recipients.length === 1 ? 'teammate' : 'teammates'} to remind</h2>
          <p>${season ? 'One private reminder per season date. Anyone who replies before you send will be skipped.' : revisedIds ? 'Revised courts only. Sending uses the one private reminder for this published lineup.' : lineupVersion ? 'Players still awaiting confirmation get a private reminder in Updates.'
            : 'If they still haven’t replied when you send, they’ll get a reminder in Updates.'}</p>
          <ul role="list" aria-label="Reminder recipients">${recipients.map(item => {
            const initials = item.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
            return `<li><span class="practice-reminder-avatar" aria-hidden="true">${html(initials)}</span><strong>${html(item.name)}</strong></li>`
          }).join('')}</ul></section>`
        : review ? '<section class="practice-reminder-outcome"><p>No teammates are eligible for a reminder.</p></section>' : ''}
      <p role="status" aria-atomic="true">${html(busy ? pending ? 'Rechecking replies and sending…' : lineupVersion
        ? 'Checking court confirmations…' : 'Checking match replies…' : notice)}</p>
      <div class="practice-reminder-actions">
        ${recipients.length && count === null && !stale ? `<button type="button" data-send ${busy ? 'disabled' : ''}>${pending ? 'Retry same reminder' : 'Send reminder'}</button>` : ''}
        ${count === null && (stale || !pending && !recipients.length) && !review?.alreadySent ? `<button type="button" class="secondary" data-refresh ${busy ? 'disabled' : ''}>Refresh recipients</button>` : ''}
        <button type="button" class="secondary" data-close ${busy ? 'disabled' : ''}>${season ? 'Back to season' : lineupVersion ? 'Back to lineup' : 'Back to awaiting replies'}</button>
      </div>`
    dialog.querySelector('[data-send]')?.addEventListener('click', () => { void send() })
    dialog.querySelector('[data-refresh]')?.addEventListener('click', () => { void load() })
    dialog.querySelector('[data-close]')?.addEventListener('click', close)
  }

  dialog.oncancel = event => { event.preventDefault(); close() }
  document.body.append(dialog)
  render()
  dialog.showModal()
  void load()
  focus()
  return {dispose, close, isOpen: () => !disposed}
}
