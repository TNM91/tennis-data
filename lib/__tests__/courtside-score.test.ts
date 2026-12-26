import { describe, expect, it } from 'vitest'
import type { TeamResultEntry } from '../team-results-contract'
import type { CourtDraft } from '../../mobile/src/team-score-drafts'
import { chatRecapHtml, courtProgress, nextOpenCourt, recapPreview, readTeamRecap, teamRecapDraft } from '../../mobile/src/courtside-score'
import { recapData, recapText, scoreRequestText } from '../captain-score-check'

const draft = (score: string, outcome: CourtDraft['outcome'] = 'played'): CourtDraft => ({ score, outcome, players: [] })
const fixture: TeamResultEntry = {
  fixtureId: 'match-private',
  match: { opponent: '<Volley> Club', date: '2026-11-01', time: '18:00', timeZone: 'America/Chicago', facility: 'Private venue' },
  score: {
    revision: 'revision-private', won: 1, lost: 1, courtScores: ['6-4, 4-6, 10-8', 'L-DEFAULT'],
    courtPlayers: [[{ name: 'Jo', id: 'player-private' }], []],
  },
}

describe('captain courtside scoring', () => {
  it('counts only decided courts and defaults selected from the result menu', () => {
    const progress = courtProgress([draft('6-4 4-6 10-8'), draft(''), draft('6-4'), draft('3-6 6-7(5)'),
      draft('W-DEFAULT'), draft('', 'W-DEFAULT'), draft('6-1 6-2', 'L-DEFAULT')])
    expect(progress).toEqual({
      won: 2, lost: 2, remaining: 3, labels: ['Won', 'Open', 'Finish', 'Lost', 'Finish', 'Won', 'Lost'],
    })
  })
  it('skips scored courts, wraps to unfinished courts and stops once complete', () => {
    const labels = courtProgress([draft('6-4'), draft('6-0 6-1'), draft(''), draft('', 'L-DEFAULT')]).labels
    expect(nextOpenCourt(labels, 0)).toBe(2)
    expect(nextOpenCourt(labels, 2)).toBe(0)
    expect(nextOpenCourt(['Won', 'Open'], 1)).toBe(1)
    expect(nextOpenCourt(['Won', 'Lost'], 1)).toBe(-1)
  })
  it('keeps names, identifiers and venue out of both recap formats and escapes the preview', () => {
    const recap = recapData('A & B', fixture)
    const brief = recapText(recap, false)
    const full = recapText(recap, true)
    expect(brief).toContain('Tied 1–1 on courts')
    expect(brief).not.toMatch(/Court 1|6-4|default/)
    expect(full).toContain('6-4, 4-6, 10-8')
    expect(full).toContain('Lost by default')
    expect(full + brief + JSON.stringify(recap)).not.toMatch(/private|Jo|venue/i)
    expect(recapPreview(recap, true)).toContain('A &amp; B vs &lt;Volley&gt; Club')
    expect(recapPreview(recap, false)).not.toContain('<ol>')
    expect(scoreRequestText('A & B', fixture, false)).not.toMatch(/private|Jo|venue|6-4/i)
    expect(scoreRequestText('A & B', fixture, true)).toContain('6-4, 4-6, 10-8')
  })
  it('requires a posted score and never invents courts for a totals-only result', () => {
    expect(() => recapData('Team', { ...fixture, score: null })).toThrow()
    const recap = recapData('Team', { ...fixture, score: { revision: 'private', won: 4, lost: 2 } })
    expect(recapText(recap, true)).toEqual(recapText(recap, false))
    expect(recapPreview(recap, true)).not.toContain('<ol>')
  })
  it('keeps the team link and corrected result, including a default, without private fields',()=>{
    const recap=recapData('A & B',fixture)
    const body=teamRecapDraft('A & B',recap,true,true)
    expect(body).toContain('updated result: tied 1–1')
    expect(body).not.toMatch(/Jo|private|venue|get-app/)
    const parsed=readTeamRecap(body,'A & B')!
    expect(parsed.matchLabel).toBe('<Volley> Club on Sunday, November 1, 2026')
    expect(parsed.updated).toBe(true)
    expect(parsed.courts).toEqual(recap.courts)
    const card=chatRecapHtml(parsed)
    expect(card).toContain('Lost by default')
    expect(card).toContain('A &amp; B')
    expect(card).not.toContain('<Volley>')
    const summary=teamRecapDraft('A & B',recap,false)
    expect(summary).not.toMatch(/Court 1|default|6-4|updated result/)
    expect(readTeamRecap(summary,'A & B')?.courts).toEqual([])
    expect(chatRecapHtml(readTeamRecap(summary,'A & B')!)).not.toContain('<details>')
  })
  it('leaves changed or inconsistent messages as ordinary chat text',()=>{
    const body=teamRecapDraft('Aces',recapData('Aces',fixture),true)
    for(const invalid of [body+'\nExtra note',body.replace('Court 2','Court 1'),body.replace('tied','won'),
       body.replace('Lost by default','Won by default'),body.replace('Lost by default','<svg>'),
       body.split('\n').slice(0,2).join('\n')])expect(readTeamRecap(invalid,'Aces')).toBeUndefined()
    expect(readTeamRecap(body,'Other team')).toBeUndefined()
  })
})
