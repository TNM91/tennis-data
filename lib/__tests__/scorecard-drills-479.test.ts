import {afterEach,expect,it,vi} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {tiqSkills} from '../tiq-assessment-skills'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {drillGoalHtml,scorecardDrills} from '../../mobile/src/scorecard-drills'

const now=new Date(2026,11,23,18)
const id='serve-target-call'
function session(day:number,results:string[],version:'control'|'pressure'='control',changes:Partial<TrainingSession>={}):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id===(changes.cardId??id))!
 const note=drillSessionNote(card,{...newDrillPractice(card,version)!,results},'Private coach note')
 return {id:String(day),playerUserId:'owner',cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:card.title,
  rating:3,note,elapsedSeconds:600,completedAt:new Date(2026,11,day,12).toISOString(),context:'alone',feeling:'ready',
  accessMode:'player_plus',sharedWithCoach:false,workType:'court',...changes}
}
const pick=(rows:TrainingSession[])=>scorecardDrills('owner',rows,now).get('singles/'+id)!
afterEach(()=>{vi.unstubAllGlobals()})

it('limits rematch practice evidence to the requested drills and dates without retaining notes',()=>{
 const rows=[session(23,['7','8','6']),session(21,['6','6','6']),session(22,['9','9','9'],'pressure',{context:'doubles'})]
 const goals=scorecardDrills('owner',rows,now,{ids:[id],since:new Date(2026,11,22).getTime()})
 expect(goals.size).toBe(2)
 const recent=goals.get('singles/'+id)?.latest
 expect(recent?.score).toBe('21/30')
 expect(recent?.prior).toBeUndefined()
 expect(JSON.stringify([...goals.values()])).not.toContain('Private coach note')
 expect(pick(rows).latest?.prior).toBe('18/30')
})

it('uses the next available tier for every assessment drill and never writes or awards a medal on open',()=>{
 const setItem=vi.fn()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>key==='practice-trophies:v1:owner'?'precision:2':null,setItem})
 const goals=scorecardDrills('owner',[],now)
 for(const {drill} of tiqSkills)for(const format of ['singles','doubles']){
  const goal=goals.get(format+'/'+drill.id)
  expect(goal?.medalTarget).toMatchObject({cardId:drill.id,pressure:false,medal:{id:'precision',next:'Gold'}})
  expect(drillGoalHtml(goal)).toContain('10/10')
  expect(drillGoalHtml(goal)).not.toContain('Last')
 }
 expect(setItem).not.toHaveBeenCalled()
 expect(drillGoalHtml(undefined)).toBe('')
})

it('compares full results only in the correct context and difficulty, excluding wrong accounts and future sessions',()=>{
 const rows=[
  session(21,['7','8','6']),session(15,['5','6','7']),
  session(22,['9','9','9'],'control',{playerUserId:'another'}),
  session(24,['10','10','10']),session(23,['7','6',''],'control'),
  session(16,['6','6','7'],'pressure'),session(20,['6','5','6'],'control',{context:'partner'}),
  session(19,['7','3','6'],'control',{note:'Self-reported best 30/30'}),
  session(17,['9','9','9'],'control',{context:'doubles'}),
 ]
 const goal=pick(rows)
 expect(goal.latest).toMatchObject({score:'21/30',prior:'18/30'})
 expect(goal.medalTarget).toMatchObject({pressure:true,medal:{id:'pressure',next:'Bronze'}})
 expect(JSON.stringify(goal)).not.toContain('Private coach note')
 expect(pick([rows[2],rows[3]]).medalTarget?.medal.next).toBe('Bronze')
})

it('counts pressure days on this drill only and resets difficulty after two low sessions',()=>{
 const hits=['7','8','6']
 const rows=[session(23,hits,'pressure'),session(23,hits,'pressure',{id:'repeat'}),
  session(20,hits,'pressure',{cardId:'return-depth-lane'})]
 expect(pick(rows).medalTarget?.cue).toContain('1 of 3 days · Today counted')
 const resets=pick([session(22,['1','4','5'],'pressure'),session(23,['3','2','6'],'pressure')])
 expect(resets).toMatchObject({pressure:false,medalTarget:{medal:{id:'precision'}}})
})

it('does not offer a completed gold tier or turn a partial drill into a personal trend',()=>{
 const goal=pick([session(22,['10','10',''],'control')])
 expect(goal.medalTarget).toBeUndefined()
 expect(goal.latest).toBeUndefined()
 expect(drillGoalHtml(goal)).toBe('')
})
