import {expect,it} from 'vitest'
import type {Participant,Practice,DrillUpdate} from '../school-practice'
import {coachTasks,practiceProgress} from '../../mobile/src/coaching-report'

const now=Date.parse('2026-12-24T12:00:00Z')
const check=(report:DrillUpdate['report'],response:DrillUpdate['response']=null):DrillUpdate=>
 ({allowed:true,consent:true,report,reportedAt:null,response,respondedAt:null})
const player=(handle:string,update:Partial<Participant>):Participant=>({
 handle,hint:null,code:'AB',attendance:'present',cue:'none',medal:'none',revision:1,drill:'wall-rally-rhythm',...update,
})
const session=(days:number,members:Participant[]):Practice=>({post:String(days),starts:new Date(now-86400000*days).toISOString(),
 members,started:true,plan:null,checkIn:true})
it('opens a help request before routine check-ins, old outstanding drills and attendance',()=>{
 const tasks=coachTasks([session(9,[player('away',{attendance:'away'}),player('due',{followUp:check(null)}),
  player('review',{followUp:check('done')}),player('answered',{followUp:check('done','credit')}),
  player('off',{followUp:{...check(null),allowed:false}})]),
  session(2,[player('new',{followUp:check(null)}),player('demo',{followUp:check('help')})])],now)
 expect(tasks.map(t=>t.handle)).toEqual(['demo','review','due','away'])
 expect(tasks[0].post).toBe('2')
})
it('excludes unmarked attendance, counts completed drills, and keeps the next step actionable',()=>{
 const rows=[player('a',{attendance:'unmarked',followUp:check('help')}),
  player('a',{medal:'effort',followUp:check('done')}),player('a',{attendance:'away'}),player('a',{})]
  .map((item,i)=>({item,starts:session(i,[]).starts})).reverse()
 const progress=practiceProgress(rows)
 expect(progress).toMatchObject({present:2,marked:3,completed:1,next:'Ask for a demo · Wall Rally Rhythm'})
 expect(progress.earned).toHaveLength(1)
 expect(progress.trend).toContain('Last 2 sessions: 1')
 expect(practiceProgress(rows.slice(0,3)).trend).toBe('')
})
