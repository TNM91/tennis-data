import {todayTraining} from '../../mobile/src/daily-focus'
import {drillWeek,saveWeeklyGoal,weeklyGoalChoice} from '../../mobile/src/weekly-drill-goal'
import {sundayRecap} from '../../mobile/src/sunday-recap'
import {weekTarget} from '../../mobile/src/week-dates'
import {practiceGoals,recordPracticeGoal} from '../../mobile/src/practice-goal'
import {monthlyGoal,clearMonthlyGoal,goalDrill} from '../../mobile/src/monthly-goal'
import {comparisonWindow,recapPeriods} from '../../mobile/src/season-recap'
import {weeklyChallenge,weeklyHonors,challengeStore} from '../../mobile/src/weekly-challenge'
import {nextPracticeMedal,practiceAwards,practiceMilestone,weeklyStreak,weeklyMilestoneHtml,weeklyStreakHtml,rememberPracticeAwards,clearPracticeAwards} from '../../mobile/src/practice-awards'
import {vi} from 'vitest'
import {practiceWeekPlan,suggestedWeek,weeklyPace} from '../../mobile/src/suggested-week'
import {starterResult} from '../../mobile/src/starter-tiq'
import {expect,it} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import {weeklyHighlights,weeklyHighlightsHtml,savedDrillChallenge,timelineChallenge,weeklyPracticePick,breakthroughHtml,practiceRetryTarget,weeklyResultsHtml,practicePulseHtml,practiceRecommendationHtml,drillHistoryKey,drillHistoryChoices,selectDrillHistory,readDrillEvidence,recentDrillResults,drillHistoryControlsHtml,drillComparisonHtml} from '../../mobile/src/drill-progress'
import {trainingHistoryHtml} from '../../mobile/src/level-up-view'
it('suggests reachable monthly goals and records one medal per account and month',()=>{
 const saved=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key)})
 try {
  const session=(day:number)=>({...row(),completedAt:new Date(2026,11,day,12).toISOString()})
  const rows=[-2,-1,0,4,4,8,22].map(session)
  const now=new Date(2026,11,10)
  const goal=monthlyGoal('owner',rows,now)
  expect(goal).toMatchObject({count:2,prior:3,suggested:4})
  expect(goal.set(2)).toBe(false)
  expect(goal.set(32)).toBe(false)
  expect(goal.set(4)).toBe(true)
  expect(monthlyGoal('other',rows,now).target).toBeUndefined()
  expect(monthlyGoal('owner',[session(8)],now).record()).toBe(false)
  expect(monthlyGoal('owner',[session(9)],now).record()).toBe(false)
  expect(monthlyGoal('owner',[session(10)],new Date(2026,11,10,15)).record()).toBe(true)
  expect(monthlyGoal('owner',[],new Date(2026,11,11)).record()).toBe(false)
  expect(monthlyGoal('owner',[],new Date(2027,0,1)).wins).toEqual({'2026-12':4})
  clearMonthlyGoal('owner')
  expect(monthlyGoal('owner',[],new Date(2027,1,28))).toMatchObject({suggested:1,max:1,wins:{}})
 }finally{vi.unstubAllGlobals()}
})

it('compares the same days across January and leap February and includes all days in completed months',()=>{
 const january=new Date(2026,0,12)
 expect(recapPeriods(january).slice(0,4).map(p=>p.key)).toEqual(['2026','2025','2026-01','2025-12'])
 expect(comparisonWindow('2026-01',january)).toMatchObject({before:'2025-12',through:12})
 expect(comparisonWindow('2024-03',new Date(2024,2,30)).through).toBe(29)
 expect(comparisonWindow('2025-03',new Date(2025,2,30)).through).toBe(28)
 expect(comparisonWindow('2025-12',january).through).toBe(31)
})

const card=LEVEL_UP_CARDS.find(card=>card.id==='return-depth-lane')!
it('counts distinct local practice days this year and dates only verifiable milestones',()=>{
 const now=new Date(2026,0,10)
 const rows=[6,1,1,3,5,4,0,11].map(day=>({...row(),completedAt:new Date(2026,0,day,12).toISOString()}))
 rows.push({...rows[0],playerUserId:'other',completedAt:new Date(2026,0,7).toISOString()})
 const markup=practiceMilestone('owner',rows,now)
 expect(markup).toContain('5 practice days')
 expect(markup).toContain('5 days reached · Jan 6')
 expect(markup).toContain('5 more days to reach 10')
 expect(practiceMilestone('owner',Array(80).fill(rows[0]),now)).toContain('Last 80 sessions')
 expect(practiceMilestone('owner',Array(80).fill(rows[0]),now)).not.toContain('First practice')
 expect(practiceMilestone('other',[],now)).toBe('')
})
const row=(id='one',version:'control'|'pressure'='pressure',results=['0','','8'],extra:Partial<TrainingSession>={}):TrainingSession=>({id,playerUserId:'owner',cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:card.title,rating:2,note:extra.note??drillSessionNote(card,{...newDrillPractice(card,version)!,results},'Keep depth.'),elapsedSeconds:300,completedAt:'2026-11-22T12:00:00Z',context:'partner',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court',...extra})
it('targets a live medal window and keeps pressure days on one drill',()=>{
 const now=new Date(2026,10,22,14)
 const practice=(day:number,mode:'control'|'pressure'='control')=>row(String(day),mode,['7','7',''],{completedAt:new Date(2026,10,day,10).toISOString()})
 const pick=(rows:TrainingSession[],saved:string[]=[])=>nextPracticeMedal('owner',rows,practiceAwards('owner',rows,now,saved),now)
 expect(pick([])).toMatchObject({cardId:'wall-rally-rhythm',medal:{id:'precision',next:'Bronze'}})
 expect(pick([practice(21)])?.medal.id).toBe('streak')
 expect(pick([practice(16),practice(19)])?.medal.id).toBe('rhythm')
 expect(pick([practice(10),practice(11),practice(23),{...practice(21),playerUserId:'other'}])?.medal.id).toBe('precision')
 const pressure=[practice(2,'pressure'),practice(14,'pressure')]
 expect(pick(pressure)).toMatchObject({pressure:true,cardId:card.id,medal:{id:'pressure'}})
 expect(pick([...pressure,practice(22)])?.pressure).toBe(true)
 expect(pick([...pressure,practice(22,'pressure')],['precision:2'])).toMatchObject({pressure:false,medal:{id:'precision',next:'Gold'}})
 expect(pick(pressure,['precision:3','rhythm:3','pressure:3','streak:3','record:3'])).toBeNull()
})
it('suggests pressure only from the latest eligible practice and offers a solo start without history',()=>{
 const pick=(...rows:TrainingSession[])=>goalDrill(monthlyGoal('owner',rows,new Date('2026-11-24T12:00:00Z')))
 const met=row('met','control',['7','8','4'])
 const recent=row('recent','control',['5','8','4'],{completedAt:'2026-11-23T12:00:00Z'})
 expect(pick(met)).toMatchObject({cardId:card.id,pressure:true})
 expect(pick(met,recent).pressure).toBe(false)
 expect(pick({...met,playerUserId:'other'},{...met,completedAt:'2026-11-25T12:00:00Z'}))
  .toMatchObject({cardId:'wall-rally-rhythm',pressure:false})
})
it('reads the exact saved count format for every playbook and version',()=>{
 for(const card of LEVEL_UP_CARDS.filter(card=>card.playbook))for(const mode of card.playbook!.versions){const clean=Math.min(8,mode.reps),attempts=mode.reps*2,practice=newDrillPractice(card,mode.id)!;practice.results[0]='0';practice.results[mode.rounds-1]=String(clean);const saved=row('one',mode.id,[],{cardId:card.id,note:drillSessionNote(card,practice,'note')});expect(readDrillEvidence(card,saved)).toMatchObject({version:mode.id,clean,attempts,recorded:2,rounds:mode.rounds,percent:Math.round(clean/attempts*100)})}
})
it('keeps zero and unfinished rounds distinct and reads an optional practice target',()=>{
 expect(readDrillEvidence(card,row())).toMatchObject({clean:8,attempts:20,recorded:2,percent:40})
 expect(readDrillEvidence(card,row('zero','pressure',['0','','']))).toMatchObject({clean:0,attempts:10,recorded:1,percent:0})
 expect(readDrillEvidence(card,row('empty','pressure',['','','']))).toBeNull()
 const saved=row();saved.note=drillSessionNote(card,{...newDrillPractice(card,'pressure')!,results:['0','','8']},'Private note.','Practice target: 8 deep returns');expect(readDrillEvidence(card,saved)?.clean).toBe(8)
})
it('rejects inconsistent, duplicate, reordered or out-of-range count text without guessing',()=>{
 const saved=row(),text=saved.note.split('\n\n')[0]
 for(const bad of [text.replace('8/20','9/20'),text.replace('R3 8','R1 8'),text.replace('R3 8','R4 8'),text.replace('R1 0/10; R3 8/10','R3 8/10; R1 0/10'),text.replace('R3 8/10','R3 11/10'),text.replace('R1 0/10','R1 00/10'),text.replace('R1 0/10','R1 -1/10'),text.replace('R3 8/10','R3 8/20'),text.replace('Add pressure','Different version'),text.replace('Deep returns','Different task'),'My note\n\n'+text,text+'.'])expect(readDrillEvidence(card,{...saved,note:bad})).toBeNull()
})
it('does not infer counts for a retired, mismatched or untracked drill',()=>{
 expect(readDrillEvidence(card,{...row(),cardId:'retired'})).toBeNull();expect(readDrillEvidence({...card,playbook:undefined},row())).toBeNull();expect(readDrillEvidence(card,{...row(),note:'8/10 today'})).toBeNull()
 expect(drillHistoryKey({...row(),cardId:''})).toBe(card.id);expect(readDrillEvidence(card,{...row(),cardId:''})?.percent).toBe(40)
})
it('compares only the latest version and context, ordered by time and capped at three',()=>{
 const sessions=[row('old','pressure',['1','',''],{completedAt:'2026-11-18T12:00:00Z'}),row('control','control',['8','',''],{completedAt:'2026-11-22T11:00:00Z'}),row('doubles','pressure',['8','',''],{context:'doubles',completedAt:'2026-11-22T11:30:00Z'}),row('latest'),row('earlier','pressure',['2','',''],{completedAt:'2026-11-21T12:00:00Z'}),row('third','pressure',['3','',''],{completedAt:'2026-11-20T12:00:00Z'}),row('other','pressure',['9','',''],{cardId:'wall-rally-rhythm'})],before=structuredClone(sessions)
 expect(recentDrillResults(sessions,card).map(({row})=>row.id)).toEqual(['latest','earlier','third']);expect(sessions).toEqual(before)
})
it('separates private notes from round counts and calendar targets for a single session',()=>{
 const saved=row('one','pressure',['0','5','9'])
 saved.note=drillSessionNote(card,{...newDrillPractice(card,'pressure')!,results:['0','5','9']},'<private>\n\nsecond line','Practice target: 8 deep returns')
 const markup=drillComparisonHtml([saved],card.id)
 expect(markup).toContain('&lt;private&gt;\n\nsecond line')
 expect(markup).not.toContain('<private>')
 expect(markup).toContain('Practice target: 8 deep returns')
 expect(markup).toContain('data-history-version="pressure"')
 expect(markup.match(/<meter /g)).toHaveLength(3)
 expect(markup).toContain('>0/10</b>')
 expect(markup).not.toContain('R1 0/10;')
 expect(markup).not.toMatch(/data-trend-book="[^"]*private/)
})
it('charts eight complete sessions while retaining the best matching score and ignoring partial or unrelated results',()=>{
 const scored=Array.from({length:10},(_,i)=>row('day'+i,'control',[String(i), '6','5'],{completedAt:new Date(2026,10,22-i,12).toISOString()}))
 const partial=row('partial','control',['10','10',''],{completedAt:new Date(2026,10,23,12).toISOString()})
 const others=[{playerUserId:'other'},{context:'doubles'}].map(extra=>row('unrelated','control',['10','10','10'],extra))
 const markup=drillComparisonHtml([partial,...others,...scored,row('pressure','pressure',['10','10','10'])],card.id)
 expect(markup.match(/data-trend-session/g)).toHaveLength(8)
 expect(markup).toContain('20/30')
 expect(markup).not.toContain('30/30')
 expect(markup).toContain('11/30<b>37%</b>')
 const sameDay=drillComparisonHtml([scored[0],{...scored[1],completedAt:new Date(2026,10,22,14).toISOString()}],card.id)
 expect(sameDay).toContain('Nov 22 · 2:00 PM')
 expect(sameDay).toContain('Nov 22 · 12:00 PM')
 expect(markup).toContain('1 fewer on target')
 expect(drillComparisonHtml([partial],card.id)).not.toContain('Personal best')
 expect(drillComparisonHtml([partial,scored[0]],card.id)).toContain('Log another full session')
 expect(drillComparisonHtml([...scored,...Array(70).fill(partial)],card.id)).toContain('Best in loaded history')
})
it('does not present older counts as the latest when the latest session has no usable counts',()=>{
 expect(recentDrillResults([row('latest','pressure',['','','']),row('older','pressure',['8','',''],{completedAt:'2026-11-21T12:00:00Z'})],card)).toEqual([])
 expect(drillComparisonHtml([row('latest','pressure',['','',''])],card.id)).toContain('Round results are not available for the latest session.')
})
it('retains a selected drill with no loaded rows and leaves unknown saved sessions in the full log',()=>{
 const retired=row('old','pressure',['8','',''],{cardId:'retired'}),sessions=[retired,row()]
 expect(selectDrillHistory(sessions,'')).toBe(sessions);expect(selectDrillHistory(sessions,card.id)).toHaveLength(1);expect(drillHistoryChoices([retired],card.id)).toMatchObject([{card:{id:card.id},count:0}]);expect(drillComparisonHtml([retired],card.id)).toBe('')
})
it('renders escaped counts, dates and context without changing ratings or private notes',()=>{
 const saved=row('one','pressure',['0','','8'],{context:'<img>',note:row().note+'\n\n<img src=x>'}),before=structuredClone(saved),markup=drillComparisonHtml([saved],card.id)
 expect(markup).toContain('8 / 20 deep returns');expect(markup).toContain('40%');expect(markup).toContain('2 of 3 rounds logged');expect(markup).toContain('&lt;img&gt;');expect(markup).not.toContain('<img');expect(markup).not.toContain('src=x');expect(markup).toContain('do not change your TiQ rating');expect(saved).toEqual(before)
 expect(trainingHistoryHtml([saved])).toContain('&lt;img src=x&gt;');expect(trainingHistoryHtml([saved])).toContain('data-history-version="pressure"');expect(trainingHistoryHtml([saved])).toContain('<dd>2 / 5</dd>')
})
it('offers a named drill filter and keeps legacy history usable',()=>{
 const markup=drillHistoryControlsHtml([row()],card.id)
 expect(markup).toContain('for="training-history-drill"');expect(markup).toContain('value="return-depth-lane" selected');expect(markup).toContain('All drills');expect(drillHistoryControlsHtml([], '')).toBe('')
 expect(drillHistoryControlsHtml(Array.from({length:80},(_,i)=>row(String(i))),card.id)).toContain('Filtered from your latest 80 saved sessions across all drills.')
 expect(drillComparisonHtml([],card.id)).toBe('');expect(trainingHistoryHtml([row('legacy','pressure',[],{note:'Original private note.'})])).toContain('Original private note.')
})

it('compares matching rounds across the same player, drill, context and version',()=>{
 const earlier={completedAt:'2026-11-21T12:00:00Z'}
 const saved=[row('now','control',['7','','8']),row('other','control',['9','','9'],{...earlier,playerUserId:'other'}),
 row('pressure','pressure',['8','','8'],earlier),row('context','control',['9','','8'],{...earlier,context:'doubles'}),
 row('different','control',['7','7',''],earlier),row('prior','control',['4','','8'],earlier)]
 const markup=practiceRecommendationHtml(saved,card)
 expect(markup).toContain('3 more on target · previously 12/20')
 const recap=practiceRecommendationHtml(saved,card,undefined,true)
 expect(recap).toContain('Last time · 12/20')
 expect(recap).toContain('Round 1 improved from 4/10 to 7/10.')
 expect(practiceRecommendationHtml(saved.slice(0,-1),card,undefined,true)).toContain('Repeat these rounds')
 expect(practiceRecommendationHtml([row('new','control',['1','','8']),...saved.slice(1)],card,undefined,true)).toContain('3 fewer on target')
 expect(practiceRecommendationHtml([row('new','control',['4','','8']),...saved.slice(1)],card,undefined,true)).toContain('Same total')
 expect(markup).toContain('Not logged')
 expect(markup).toContain('Add pressure')
 expect(practiceRecommendationHtml(saved.slice(0,-1),card)).not.toContain('previously')
})
it('only celebrates an improvement over every comparable earlier full session',()=>{
 const best=row('best','control',['9','9','6'])
 const past=(id:string,counts:string[],extra:Partial<TrainingSession>={})=>row(id,'control',counts,{completedAt:'2026-11-21T12:00:00Z',...extra})
 const prior=past('last',['7','7','5'])
 const higher=['10','10','9']
 const recap=(sessions:TrainingSession[],complete=true)=>practiceRecommendationHtml(sessions,card,undefined,true,false,complete)
 const good=[best,prior,past('visitor',higher,{playerUserId:'other'}),past('solo',higher,{context:'alone'}),past('future',higher,{completedAt:'2026-11-23T12:00:00Z'}),past('partial',['10','10',''])]
 expect(recap(good)).toContain('New personal best')
 expect(recap(good)).toContain('Previous best · 19/30')
 expect(recap(good,false)).not.toContain('New personal best')
 expect(recap([best])).not.toContain('New personal best')
 expect(recap([...good,past('tie',['8','8','8'])])).not.toContain('New personal best')
 expect(recap([...good,past('higher',higher)])).not.toContain('New personal best')
 expect(recap([best,...Array(79).fill(prior)])).toContain('Best in last 80 sessions')
 expect(recap([row('part','control',['9','9','']),past('other',['8','8',''])])).not.toContain('New personal best')
})
it('uses three comparable full sessions and lets a player retry override progression',()=>{
 const saved=(day:number,count:string)=>row('day'+day,'control',[count,count,'4'],{completedAt:new Date(2026,10,day,12).toISOString()})
 const latest=saved(22,'8'),low=saved(20,'5'),older=saved(19,'6')
 const mixed=[latest,older,{...saved(21,'9'),context:'alone'},{...saved(21,'9'),playerUserId:'someone'},saved(23,'9'),low,low]
 expect(savedDrillChallenge(mixed,card)).toMatchObject({advance:false,version:'control',form:{passes:1,totals:[16,14,20]}})
 expect(savedDrillChallenge([latest,low,low],card)?.form).toBeNull()
 const ready=[latest,saved(21,'7'),low]
 expect(savedDrillChallenge(ready,card)).toMatchObject({advance:true,version:'pressure'})
 expect(savedDrillChallenge(ready,card,'close')).toMatchObject({advance:false,version:'control'})
})
it('offers a control session after three pressure misses and identifies a consistently difficult round',()=>{
 const rows=[22,21,20].map(day=>row('day'+day,'pressure',day===21?['7','2','4']:['5','6','8'],{completedAt:new Date(2026,10,day,12).toISOString()}))
 expect(savedDrillChallenge(rows,card)).toMatchObject({version:'control',form:{passes:0,weak:1}})
 expect(savedDrillChallenge(rows.slice(0,2),card)?.version).toBe('pressure')
 const markup=practiceRecommendationHtml(rows,card,undefined,true,true)
 expect(markup).toContain('Aim for 7/10 in round 2.')
 expect(markup).toContain('Schedule control drill')
 expect(markup).toContain('data-history-version="control"')
 expect(weeklyPracticePick('owner',rows,new Date(2026,10,22,18))).toMatchObject({version:'control',action:'Build control'})
})
it('requires two qualifying rounds, keeps pressure and never invents missing counts',()=>{
 expect(practiceRecommendationHtml([row('one','control',['10','6','0'])],card)).toContain('data-history-version="control"')
 expect(practiceRecommendationHtml([row('two','pressure',['7','8',''])],card)).toContain('Practice this drill again')
 expect(practiceRecommendationHtml([row('empty','control',['','','']),row()],card)).toBe('')
})

it('paces distinct practice days around bookings and stops at the month boundary',()=>{
 const goal=monthlyGoal('owner',[],new Date(2026,11,29,12))
 expect(weeklyPace(goal)).toBeNull()
 const plan=weeklyPace({...goal,target:3})
 expect(plan?.suggestions).toEqual(['2026-12-29','2026-12-30','2026-12-31'])
 expect(plan?.week.filter(d=>d.status==='outside')).toHaveLength(3)
 expect(weeklyPace({...goal,target:4})?.short).toBe(true)
 expect(weeklyPace({...goal,target:1,earned:true})?.suggestions).toEqual([])
})
it('steps back after two low pressure sessions and explains comparable form',()=>{
 const now=new Date(2026,10,22,18)
 const play=(day:number,score:string)=>row(String(day),'pressure',[score,score,score],{completedAt:new Date(2026,10,day,10).toISOString()})
 const first=play(20,'8'),second=play(21,'3'),last=play(22,'4')
 expect(weeklyPracticePick('owner',[last,{...second,playerUserId:'visitor'}],now)?.version).toBe('pressure')
 expect(weeklyPracticePick('owner',[last,{...second,context:'alone'}],now)?.version).toBe('pressure')
 expect(weeklyPracticePick('owner',[last,second,first],now)).toMatchObject({version:'control',trend:{totals:[24,9,12],attempts:30}})
 expect(weeklyPracticePick('owner',[play(22,'5'),second],now)?.version).toBe('pressure')
})
it('counts Monday weeks across New Year and lets players keep a streak through Sunday',()=>{
 const now=new Date(2027,0,4,12)
 const play=(day:number)=>row(String(day),'control',['7','7',''],{completedAt:new Date(2027,0,day,10).toISOString()})
 const previous=[play(3),play(1),play(-10),play(-17)]
 const mixed=[...previous,play(5),{...play(4),playerUserId:'visitor'}]
 const open=weeklyStreak('owner',mixed,now)
 expect(open).toMatchObject({count:3,logged:false,milestone:false})
 expect(weeklyStreakHtml(open)).toContain('by Sunday')
 const first=play(4)
 const full=[first,...mixed]
 expect(weeklyStreak('owner',full,now)).toMatchObject({count:4,logged:true,milestone:true})
 expect(weeklyMilestoneHtml('owner',full,first,now)).toContain('4 weeks in a row')
 expect(weeklyMilestoneHtml('owner',full,play(5),new Date(2027,0,6))).toBe('')
 expect(weeklyStreak('owner',previous,new Date(2027,0,10,23)).count).toBe(3)
 expect(weeklyStreak('owner',previous,new Date(2027,0,11)).count).toBe(0)
 expect(weeklyStreak('owner',[first,play(-10)],now).count).toBe(1)
})
it('uses local calendar weeks across daylight saving and qualifies capped history',()=>{
 const now=new Date(2026,2,9,13)
 const rows=[9,2].map(day=>row(String(day),'control',['7','7',''],{completedAt:new Date(2026,2,day,12).toISOString()}))
 expect(weeklyStreak('owner',rows,now)).toMatchObject({count:2,milestone:true})
 const limited=weeklyStreak('owner',[...rows,...Array(78).fill(rows[1])],now)
 expect(limited).toMatchObject({count:2,limited:true,milestone:false})
 expect(weeklyStreakHtml(limited)).toContain('2+ weeks')
})
it('sets a steady weekly pace from two completed local weeks, excluding other players and future drills',()=>{
 const now=new Date(2027,0,6,12)
 const practice=(day:number,id:number)=>row(String(id),'control',['7','7','6'],{completedAt:new Date(2027,0,day,9).toISOString()})
 const history=[-10,-6,-4,-3,-2,0,1,3].map(practice)
 const pace=drillWeek('owner',history,now)
 expect(pace).toMatchObject({start:'2027-01-04',suggested:4,sessions:[]})
 expect(pace.reason).toContain('5 sessions last week and 3 the week before')
 const current=[4,4,5,6].map(practice)
 const noisy=[...history,...current,practice(7,9),{...practice(3,10),playerUserId:'other'},
  {...row(),completedAt:'invalid'},{...row(),completedAt:new Date(2027,0,6,13).toISOString()}]
 expect(drillWeek('owner',noisy,now)).toMatchObject({suggested:4,sessions:current})
 expect(todayTraining('owner',noisy,now).dates.size).toBe(3)
 expect(drillWeek('owner',history.slice(-5),now).suggested).toBe(2)
 expect(drillWeek('owner',Array(8).fill(history).flat(),now).suggested).toBe(7)
 expect(drillWeek('owner',Array(10).fill(history).flat(),now).suggested).toBe(2)
 expect(drillWeek('owner',[history[0],history[5]],now).suggested).toBe(1)
})
it('previews next Monday’s pace without counting drills dated ahead of Sunday',()=>{
 const now=new Date(2027,0,3,16)
 const history=[-10,-7,-5,-3,-2,0,1,3,3,4].map((day,i)=>row(String(i),'control',['7','8','8'],{
  completedAt:new Date(2027,0,day,i===8?19:9).toISOString()
 }))
 const projection=drillWeek('owner',history,now,true)
 expect(projection).toMatchObject({start:'2027-01-04',sessions:[],suggested:4})
 expect(projection.reason).toContain('5 sessions this week so far and 3 last week')
 expect(drillWeek('owner',history.slice(0,8),new Date(2027,0,4)).suggested).toBe(projection.suggested)
})
it('keeps the Sunday recap private and excludes Monday, future or unrelated results across the year boundary',()=>{
 const play=(day:number,result:string,playerUserId='owner')=>row(String(day),'control',[result,result,result],{
  playerUserId,completedAt:new Date(2027,0,day,11).toISOString()
 })
 const history=[play(-4,'8'),play(-3,'5'),play(3,'7'),play(2,'9','other'),play(4,'10')]
 const sunday=todayTraining('owner',history,new Date(2027,0,3,18)).recap
 const monday=todayTraining('owner',history,new Date(2027,0,4,18)).recap
 expect(sunday).toMatchObject({count:2,minutes:10,days:2,gain:{before:15,after:21}})
 expect(monday).toEqual(sunday)
 expect(todayTraining('owner',history,new Date(2027,0,5)).recap).toBeUndefined()
 const win={id:'private-id',format:'singles' as const,score:'6-1 6-1',outcome:'Won' as const,match_date:'2026-12-28'}
 const markup=sundayRecap('2027-01-04',monday,[win,{...win,match_date:'2027-01-04'},{...win,match_date:'2026-12-27'}])
 expect(markup).toContain('Dec 28 – Jan 3')
 expect(markup).toContain('+6 clean reps')
 expect(markup).toContain('1W · 0L')
 expect(markup).not.toMatch(/private-id|Keep depth|6-1|10\/10/)
 expect(sundayRecap('2027-01-03',undefined,[win])).toContain('1 match logged')
 expect(sundayRecap('2027-01-03',undefined,[])).toBe('')
 expect(sundayRecap('2027-01-05',sunday,[win])).toBe('')
})
it('keeps an existing session goal per player and allows a return to automatic pacing',()=>{
 const saved=new Map([['tiq:weekly-drills:owner','5'],['tiq:weekly-drills:other','9']])
 vi.stubGlobal('localStorage',{getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key)})
 try{
  expect(weeklyGoalChoice('owner')).toBe('5')
  expect(weeklyGoalChoice('other')).toBe('auto')
  expect(saveWeeklyGoal('owner','0')).toBe(false)
  expect(saveWeeklyGoal('owner','3')).toBe(true)
  expect(weeklyGoalChoice('owner')).toBe('3')
  expect(saveWeeklyGoal('owner','auto')).toBe(true)
  expect(weeklyGoalChoice('owner')).toBe('auto')
  expect(saved.size).toBe(1)
  vi.stubGlobal('localStorage',undefined)
  expect(saveWeeklyGoal('owner','7')).toBe(false)
  expect(weeklyGoalChoice('owner')).toBe('auto')
 }finally{vi.unstubAllGlobals()}
})
it('counts distinct practice days for this player and week through now',()=>{
 const now=new Date(2026,10,18,12)
 const practice=(day:number,id:string,playerUserId='owner')=>row(id,'control',['8','8','8'],{playerUserId,completedAt:new Date(2026,10,day,10).toISOString()})
 const summary=todayTraining('owner',[practice(15,'old'),practice(16,'a'),practice(16,'b'),practice(17,'other','visitor'),practice(18,'today'),practice(19,'future')],now)
 expect([...summary.dates]).toEqual(['2026-11-16','2026-11-18'])
 expect(summary.drill).toMatchObject({pressure:true,id:card.id})
 expect(summary.sessions.map(s=>s.day)).toEqual(['2026-11-18','2026-11-16','2026-11-16'])
 expect(summary.sessions[0]).toMatchObject({version:'control',score:'24/30 deep returns'})
 expect(JSON.stringify(summary.sessions)).not.toContain('Keep depth.')
 const legacy=todayTraining('owner',[{...practice(18,'untracked'),cardId:'retired',note:'Private note'}],now)
 expect(legacy.sessions[0]).toMatchObject({id:undefined,score:'',version:undefined})
 expect(todayTraining('owner',[practice(17,'other','visitor')],now).drill).toBeNull()
})
it('spaces TiQ and drill dates without a monthly goal and skips busy days and logged sessions',()=>{
 const focus=starterResult({serve:2,return:2,rally:2,movement:2,net:0,points:2}).focus
 const now=new Date(2026,10,17,12)
 const rows=[row('recent','control',['7','8','6'],{completedAt:now.toISOString()})]
 const dates={start:'2026-11-16',items:[],occupied:new Set(['2026-11-18'])}
 const plan=practiceWeekPlan(rows,null,focus,now,dates)
 expect([...plan.days]).toEqual([['volley-ready-split','2026-11-19'],['return-depth-lane','2026-11-21']])
 expect(practiceWeekPlan(rows,null,focus,now,{...dates,incomplete:true}).days.size).toBe(0)
 expect(practiceWeekPlan(rows,null,focus,now,{...dates,start:'2026-11-09'}).days.size).toBe(0)
 const sunday=practiceWeekPlan(rows,null,focus,new Date(2026,10,22,10),dates)
 expect([...sunday.days.values()]).toEqual(['2026-11-22'])
})
it('combines the TiQ focus with a counted drill and counts only this week’s practices',()=>{
 const focus=starterResult({serve:2,return:0,rally:2,movement:2,net:2,points:2}).focus
 const now=new Date(2026,10,22,18)
 const week=suggestedWeek([row('a','control',['7','8','']),row('b','control',['2','3',''],{completedAt:'2026-11-12T12:00:00Z'})],null,focus,now)
 expect(week.logged).toBe(1)
 expect(week.picks).toHaveLength(1)
 expect(week.picks[0]).toMatchObject({card:'return-depth-lane',version:'pressure'})
 expect(week.picks[0].reason).toContain('TiQ focus')
 expect(suggestedWeek([row('untracked','control',['','',''])],null,null,now).picks).toEqual([])
})

it('counts local practice days once, excluding future sessions and the eighth day',()=>{
 const now=new Date(2026,11,17,12)
 const at=(day:number,hour:number)=>row(String(day)+hour,'control',['7','8','6'],{completedAt:new Date(2026,11,day,hour).toISOString()})
 const pulse=practicePulseHtml([at(10,23),at(11,0),at(11,10),at(17,12),at(17,13)],now)
 expect(pulse).toContain('2 practice days')
 expect(pulse).toContain('3 sessions · 15 min')
 expect( practicePulseHtml([at(10,23)],now)).toBe('')
})
it('ignores different contexts and incomplete rounds when reporting progress',()=>{
 const pulse=practicePulseHtml([row('today','control',['8','7','6'],{completedAt:'2026-11-23T12:00:00Z'}),row('partial','control',['5','','6']),row('different','control',['6','6','6'],{context:'alone'})],new Date('2026-11-23T13:00:00Z'))
 expect(pulse).not.toContain('→')
 expect(pulse).toContain('Add pressure')
})

const pressureDay=(day:number)=>row(String(day),'pressure',['8','7','6'],{completedAt:new Date(2026,10,day,12).toISOString()})
it('requires distinct days, matching drills and two accurate rounds in one session',()=>{
 const now=new Date(2026,10,30)
 const other=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const session={...pressureDay(24),cardId:other.id,note:drillSessionNote(other,{...newDrillPractice(other,'pressure')!,results:['8','7','6']},'')}
 const practice=[pressureDay(17),pressureDay(18),pressureDay(18),session,{...pressureDay(19),playerUserId:'other'},pressureDay(31)]
 expect(practiceAwards('owner',practice,now).map(a=>a.count)).toEqual([2,1,2,0,2])
 expect(practiceAwards('owner',[...practice,pressureDay(23),row('fine','control',['8','8',''],{completedAt:pressureDay(22).completedAt})],now).map(a=>a.rank)).toEqual([2,1,1,0,2])
})
it('counts only distinct days with a new full-session best, across weeks and time changes',()=>{
 const now=new Date(2026,10,30)
 const scored=(day:number,hits:number,hour=12)=>row(String(day)+'-'+hour,'control',[String(hits),'6','7'],{completedAt:new Date(2026,10,day,hour).toISOString()})
 const baseline=scored(1,3)
 const first=[baseline,scored(2,4),scored(2,5,14),scored(3,5)]
 const earned=(rows:TrainingSession[])=>practiceAwards('owner',rows,now).slice(-2).map(item=>item.rank)
 expect(earned([baseline,scored(1,7),{...scored(2,8),playerUserId:'other'},scored(31,9)])).toEqual([0,0])
 expect(earned(first)).toEqual([1,2])
 expect(earned([...first,scored(4,6),scored(5,7)].reverse())).toEqual([2,3])
 expect(earned([...first,scored(4,6),scored(5,7),scored(6,8),scored(7,9)])).toEqual([3,3])
 expect(earned([baseline,scored(3,4),scored(5,3),scored(7,4)])).toEqual([1,0])
})
it('remembers earned badges without saving notes or carrying them across accounts',()=>{
 const saved=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key)})
 try{
  const practices=[1,2,3].map(day=>({...pressureDay(day),completedAt:new Date(2020,1,day).toISOString()}))
  rememberPracticeAwards('owner',practices)
  expect([...saved.values()]).toEqual(['rhythm,pressure,streak:2'])
  expect(rememberPracticeAwards('owner',[]).map(a=>a.count)).toEqual([3,0,3,0,3])
  expect(rememberPracticeAwards('other',[]).map(a=>a.count)).toEqual([0,0,0,0,0])
  clearPracticeAwards('owner')
  expect(saved.size).toBe(0)
 }finally{vi.unstubAllGlobals()}
})

it('awards the highest qualifying level and tracks progress toward the next medal',()=>{
 const now=new Date(2026,11,1)
 const rows=[1,2,3,4,5,6,7,8].map(pressureDay)
 const accurate=row('accurate','control',['9','9','0'])
 expect(practiceAwards('owner',[...rows.slice(0,4),{...accurate,completedAt:rows[0].completedAt}],now).map(a=>a.tier)).toEqual(['Silver','Silver','Bronze','','Silver'])
 expect(practiceAwards('owner',[...rows,row('perfect','control',['10','10','0'])],now).map(a=>a.tier)).toEqual(['Gold','Gold','Gold','','Gold'])
 expect(practiceAwards('owner',[],now,['rhythm','precision:2','pressure:3']).map(a=>a.rank)).toEqual([1,2,3,0,0])
 expect(practiceAwards('owner',[accurate],now,['precision:3'])[1].rank).toBe(3)
})

it('holds the TiQ goal through Sunday and awards one Court Star per player per week',()=>{
 const saved=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key)})
 try{
  const date=(d:number)=>new Date(2026,11,d,12)
  const drill=(day:number,counts:string[])=>row(String(day),'control',counts,{completedAt:date(day).toISOString()})
  const baseline=drill(13,['7','8','7'])
  const first=weeklyChallenge('owner',[baseline],card.id,date(14))
  expect(first?.challenge.target).toBe(8)
  expect(first?.count).toBe(0)
  const history=[baseline,drill(15,['8','7','6']),drill(16,['8','6','5']),drill(17,['8','8','6'])]
  expect(weeklyChallenge('owner',history,'serve-target-call',date(16))?.count).toBe(1)
  expect(weeklyChallenge('owner',history,undefined,date(17))?.unlocked).toBe(true)
  expect(weeklyChallenge('owner',history,undefined,date(20))?.unlocked).toBe(false)
  expect(weeklyHonors('owner')).toContain('1 weekly challenge won')
  expect(weeklyHonors('other')).toBe('')
  expect(weeklyChallenge('owner',history,undefined,date(21))).toBeNull()
  expect(weeklyChallenge('owner',history,'',date(21))?.challenge.cardId).toBe(card.id)
  challengeStore('owner').clear()
  expect(weeklyHonors('owner')).toBe('')
 } finally {vi.unstubAllGlobals()}
})

it('keeps personal target feedback per account and session, separately from measured benchmarks',()=>{
 const store=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)})
 try{
  const session=row('one','control',['9','8','7'])
  expect(recordPracticeGoal('player','one','close')).toBe(true)
  expect(practiceGoals('other').size).toBe(0)
  expect(practiceGoals('player').get('two')).toBeUndefined()
  const result=practiceRecommendationHtml([session],card,practiceGoals('player').get('one'))
  expect(result).toContain('Benchmark met')
  expect(result).not.toContain('Add pressure')
  expect(result).toContain('Keep the same target')
  const pressure=row('one','pressure',['8','8','7'])
  const saved={...pressure,playerUserId:'player',note:'Practice target: '+weekTarget(card.id,true)!.target+'\n\n'+pressure.note}
  expect(timelineChallenge('player',[saved],saved)).toMatchObject({pressure:false,focus:weekTarget(card.id,false)})
  expect(recordPracticeGoal('player','one','close')).toBe(true)
  expect(practiceGoals('player').size).toBe(0)
  expect(recordPracticeGoal('player','one','unknown')).toBe(false)
 }finally{vi.unstubAllGlobals()}
})

it('compares only the same player, version, setting and recorded rounds this week',()=>{
 const session=(day:number,extra:Partial<TrainingSession>={})=>row(String(day),'control',['6','6','6'],{completedAt:new Date(2026,10,day,12).toISOString(),...extra})
 const latest=session(7)
 const other=[session(6,{playerUserId:'other'}),session(5,{context:'alone'}),session(4,{note:row('p','pressure',['5','5','5']).note}),session(3,{note:row('r','control',['2','','3']).note})]
 expect(weeklyResultsHtml('owner',[...other,latest])).not.toContain('→')
 expect(weeklyResultsHtml('owner',[...other,latest,session(1,{note:row('s','control',['7','7','7']).note})])).toContain('21/30 → 18/30')
 expect(weeklyResultsHtml('owner',[session(1,{note:'No counts'})])).toBe('')
 expect(weeklyResultsHtml('other',[latest])).toBe('')
})
it('keeps self-reported goals separate from measured weekly results and holds pressure',()=>{
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([['one','retry']])})
 try{
  const rows=[row('one','control',['9','8','7'])]
  const now=new Date(2026,10,23,12)
  expect(goalDrill(monthlyGoal('owner',rows,now)).pressure).toBe(false)
  expect(suggestedWeek(rows,null,null,now).picks[0].version).toBe('control')
  const output=weeklyResultsHtml('owner',rows)
  expect(output).toContain('24/30')
  expect(output).toContain('Personal target · Not yet')
  expect(output).toContain('data-history-version="control"')
  expect(output).not.toContain('Add pressure')
  const manual=weeklyResultsHtml('owner',[row('one','control',[],{note:'Private note'})])
  expect(manual).toContain('Personal target')
  expect(manual).not.toContain('Private note')
 }finally{vi.unstubAllGlobals()}
})

it('schedules only a supported original target without private results or notes',()=>{
 const saved=row('one','control',[],{note:'Practice target: Aim deep.\n\nPrivate result'})
 expect(practiceRetryTarget(saved)).toEqual({cardId:card.id,target:'Aim deep.'})
 for(const note of ['Private note','Practice target: ','Practice target: Aim deep.\nPrivate note','Practice target: '+'a'.repeat(161)]){
  expect(practiceRetryTarget({...saved,note})).toBeNull()
 }
 expect(practiceRetryTarget({...saved,cardId:'retired-drill'})).toBeNull()
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([['one','close']])})
 try{
  const output=weeklyResultsHtml('owner',[saved])
  expect(output).toContain('Schedule retry')
  expect(output).not.toContain('Private result')
  expect(weeklyResultsHtml('owner',[{...saved,note:'Private result'}])).not.toContain('Schedule retry')
 }finally{vi.unstubAllGlobals()}
})

it('recognizes only a new success after an earlier miss on the exact same drill and target',()=>{
 const note='Practice target: Hit the outside lane.\n\nPrivate practice note.'
 const now=row('now','control',[],{note})
 const before={...now,id:'before',completedAt:'2026-11-12T12:00:00Z'}
 const goals=new Map<string,'met'|'retry'|'close'>([['now','met'],['before','retry']])
 expect(breakthroughHtml(now,[before],goals)).toContain('Not yet on')
 for(const wrong of [{playerUserId:'other'},{cardId:'serve-target-call'},{note:'Practice target: Different target'},{completedAt:now.completedAt},{completedAt:'2026-12-01T12:00:00Z'}]){
  expect(breakthroughHtml(now,[{...before,...wrong}],goals)).toBe('')
 }
 const between={...before,id:'between',completedAt:'2026-11-21T12:00:00Z'}
 goals.set('between','met')
 expect(breakthroughHtml(now,[before,between],goals)).toBe('')
 goals.set('now','close')
 expect(breakthroughHtml(now,[before],goals)).toBe('')
 goals.set('now','met')
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([...goals])})
 try{
  const weekly=weeklyResultsHtml('owner',[now],[before,now])
  expect(weekly).toContain('Target reached!')
  expect(weekly).not.toContain('Private practice note')
  expect(weeklyResultsHtml('owner',[now])).not.toContain('Target reached!')
 }finally{vi.unstubAllGlobals()}
})
it('shows the latest comparable result per local week across New Year and distinguishes zero from missing',()=>{
 const at=(day:number)=>new Date(2027,0,day,12).toISOString()
 const current=row('today','control',['8','9','7'],{completedAt:at(4)})
 const prior=(day:number,n:string)=>row(String(day),'control',[n,n,n],{completedAt:at(day)})
 const history=[current,prior(0,'4'),prior(3,'5'),prior(-17,'0'),prior(-18,'9'),
  {...prior(-5,'8'),playerUserId:'other'},{...prior(-6,'8'),context:'alone' as const},
  row('partial','control',['9','9',''],{completedAt:at(-4)}),row('pressure','pressure',['7','7','7'],{completedAt:at(-3)})]
 const trend=weeklyResultsHtml('owner',[current],history).split('class="drill-trend"')[1].split('</details>')[0]
 expect(trend.replace(/<[^>]*>/g,'')).toMatch(/Dec 140\/30Dec 21No scoreDec 2815\/30This week24\/30/)
 expect(trend).not.toContain('Keep depth')
})
it('uses comparable prior weeks, keeps a missed target in control and excludes future or unrelated scores',()=>{
 const now=new Date(2026,10,22,18)
 const latest=row('recent','control',['8','7','6'])
 const prior=row('past','control',['5','6','7'],{completedAt:new Date(2026,10,10).toISOString()})
 const rows=[prior,latest,{...latest,playerUserId:'other',completedAt:new Date(2026,10,21).toISOString()},
  {...latest,context:'alone' as const,completedAt:new Date(2026,10,12).toISOString()},
  {...latest,note:'Future',completedAt:new Date(2026,10,23).toISOString()}]
 expect(weeklyPracticePick('owner',rows,now)).toMatchObject({version:'pressure',action:'Add pressure',evidence:'18/30 → 21/30',completed:1})
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([['recent','close']])})
 try{
  expect(weeklyPracticePick('owner',rows,now)).toMatchObject({action:'Retry drill',version:'control'})
 }finally{vi.unstubAllGlobals()}
})
it('favors a current drill over a stale revisit while keeping explicit retries first',()=>{
 const now=new Date(2026,10,22,18)
 const serve=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const older=row('old','control',[],{cardId:serve.id,focusId:serve.id,drillTitle:serve.title,
  note:drillSessionNote(serve,{...newDrillPractice(serve,'control')!,results:['6','6','6']},''),
  completedAt:new Date(2026,10,6,12).toISOString()})
 const recent=row('today','control',['6','6','6'])
 expect(weeklyPracticePick('owner',[older],now)?.id).toBe(serve.id)
 expect(weeklyPracticePick('owner',[older,recent],now)?.id).toBe(card.id)
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([['old','retry']])})
 try{
  expect(weeklyPracticePick('owner',[recent,older],now)).toMatchObject({id:serve.id,action:'Retry drill'})
 }finally{vi.unstubAllGlobals()}
})
it('uses the previous comparable session for daily gains and the previous week for recap evidence',()=>{
 const now=new Date(2026,10,22,18)
 const history=[row('now','control',['8','7','6']),row('previous','control',['6','6','6'],{completedAt:new Date(2026,10,19).toISOString()}),
  row('week','control',['8','7','7'],{completedAt:new Date(2026,10,12).toISOString()}),
  row('alone','control',['5','6','7'],{completedAt:new Date(2026,10,21).toISOString(),context:'alone'})]
 expect(weeklyPracticePick('owner',history,now)?.evidence).toBe('22/30 → 21/30')
 const daily=todayTraining('owner',history,now)
 expect(daily.drill?.evidence).toBe('18/30 → 21/30')
 expect(daily.weekly.gain).toMatchObject({before:18,after:21,attempts:30})
})
it('revisits older drills, repeats below benchmark, and retires stale or unscored results',()=>{
 const session=row('work','control',['6','5','7'])
 const pick=(day:number)=>weeklyPracticePick('owner',[session],new Date(2026,10,day,18))
 expect(pick(22)).toMatchObject({action:'Repeat drill',version:'control'})
 expect(pick(23)).toMatchObject({action:'Revisit drill',completed:0})
 const older={...session,id:'earlier',completedAt:new Date(2026,10,21).toISOString()}
 expect(weeklyPracticePick('owner',[older,session],new Date(2026,10,23))?.evidence).toBe('18/30')
 expect(pick(44)).toBeUndefined()
 expect(weeklyPracticePick('owner',[session,{...session,note:'No counts',completedAt:new Date(2026,10,23).toISOString()}],new Date(2026,10,24))).toBeUndefined()
})

it('uses local Monday boundaries and comparable completed sessions for weekly highlights',()=>{
 const now=new Date(2026,10,20,18)
 const at=(day:number,counts:string[],extra:Partial<TrainingSession>={})=>row('day'+day,'control',counts,{completedAt:new Date(2026,10,day,12).toISOString(),...extra})
 const sessions=[at(15,['4','5','6']),at(17,['6','7','7']),at(18,['8','','8']),at(19,['9','9','9'],{context:'alone'}),at(20,['8','8','7']),at(21,['10','10','10']),at(16,['9','9','9'],{playerUserId:'other'})]
 const summary=weeklyHighlights('owner',sessions,now)
 expect(summary).toMatchObject({days:4,streak:4,played:[false,true,true,true,true,false,false],top:{before:15,after:20,best:true}})
 expect(weeklyHighlights('owner',[...sessions,at(10,['10','10','9'])],now).best).toBeUndefined()
 expect(weeklyHighlights('owner',[sessions[1],sessions[1]],now)).toMatchObject({days:1,streak:1,top:undefined})
 expect(weeklyHighlightsHtml('other',[],now)).toBe('')
 expect(weeklyHighlightsHtml('owner',sessions,now)).not.toContain('Keep depth.')
})

it('offers pressure only after comparable scored practice and honors a retry',()=>{
 const current=row('now','control',['7','8','6'])
 const prior=row('prior','control',['5','7','6'],{completedAt:'2026-11-19T12:00:00Z'})
 const other={...prior,id:'other',playerUserId:'elsewhere'}
 const partial=row('partial','control',['7','','6'],{completedAt:prior.completedAt})
 const different={...prior,context:'alone',id:'alone'}
 expect(savedDrillChallenge([current,other,partial,different],card)?.prior).toBeUndefined()
 expect(savedDrillChallenge([current,prior],card,'retry')).toMatchObject({version:'control',advance:false})
 expect(practiceRecommendationHtml([current,prior],card,undefined,true,true)).toContain('Schedule pressure drill')
 const retry=practiceRecommendationHtml([{...current,note:'Practice target: Aim deep.\n\n'+current.note},prior],card,'retry',true,true)
 expect(retry).toContain('data-follow-up="Aim deep."')
 expect(retry).toContain('Schedule retry')
 expect(retry).not.toContain('Add pressure')
 expect(practiceRecommendationHtml([current,prior],card,undefined,true)).not.toContain('data-recap-book')
 const next=timelineChallenge('owner',[prior,current],current)
 expect(next?.pressure).toBe(true)
 expect(next?.markup).toContain('3 more on target')
 expect(next?.markup).not.toContain('Keep depth.')
 expect(timelineChallenge('other',[prior],current)).toBeNull()
 expect(timelineChallenge('owner',[prior],{...current,note:'Private note'})).toBeNull()
})
