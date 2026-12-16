import {teamReplyLabels, type TeamMatchChoice, type TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {html} from './match-details'

export type MatchRosterFilter = 'all' | 'awaiting' | TeamMatchChoice

const filterLabels = {...teamReplyLabels, awaiting: 'Awaiting'} as const
const replyChoices = Object.keys(teamReplyLabels) as TeamMatchChoice[]
type RosterRow = {name: string; status: Exclude<MatchRosterFilter, 'all'>}

export function matchReplyRosterHtml(replies: TeamMatchReplies, expanded: boolean, canDraftReminder: boolean, canSendReminder: boolean) {
  if (!replies.team) return ''
  const totals = {in: 0, maybe: 0, out: 0, awaiting: replies.awaiting?.length ?? 0}
  for (const reply of replies.team) totals[reply.choice]++
  const choices: RosterRow['status'][] = replies.awaiting ? [...replyChoices, 'awaiting'] : replyChoices
  const rows: RosterRow[] = [
    ...(replies.awaiting ?? []).map(name => ({name, status: 'awaiting' as const})),
    ...replies.team.map(({name, choice}) => ({name, status: choice})),
  ]

  return `<div class="team-match-reply-roster" data-match-availability>
    <h4>Team availability</h4>
    <ul class="team-match-reply-counts" role="list" aria-label="Team availability totals">
      ${choices.map(choice => `<li><button type="button" class="secondary" data-match-roster-filter="${choice}"
        aria-controls="match-availability-roster" aria-pressed="false"><strong>${totals[choice]}</strong> <span>${filterLabels[choice]}</span></button></li>`).join('')}
    </ul>
    ${replies.rosterComplete === false ? '<p>Counts cover the teammates shown here.</p>' : ''}
    <details id="match-availability-roster" data-match-reply-roster ${expanded ? 'open' : ''}>
      <summary>View teammates</summary>
      <div class="team-match-roster-tools">
        <p data-match-roster-count aria-live="polite" aria-atomic="true"></p>
        <button type="button" class="secondary" data-match-roster-reset hidden>Show all teammates</button>
      </div>
      ${canSendReminder ? '<button type="button" class="secondary" data-match-roster-reminder hidden>Remind awaiting teammates</button>' : ''}
      <ul role="list" aria-label="Teammate availability">
        ${rows.map(({name, status}) => `<li data-match-roster-status="${status}"><strong>${html(name)}</strong>
          <span>${status === 'awaiting' ? 'Awaiting reply' : teamReplyLabels[status]}</span></li>`).join('')}
      </ul>
      <p data-match-roster-empty hidden></p>
    </details>
    ${canDraftReminder ? '<button type="button" class="secondary" data-draft-match-reminder>Draft team reminder</button>' : ''}
  </div>`
}

export function setMatchRosterFilter(host: HTMLElement, filter: MatchRosterFilter) {
  for (const button of host.querySelectorAll('[data-match-roster-filter]')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-match-roster-filter') === filter))
  }

  const rows = host.querySelectorAll<HTMLElement>('[data-match-roster-status]')
  let visible = 0
  for (const row of rows) {
    row.hidden = filter !== 'all' && row.dataset.matchRosterStatus !== filter
    if (!row.hidden) visible++
  }

  const count = host.querySelector<HTMLElement>('[data-match-roster-count]')!
  count.textContent = filter === 'all' ? '' : `Showing ${visible} of ${rows.length} teammates.`
  host.querySelector<HTMLButtonElement>('[data-match-roster-reset]')!.hidden = filter === 'all'
  const remind = host.querySelector<HTMLButtonElement>('[data-match-roster-reminder]')
  if (remind) remind.hidden = filter !== 'awaiting'
  const draft = host.querySelector<HTMLButtonElement>('[data-draft-match-reminder]')
  if (remind && draft) draft.hidden = filter === 'awaiting'
  const empty = host.querySelector<HTMLElement>('[data-match-roster-empty]')!
  empty.hidden = visible > 0
  empty.textContent = filter === 'all' ? 'Teammate availability will appear here.'
    : filter === 'awaiting' ? 'No teammates shown are awaiting a reply.'
    : `No teammates shown replied ${filterLabels[filter]}.`
}
