import {describe, expect, it} from 'vitest'
import {recapData, scoreRequestText} from '../captain-score-check'
import type {TeamResultEntry} from '../team-results-contract'
import {captainStandouts, matchFigures, recapHighlights, shareRecapText} from '../../mobile/src/recap-highlights'
import {chatRecapHtml, readTeamRecap, recapPreview, teamRecapDraft} from '../../mobile/src/courtside-score'

const entry: TeamResultEntry = {
  fixtureId:'private-fixture',
  match:{opponent:'Visitors',date:'2026-11-01',facility:'Private court',time:'19:00',timeZone:'America/Chicago'},
  score:{revision:'private-revision',won:3,lost:1,
    courtScores:['W-DEFAULT','3-6, 6-2, 10-8','4-6, 3-6','6-2, 4-6, 1-0'],
    courtPlayers:[[],[{id:'private-id',name:'Mia <A>'},{id:'second-id',name:'Jo'}],[],[{name:'Unknown'}]]},
}
const recap=recapData('Aces',entry)
const pick=(score:string,won=true)=>recapHighlights([{label:'Court 1',won,score}])[0]?.title

describe('captain match highlights',()=>{
  it('keeps defaults and match tiebreaks out of sets and games, including 1–0 shorthand',()=>{
    expect(matchFigures(recap.courts)).toEqual([
      {label:'Full sets',us:2,them:4},{label:'Games',us:26,them:28},
      {label:'Match tiebreaks',us:2,them:0},{label:'Defaults',us:1,them:0},
    ])
    const lost=(score:string)=>({score,won:false,label:'Court 1'})
    expect(matchFigures([lost('7-6(4), 3-6, 8-10')])).toEqual([
      {label:'Full sets',us:1,them:1},{label:'Games',us:10,them:12},{label:'Match tiebreaks',us:0,them:1},
    ])
    expect(matchFigures([lost('Lost by default')])).toEqual([{label:'Defaults',us:0,them:1}])
    expect(matchFigures([lost('6-3, 6-4')])).toEqual([])
    expect(matchFigures([lost('2-6, 1-6'),lost('3-')])).toEqual([])
    expect(matchFigures([])).toEqual([])
  })
  it('shows match stats only with the courts and preserves the score-check format',()=>{
    const parsed=readTeamRecap(teamRecapDraft('Aces',recap,true),'Aces')!
    for(const view of [chatRecapHtml(parsed),captainStandouts('Aces',entry),recapPreview(recap,true)])
      expect(view).toContain('aria-label="Match breakdown"')
    expect(shareRecapText(recap,true)).toContain('Full sets 2–4 · Games 26–28 · Match tiebreaks 2–0 · Defaults 1–0')
    for(const view of [recapPreview(recap,false),shareRecapText(recap,false),scoreRequestText('Aces',entry,true),
      chatRecapHtml(readTeamRecap(teamRecapDraft('Aces',recap,false),'Aces')!)])
      expect(view).not.toMatch(/Match breakdown|Games 26|Sets 2/)
  })
  it('uses completed sets and distinguishes a comeback from a deciding tiebreak',()=>{
    expect(pick('4-6, 6-3, 7-6(3)')).toBe('Comeback win')
    expect(pick('6-7(4), 6-1, 12-10')).toBe('Comeback win')
    expect(pick('6-1, 3-6, 12-10')).toBe('Match tiebreak win')
    expect(pick('7-6(5), 6-7(4), 1-0')).toBe('Match tiebreak win')
    expect(pick('6-2, 3-6, 6-4')).toBe('Deciding set win')
    expect(pick('7-6(4), 7-6(5)')).toBe('Two tiebreaks won')
    expect(pick('6-0, 6-0')).toBe('No games dropped')
    expect(pick('6-2, 6-1')).toBe('Straight-set win')
  })
  it('does not credit defaults, losses, incomplete or invalid wins',()=>{
    for(const score of ['Won by default','W-DEFAULT','6-4, 3-','6-4, 6-2, 2-6','3-6, 4-6','7-7, 7-5',''])expect(pick(score)).toBeUndefined()
    expect(pick('6-0, 6-0',false)).toBeUndefined()
    const totals=recapData('Aces',{...entry,score:{revision:'new',won:3,lost:0}})
    expect(shareRecapText(totals,true)).toBe(shareRecapText(totals,false))
    expect(recapPreview(totals,true)).not.toContain('recap-highlights')
  })
  it('preserves the original court numbers and bounds duplicate highlights in a long result',()=>{
    const courts=Array.from({length:30},(_,index)=>({label:'Court '+(index+1),won:true,score:index===26?'6-0, 6-0':index===29?'1-6, 6-2, 6-2':'6-4, 6-3'}))
    expect(recapHighlights(courts).map(item=>item.index)).toEqual([29,26])
    expect(recapHighlights(courts.slice(0,20))).toHaveLength(1)
  })
  it('keeps confirmed player names in the captain wrap-up and the existing team message readable',()=>{
    const wrap=captainStandouts('Aces',entry)
    expect(wrap).toContain('Mia &lt;A&gt; &amp; Jo')
    expect(wrap).not.toMatch(/Unknown|private-id|<A>/)
    const body=teamRecapDraft('Aces',recap,true,true)
    const parsed=readTeamRecap(body,'Aces')!
    expect(parsed.updated).toBe(true)
    expect(parsed.courts).toEqual(recap.courts)
    const shared=shareRecapText(recap,true)
    expect(shared).toContain('Court 2 · Comeback win')
    expect(shared).toContain('Court 4 · Match tiebreak win')
    for(const output of [chatRecapHtml(parsed),recapPreview(recap,true),shared]) {
      expect(output).toContain('Comeback win')
      expect(output).not.toMatch(/Mia|Jo|Unknown|private|Chicago/i)
    }
    for(const output of [body,shareRecapText(recap,false),recapPreview(recap,false),scoreRequestText('Aces',entry,true)]) {
      expect(output).not.toMatch(/Comeback win|Match tiebreak win|Mia|Jo|Unknown|private|Chicago/i)
    }
  })
})
