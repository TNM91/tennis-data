import {describe,it,expect,vi,afterEach} from 'vitest'
import {assignSeasonSpot,seasonLineupBook,reviewCourts} from '../../mobile/src/season-lineup-drafts'
import type {MatchLineupCourt} from '../team-match-lineup-contract'
import {readSeasonDesk,type SeasonDesk} from '../team-season-hub'
import {linkedPositions,locationChange,needsVenue,prepareDate,rosterGroups,seasonReadiness,singlesOptions} from '../../mobile/src/season-prep'
import {lineupPreview} from '../../mobile/src/season-lineup'
import {canActivatePlan,matchDayDraft} from '../../mobile/src/season-handoff'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const desk:SeasonDesk={
 rows:[{id:id(80),choice:null,counts:null,match:{date:'2099-05-01',opponent:'Aces',timeZone:'America/Chicago',time:'16:00',facility:'Tennis Park'}}],
 contacts:['M. Lee','Rios María','K Morgan'].map((player,i)=>({id:id(50+i),player,memberId:i===2?id(4):null,hasEmail:false,invited:i>0})),
 members:['Marie Lee','Mira Lee','María Ríos','Sky Brown','K Morgan','Robin Lane','CJ Hall'].map((name,i)=>({name,id:id(i)})),
 replies:(['in','in','maybe','in','out','in'] as const).map((choice,i)=>({matchId:id(80),memberId:id(i),choice})),
}
describe('Private season lineups',()=>{
 const courts:MatchLineupCourt[]=[{format:'singles',players:[id(0)]},{format:'doubles',players:[id(1),id(3)]}]
 const row=desk.rows[0]
 it('requires a fresh review if the shared version or approval changes before Match Day',()=>{
  const shared={id:row.id,version:id(66),author:id(0),approvedBy:id(1),courts}
  const snapshot={...desk,sharedLineups:[shared]}
  const empty={revision:null,nextMatch:null}
  const review=lineupPreview(snapshot,new Map(),undefined,false,empty)(row.id,3,1,false,{courts,filled:3,size:3,changed:false})
  expect(review.html).toContain('Matches the approved courts')
  expect(canActivatePlan(review.draft!,snapshot,empty)).toBe(true)
  for(const changes of [{version:id(67)},{approvedBy:undefined},{courts:courts.slice(0,1)}]){
   expect(canActivatePlan(review.draft!,{...desk,sharedLineups:[{...shared,...changes}]},empty)).toBe(false)
  }
  expect(canActivatePlan(review.draft!,desk,empty)).toBe(false)
 })
 function store(){
  const memory=new Map<string,string>()
  vi.stubGlobal('localStorage',{
   getItem:(key:string)=>memory.get(key)??null,
   setItem:(key:string,value:string)=>memory.set(key,value),
   removeItem:(key:string)=>memory.delete(key)
  })
  return memory
 }
 afterEach(()=>vi.unstubAllGlobals())
 it('swaps starters across courts, substitutes reserves and never assigns a player twice',()=>{
  const swap=assignSeasonSpot(courts,0,0,id(3))
  expect(swap.flatMap(c=>c.players)).toEqual([id(3),id(1),id(0)])
  const reserve=assignSeasonSpot(swap,1,1,id(5))
  expect(reserve.flatMap(c=>c.players)).toEqual([id(3),id(1),id(5)])
  const open=assignSeasonSpot(reserve,0,0,'')
  expect(assignSeasonSpot(open,0,0,id(1)).flatMap(c=>c.players)).toEqual([id(1),'',id(5)])
  expect(courts[0].players).toEqual([id(0)])
 })
 it('keeps drafts per date, team and owner without saving player names, contacts or replies',()=>{
  const memory=store()
  const later={...row,id:id(81),match:{...row.match,date:'2099-05-08'}}
  const two={...desk,rows:[row,later],replies:[...desk.replies,...desk.replies.map(r=>({...r,matchId:later.id}))]}
  const book=seasonLineupBook('captain','aces')
  expect(book.save(two,row.id,courts)).toBe(true)
  expect(book.save(two,later.id,courts.slice(1))).toBe(true)
  expect([...memory.values()].join('')).not.toMatch(/Marie|Ríos|choice|hasEmail/)
  expect(seasonLineupBook('other','aces').load(two).size).toBe(0)
  expect(seasonLineupBook('captain','other').load(two).size).toBe(0)
  const reopened=seasonLineupBook('captain','aces')
  expect(reopened.load(two).get(row.id)?.courts).toEqual(courts)
  expect(reopened.save(two,later.id,null)).toBe(true)
  expect(book.save(two,row.id,null)).toBe(false)
  expect([...book.load(two).keys()]).toEqual([row.id])
  expect(book.load({...desk,rows:[{...row,match:{...row.match,time:'18:30'}}]}).size).toBe(0)
  expect(book.load({...desk,rows:[]}).size).toBe(0)
 })
 it('keeps open spots when replies change, even during share or activation checks',()=>{
  const saved=reviewCourts(desk,row.id,courts)
  const fresh={...desk,replies:desk.replies.map(r=>r.memberId===id(0)?{...r,choice:'maybe' as const}:r)}
  const result=lineupPreview(fresh,new Map(),undefined,false,{revision:null,nextMatch:null})(row.id,4,0,true,saved)
  expect(result.pairings?.flatMap(c=>c.players)).toEqual(['',id(1),id(3)])
  expect(result.draft?.courts).toEqual(result.pairings)
  expect(result.html).toContain('Availability changed')
  expect(result.html).toContain('2/3 filled')
  expect(result.html).not.toContain('data-singles')
  expect(result.html).not.toContain('data-strategy')
  const none=lineupPreview({...desk,replies:[]},undefined,undefined,false,{revision:null,nextMatch:null})(row.id,4,0,true,saved)
  expect(none.pairings).toBeUndefined()
  expect(none.draft).toBeUndefined()
 })
 it('rejects corrupt, duplicate, unavailable and unconfirmed picks and fails safely without storage',()=>{
  const memory=store(),book=seasonLineupBook('captain','aces')
  for(const player of [id(0),id(2),id(4),id(6),'bad']){
   expect(book.save(desk,row.id,[courts[0],{format:'singles',players:[player]}])).toBe(false)
  }
  expect(book.save(desk,row.id,[{format:'singles',players:[]}])).toBe(false)
  expect(book.save(desk,row.id,courts)).toBe(true)
  memory.set([...memory.keys()][0],'broken')
  expect(book.load(desk).size).toBe(0)
  vi.stubGlobal('localStorage',undefined)
  expect(book.load(desk).size).toBe(0)
  expect(book.save(desk,row.id,courts)).toBe(false)
 })
})
describe('Captain center',()=>{
 it('counts only eligible players and separates a captain’s own reply from reminders',()=>{
  const now=new Date('2099-05-01T20:30:00Z')
  const stale={...desk.rows[0],id:id(81),match:{...desk.rows[0].match,time:'14:00'}}
  const next={...desk.rows[0],id:id(82),match:{...desk.rows[0].match,date:'2099-05-04',facility:'Court 3'}}
  const ready=seasonReadiness({...desk,rows:[next,stale,...desk.rows]},id(6),now)
  expect(ready.dates.map(d=>d.row.id)).toEqual([id(80),id(82)])
  expect(ready.dates[0]).toMatchObject({ownReplyNeeded:true,awaiting:[],needsVenue:false})
  expect(ready.dates[0].available.map(m=>m.id).sort()).toEqual([id(0),id(1),id(3),id(5)])
  expect(ready.dates[0].maybe.map(m=>m.id)).toEqual([id(2)])
  expect(ready.dates[1].awaiting).toHaveLength(6)
  expect(ready.dates[1].needsVenue).toBe(true)
  expect(ready.groups.invited.map(c=>c.player)).toEqual(['Rios María'])
  expect(ready.groups.joined.map(c=>c.player)).toEqual(['K Morgan'])
 })
 it('recognizes incomplete venues and updates only the reviewed match location',()=>{
  for(const text of ['','TBD · Court 2','Court 4','Courts 2-4','To be announced','N/A','Home','—'])expect(needsVenue(text)).toBe(true)
  for(const text of ['Vetta West','Court House Tennis Club','Central Park · Court 6'])expect(needsVenue(text)).toBe(false)
  const row=desk.rows[0]
  expect(locationChange(row,'TBA',true)).toBeNull()
  expect(locationChange(row,row.match.facility,false)).toBeNull()
  expect(locationChange(row,' City Club · Court 3 ',false)).toEqual({confirmed:true,notify:false,players:[],
   fixtures:[{id:row.id,expected:row.match,match:{...row.match,facility:'City Club · Court 3'}}]})
 })
 it('suggests ambiguous names without pretending they joined or offering already connected members',()=>{
  const groups=rosterGroups(readSeasonDesk(desk))
  expect(groups.suggestions(groups.unsent[0]).map(m=>m.name)).toEqual(['Marie Lee','Mira Lee'])
  expect(groups.suggestions(groups.invited[0]).map(m=>m.name)).toEqual(['María Ríos'])
  expect(groups.joined).toHaveLength(1)
  expect(groups.available.map(m=>m.id)).not.toContain(id(4))
  expect(()=>readSeasonDesk({...desk,contacts:[...desk.contacts,{...desk.contacts[2],id:id(57)}]})).toThrow()
 })
 it('uses confirmed roster IDs and ignores ambiguous, unlinked or stale position fields',()=>{
  const [unlinked,,linked]=desk.contacts
  const position=(role:string)=>linkedPositions(desk,[{...linked,role},{...unlinked,role:'Singles'}])
  for(const role of ['s','1S','Singles 2','#3 Singles'])expect([...position(role)]).toEqual([[id(4),'singles']])
  for(const role of ['D2','Doubles #2','1-Doubles'])expect([...position(role)]).toEqual([[id(4),'doubles']])
  for(const role of ['Captain','1','Singles/Doubles','555-0101','Assistant',''])expect(position(role).size).toBe(0)
  expect(linkedPositions(desk,[{...linked,role:'D2',player:'New Player'},{...linked,id:id(61),role:'S2'}]).size).toBe(0)
 })
 it('respects position fit, surfacing pair evidence only for the selected players',()=>{
  const history={starts:new Map([[id(3),4],[id(5),5]]),pairs:[[0,3],[3,5]].map(p=>({ids:p.map(id),played:4,wins:3}))}
  const roles=new Map([[id(0),'singles'],[id(3),'doubles'],[id(5),'doubles']] as const)
  const plan=prepareDate(desk,id(80),3,1,history,roles)
  expect(plan.courts.map(c=>c.players.map(p=>p.id))).toEqual([[id(0)],[id(3),id(5)]])
  expect(plan.courts[1].record).toBe('3W · 1L')
  expect(plan.bench.map(p=>p.id)).toEqual([id(1)])
  const rotated=prepareDate(desk,id(80),3,1,history,roles,true)
  expect(rotated.bench.map(p=>p.id)).toEqual([id(5)])
  expect(rotated.courts[1].record).toBeUndefined()
  const singles=prepareDate(desk,id(80),4,4,history,roles)
  expect(singles.courts.every(c=>c.players.length===1&&!c.record)).toBe(true)
 })
 it('keeps specialists on their preferred court when short and fills every possible spot',()=>{
  const roles=new Map([[id(0),'singles'],[id(1),'singles'],[id(5),'doubles'],[id(3),'doubles']] as const)
  const short=prepareDate(desk,id(80),5,3,undefined,roles)
  expect(short.courts.map(c=>c.players.length)).toEqual([1,1,0,2])
  const history={starts:new Map([[id(0),4]]),pairs:[{ids:[id(0),id(1)],wins:1,played:3}]}
  for(const rotate of [true,false])for(let n=0;n<=7;n++)for(const singles of singlesOptions(n)){
   const plan=prepareDate(desk,id(80),n,singles,history,roles,rotate)
   const assigned=plan.courts.flatMap(c=>c.players)
   expect(assigned.length).toBe(Math.min(n,4))
   expect([...assigned,...plan.bench].map(m=>m.id).sort()).toEqual([0,1,3,5].map(id))
  }
 })
 it('keeps a short-handed lineup useful without private positions or results and labels namesakes',()=>{
  const copy={...desk,members:desk.members.map((m,i)=>i<2?{...m,name:'<Lee>'}:m)}
  const markup=lineupPreview(copy,undefined)(id(80),5,1,true).html
  expect(markup).toContain('Roster positions unavailable')
  expect(markup).toContain('Match history unavailable')
  expect(markup).not.toContain('data-strategy')
  expect(markup).not.toContain('<Lee>')
  expect(markup).toContain('&lt;Lee&gt; (0000)')
  expect(markup).toContain('&lt;Lee&gt; (0001)')
  expect(markup).toContain('1 short')
  expect(markup).not.toContain('K Morgan')
 })
 it('offers Match Day only for the next date and rechecks the slot, details and replies',()=>{
  const row=desk.rows[0],later={...row,id:id(81),match:{...row.match,date:'2099-05-02'}}
  const snapshot={...desk,rows:[row,later],replies:[...desk.replies,...desk.replies.map(r=>({...r,matchId:later.id}))]}
  const empty={revision:id(90),nextMatch:null}
  const preview=lineupPreview(snapshot,new Map(),undefined,false,empty)
  const plan=preview(row.id,6,2,false).draft!
  expect(plan.courts.map(c=>c.format)).toEqual(['singles','singles','doubles','doubles'])
  expect(plan.courts[2].players).toEqual([id(5),id(3)])
  expect(plan.courts[3].players).toEqual(['',''])
  expect(preview(later.id,2,0,false).draft).toBeUndefined()
  expect(preview(row.id,0,0,false).draft).toBeUndefined()
  expect(lineupPreview(desk,new Map(),undefined,false,{revision:id(83),nextMatch:row.match})(row.id,2,0,false).draft).toBeUndefined()
  expect(canActivatePlan(plan,snapshot,empty)).toBe(true)
  expect(canActivatePlan(plan,snapshot,{...empty,revision:null})).toBe(false)
  expect(canActivatePlan(plan,snapshot,{...empty,nextMatch:row.match})).toBe(false)
  expect(canActivatePlan(plan,{...snapshot,rows:[later,row]},empty)).toBe(false)
  expect(canActivatePlan(plan,{...snapshot,rows:[{...row,match:{...row.match,time:'17:00'}}]},empty)).toBe(false)
  expect(canActivatePlan(plan,{...snapshot,replies:snapshot.replies.slice(1)},empty)).toBe(false)
 })
 it('keeps changed replies open and never replaces a different fixture or an existing lineup',()=>{
  const row=desk.rows[0],live={revision:row.id,nextMatch:row.match}
  const plan=lineupPreview(desk,new Map(),undefined,false,{revision:null,nextMatch:null})(row.id,2,0,false).draft!
  const lineupRoster=desk.members.map(m=>({...m,choice:'in' as const}))
  const existing={version:id(87),courts:plan.courts,names:{}}
  expect(matchDayDraft(plan,live,{lineupRoster})).toEqual({changed:false,courts:plan.courts})
  expect(matchDayDraft(plan,live,{lineupRoster:lineupRoster.slice(1)})).toEqual({changed:true,courts:[{format:'doubles',players:['',id(1)]}]})
  expect(matchDayDraft(plan,live,{lineupRoster,savedLineup:existing})).toBeNull()
  expect(matchDayDraft(plan,live,{lineupRoster,sharedLineup:existing})).toBeNull()
  expect(matchDayDraft(plan,{...live,revision:id(89)},{lineupRoster})).toBeNull()
  expect(matchDayDraft(plan,{...live,nextMatch:{...row.match,facility:'Different court'}},{lineupRoster})).toBeNull()
  expect(matchDayDraft(plan,live,null)).toBeNull()
 })
 it('only suggests available partners, holds out reserves and never uses a player twice',()=>{
  const history={starts:new Map([[id(1),3]]),pairs:[[0,2],[0,3],[0,1]].map(p=>({ids:p.map(id),played:4,wins:3}))}
  const plan=prepareDate(desk,id(80),3,1,history)
  expect(plan.courts.map(c=>c.players.map(p=>p.id))).toEqual([[id(5)],[id(0),id(3)]])
  expect(plan.courts[1].record).toBe('3W · 1L')
  expect(plan.bench.map(m=>m.id)).toEqual([id(1)])
  expect(plan.awaiting.map(m=>m.id)).toEqual([id(6)])
  expect(plan.maybe.map(m=>m.id)).toEqual([id(2)])
  expect(prepareDate(desk,id(80),6,2).short).toBe(2)
  expect(singlesOptions(59)).toEqual([1])
  expect(singlesOptions(4)).toEqual([0,2,4])
  expect(()=>prepareDate(desk,id(80),4,1)).toThrow()
 })
})
