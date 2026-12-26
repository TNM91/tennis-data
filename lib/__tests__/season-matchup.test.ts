import {describe,it,expect,vi} from 'vitest'
import type {TeamResultEntry,TeamResults} from '../team-results-contract'
import type {SeasonDesk} from '../team-season-hub'
import {completeSeason} from '../../mobile/src/season-history'
import {opponentHistory,meetingsHtml} from '../../mobile/src/season-matchup'
import {seasonStats} from '../../mobile/src/team-season'
import {lineupPreview} from '../../mobile/src/season-lineup'
import {suggestPair,tryPair} from '../../mobile/src/season-performance'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const match={opponent:'South Aces',date:'2027-03-22',time:'19:00',facility:'Park',timeZone:'America/Chicago'}
const members=['Alex','Casey','Jo <3','Riley'].map((name,i)=>({id:id(i),name}))
function entry(i:number):TeamResultEntry{
 return {fixtureId:id(i+100),match:{...match,date:'2027-02-'+String(i+1).padStart(2,'0'),opponent:i===0?'south   ACES':'North Aces'},
  score:{revision:id(i+200),won:1,lost:0,courtScores:['6-3 6-4'],courtPlayers:[[members[0],members[i?1:2]]]}}
}
const all=Array.from({length:21},(_,i)=>entry(i))
const recent:TeamResults={canEdit:true,entries:all.slice(1),more:true,record:{wins:21,losses:0,ties:0}}
const page=(entries=all.slice(0,20),more=true)=>({canEdit:true,entries,more})

describe('Captain season coverage',()=>{
 it('loads all posted results in order and skips extra reads for short seasons',async()=>{
  const read=vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(page([all[20]],false))
  const full=await completeSeason(recent,read)
  expect(full.entries).toHaveLength(21)
  expect(full.more).toBe(false)
  expect(read.mock.calls).toEqual([[undefined],[id(119)]])
  expect(await completeSeason(full,read)).toBe(full)
  expect(read).toHaveBeenCalledTimes(2)
  await expect(completeSeason({...recent,canEdit:false},read)).rejects.toThrow()
  expect(read).toHaveBeenCalledTimes(2)
 })
 it('refuses a dropped page, a repeated cursor, lost access, a changed result or an incorrect overall tally',async()=>{
  for(const last of [page([],false),page([all[19]],false),{...page([],false),canEdit:false},
   page([{...all[20],score:{...all[20].score!,revision:id(501)}}],false),
   page([{...all[20],score:{revision:id(220),won:0,lost:1}}],false)]){
   const read=vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(last)
   await expect(completeSeason(recent,read)).rejects.toThrow()
   expect(read).toHaveBeenCalledTimes(2)
  }
 })
})

describe('Upcoming match decisions',()=>{
 const history=seasonStats({...recent,entries:all.slice(0,3),more:false})
 const desk:SeasonDesk={rows:[{id:id(80),match,choice:null,counts:null}],members,contacts:[],
  replies:members.map(m=>({memberId:m.id,matchId:id(80),choice:'in'}))}
 it('matches exact labels across case and spaces, excludes future meetings, and ignores placeholders',()=>{
  const meetings=opponentHistory(match,history)
  expect(meetings?.rows.map(e=>e.fixtureId)).toEqual([id(100)])
  expect(meetingsHtml(meetings)).toContain('Won 1–0')
  expect(opponentHistory({...match,opponent:'south ace'},history)?.rows).toHaveLength(0)
  expect(opponentHistory({...match,date:'2027-01-01'},history)?.rows).toHaveLength(0)
  expect(opponentHistory({...match,opponent:'TBD'},history)).toBeUndefined()
  expect(history.pairs[0].ids).toEqual([id(0),id(1)])
 })
 it('weights the rematch alongside the whole season and rechecks evidence at handoff',()=>{
  const strong=seasonStats({...recent,entries:all,more:false})
  expect(opponentHistory(match,strong)?.pairs[0].ids).toEqual([id(0),id(1)])
  const meetings=opponentHistory(match,history)!
  const replies={own:null,lineupRoster:members.map(m=>({...m,choice:'in' as const}))}
  const plan=suggestPair(history.pairs,'r',replies,meetings.together)!
  expect(plan.ids).toEqual([id(0),id(2)])
  expect(plan.against).toEqual({wins:1,played:1})
  expect(tryPair(plan,history.pairs,'r',replies,meetings.together)?.[0].players).toEqual(plan.ids)
  expect(tryPair(plan,history.pairs,'r',replies,new Map())).toBeUndefined()
 })
 it('explains the rematch, compares rotating and captain drafts, and respects availability',()=>{
  const preview=lineupPreview(desk,new Map(),history)
  const best=preview(id(80),2,0,false)
  expect(best.suggested?.[0].players).toEqual([id(0),id(2)])
  expect(best.html).toContain('1W · 0L vs this team')
  expect(best.html).toContain('Compare lineups · 1 court differs')
  expect(best.html).toContain('Jo &lt;3')
  expect(best.html).not.toContain('Jo <3')
  const rotation=preview(id(80),2,0,true)
  expect(rotation.suggested?.[0].players).toEqual([id(3),id(2)])
  const saved={courts:rotation.suggested!,filled:2,size:2,changed:false}
  const locked=preview(id(80),2,0,false,saved)
  expect(locked.html).toContain('My draft')
  expect(locked.pairings).toEqual(saved.courts)
  const changed={...desk,replies:desk.replies.map((r,i)=>i===2?{...r,choice:'maybe' as const}:r)}
  expect(lineupPreview(changed,new Map(),history)(id(80),2,0,false).pairings?.[0].players).toEqual([id(0),id(1)])
  expect(lineupPreview(desk,new Map([[id(1),'doubles']]),history)(id(80),2,0,false).pairings?.[0].players).toEqual([id(0),id(1)])
 })
})
