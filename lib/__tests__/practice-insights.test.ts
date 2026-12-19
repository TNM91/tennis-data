import {captainWeek,captainWeeklyReport} from '../../mobile/src/captain-practice-week'
import {weeklyProgress} from '../../mobile/src/practice-weekly-report'
import {expect,it,vi,afterEach} from 'vitest'
import type {PlayerPractice} from '../native-player-practice-contract'
import {practiceRecord,practiceHistory,personalRecap,scoredRounds} from '../../mobile/src/practice-insights'
import {teamPracticeMedal,clearPracticeAwards} from '../../mobile/src/practice-awards'
import {practiceSeason} from '../practice-season'

const result={round:1,court:3,won:6,lost:4}
const sample=(day:number,attended?:boolean)=>({date:'2026-12-'+day,time:'12:00',status:'completed',
 mine:{live:{finished:true,round:1},side:'Singles',court:3,results:[result],attended}} as PlayerPractice)
afterEach(()=>vi.unstubAllGlobals())
it('uses games for the share, with ties separate from wins and a safe empty record',()=>{
 expect(practiceRecord([]).share).toBe(0)
 expect(practiceRecord([result,{...result,won:2,lost:2}])).toEqual({record:'1W · 0L · 1T',won:8,total:14,share:57})
 expect(personalRecap([{...result,side:'Team B',partner:'<img>'}])).toContain('With &lt;img&gt;')
 expect(personalRecap([])).not.toContain('Next drill')
})
it('counts only marked, non-cancelled dates, breaks streaks on absences and excludes live scores',()=>{
 const rows=[sample(12,true),sample(15,true),sample(13,false),sample(14),{...sample(16,true),status:'cancelled' as const}]
 expect(practiceHistory(rows).markup).toContain('2/3 attended')
 expect(practiceHistory(rows).markup).toContain('1 in a row')
 expect(practiceHistory(rows).markup).toContain('4 recent rounds')
 expect(scoredRounds({...rows[0],mine:{...rows[0].mine,live:{round:1,finished:false}}})).toEqual([])
})
it('compares complete groups of five within the same format only',()=>{
 const rows=Array.from({length:10},(_,i)=>sample(10+i,true))
 for(const p of rows.slice(0,5))p.mine.results=[{...result,won:1}]
 expect(practiceHistory(rows).markup).toContain('Previous five · 20%')
 expect(practiceHistory(rows.slice(1)).markup).not.toContain('Previous five')
})
it('stores a personal best per account without dates, names or teammates',()=>{
 const data=new Map()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)})
 expect(teamPracticeMedal('first',6)).toContain('Silver')
 expect(teamPracticeMedal('second')).toBe('')
 expect(teamPracticeMedal('first',1)).toContain('Silver')
 clearPracticeAwards('first')
 expect(teamPracticeMedal('first')).toBe('')
})
it('finds doubles opponents with few shared rounds and excludes frequent pairs',()=>{
 const players=['Mia','Lee','Kai','Sam'].map((name,key)=>({key,name,present:true}))
 const game={a:6,b:3,seats:[0,1,2,3]}
 const r=practiceSeason({start:'2026-12-01',end:'2026-12-18',today:'2026-12-19',
 sessions:[{day:'2026-12-11',players,games:[game,game,{...game,seats:[0,2,1,3]}]}]})
 expect(r.mix).toContainEqual({name:'Mia & Sam',played:0,met:3})
 expect(r.mix.map(p=>p.name)).not.toContain('Mia & Lee')
})

it('compares matching weekdays and counts only completed drills up to now',()=>{
 const now=new Date(2026,11,16,12)
 const session={drillTitle:'Serve',completedAt:new Date(2026,11,14,0,5).toISOString(),elapsedSeconds:180}
 const rows=[sample(14,true),sample(15),sample(16,false),sample(17,true),{...sample(15,true),status:'cancelled' as const}]
 const r=weeklyProgress(rows,[session,{...session,completedAt:new Date(2026,11,16,13).toISOString()}],now,false)
 expect(r).toMatchObject({monday:'2026-12-14',end:'2026-12-16',marked:2,attended:1,minutes:3,prior:null,record:{total:30}})
 expect(r.drills).toHaveLength(1)
 expect(weeklyProgress([sample(10,true)],null,now,false).prior).toBeNull()
 expect(weeklyProgress([sample(10,true)],null,now,true)).toMatchObject({attended:1,drills:null})
 expect(weeklyProgress([],[],new Date(2027,0,1),false).monday).toBe('2026-12-28')
})

it('uses the team calendar Monday through today and the prior full week across years',()=>{
 expect(captainWeek('2027-01-01',false)).toEqual({start:'2026-12-28',end:'2027-01-01'})
 expect(captainWeek('2027-01-04',true)).toEqual({start:'2026-12-28',end:'2027-01-03'})
 expect(captainWeek('2027-01-04',false)).toEqual({start:'2027-01-04',end:'2027-01-04'})
})
it('keeps scores separate from missing attendance and escapes weekly partnership names',()=>{
 const players=['<Sam>','Lee','Kai','Sam'].map((name,key)=>({key,name,present:null as boolean|null}))
 const session={day:'2026-12-16',players,games:[{a:6,b:3,seats:[0,1,2,3]}]}
 const week=()=>practiceSeason({start:'2026-12-14',end:'2026-12-19',today:'2026-12-19',sessions:[session]})
 const unmarked=captainWeeklyReport(week())
 expect(unmarked).toContain('Attendance hasn’t been marked')
 expect(unmarked).not.toContain('0%')
 expect(unmarked).toContain('One round together')
 expect(unmarked).not.toContain('<Sam>')
 players[0].present=true
 players[1].present=false
 const marked=captainWeeklyReport(week())
 expect(marked).toContain('1 player attended')
 expect(marked).toContain('50%')
 expect(marked).toContain('&lt;Sam&gt;')
})
