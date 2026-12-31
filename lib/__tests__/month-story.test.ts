import {afterEach,expect,it,vi} from 'vitest'
import {requestedDrill} from '../../mobile/src/coach-practice-request'
import {monthCourtReport} from '../../mobile/src/month-court-report'
import {monthMoment,monthPriorities,monthRequest,monthSkillEvidence} from '../../mobile/src/month-story'
import {monthImpact} from '../../mobile/src/month-impact'
import {reviewFingerprint} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import {monthPerformance,monthPerformanceHtml} from '../../mobile/src/month-performance'
import {tiqPlayer,tiqAnswers,tiqAccountServer} from '../../tests/fixtures/tiq-account-server'
import type {TiqAssessment,TiqHistory} from '../tiq-self-assessment'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'

const now=new Date(2027,0,15,12)
const history=(...items:TiqAssessment[]):TiqHistory=>({
 owner:tiqPlayer,student:null,head:items[0]??null,items,next:null,coaches:[],moreCoaches:false,shares:[]
})
const report=(tiq:TiqHistory)=>monthPerformance(tiqPlayer,[],now,tiq)

function serve(day:number,count:number,settings:Partial<TrainingSession>={},version:'control'|'pressure'='control'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const drill=newDrillPractice(card,version)!
 drill.results.fill(String(count))
 return {id:'run-'+day+'-'+count,playerUserId:tiqPlayer,cardId:card.id,focusId:card.id,
  focusTitle:card.title,drillTitle:card.title,rating:4,note:drillSessionNote(card,drill,'Private practice note'),
  elapsedSeconds:420,completedAt:new Date(2027,0,day,10).toISOString(),context:'alone',feeling:'ready',
  accessMode:'player_plus',sharedWithCoach:false,workType:'court',...settings}
}
afterEach(()=>vi.unstubAllGlobals())

const scored=(rows:TrainingSession[])=>monthPerformance(tiqPlayer,rows,now,null)
const match=(day:number)=>({id:String(day),format:'singles' as const,opponent:'Private rival',
 outcome:'Lost' as const,match_date:'2027-01-'+String(day).padStart(2,'0'),score:'3-6 4-6'})
const court=monthCourtReport([],[match(8),match(12),match(14)],now,'','',{links:[],assignments:[]})

function reviews(held=false){
 const matches=[match(8),match(12)]
 const store=new Map(matches.map(m=>[reviewKey(tiqPlayer,m.id),JSON.stringify({match:reviewFingerprint(m),
  best:held?'serve':'return',work:held?'return':'serve',extra:'Personal cue'})]))
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null})
 return monthImpact(tiqPlayer,[serve(7,6),serve(11,9)],{matches,more:false},now)
}
it('orders unique priorities by first-hand evidence and keeps the display within three choices',()=>{
 const {add}=tiqAccountServer()
 const result=report(history(add(tiqPlayer,{...tiqAnswers,serve:0,net:1,movement:1},'2027-01-12')))
 const choices=monthPriorities(result,court,reviews())
 expect(choices.map(c=>c.skill.id)).toEqual(['serve','rally','movement'])
 expect(choices[0]).toMatchObject({format:'singles',reason:expect.stringContaining('2 of 2')})
 expect(monthPriorities(result,{...court,partialMatches:true},reviews())[0].format).toBeUndefined()
 expect(monthPriorities(scored([]))).toEqual([])
 expect(monthPriorities(scored([]),court)).toHaveLength(1)
})
it('uses the latest comparable practice decline without treating a different setup as a setback',()=>{
 expect(monthPriorities(scored([serve(10,9),serve(13,5)]))[0].reason).toContain('27 to 15')
 expect(monthPriorities(scored([serve(10,9),serve(13,5,{context:'doubles'})]))).toEqual([])
})
it('celebrates a strict monthly best only on separate days in the same setup',()=>{
 const rows=[serve(3,5),serve(12,8)]
 expect(monthMoment(scored(rows))?.title).toContain('Month’s best')
 for(const earlier of [serve(12,5),serve(3,9),serve(3,8),serve(2,6,{context:'partner'}),serve(4,7,{},'pressure'),
  serve(4,5,{playerUserId:'another'}),serve(-1,4)]){
  expect(monthMoment(scored([earlier,rows[1]]))?.title??'').not.toContain('Month’s best')
 }
 expect(monthMoment(scored([...rows,serve(1,10)]))?.title).toBe('Serve progress')
 expect(monthMoment(scored(rows),{...court,limited:true})).toBeUndefined()
})
it('celebrates a recurring strength even in a loss and only falls back to a real streak',()=>{
 expect(monthMoment(scored([]),court,reviews(true))?.title).toBe('Serve held up')
 expect(monthMoment(scored([]),court,[],3)?.title).toBe('3 days in a row')
 expect(monthMoment(scored([]),court,[],1)).toBeUndefined()
})
it('shows exactly six equal core skill answers and separates counted drills from the rating',()=>{
 const {add}=tiqAccountServer()
 const account=history(add(tiqPlayer,{...tiqAnswers,serve:3},'2027-01-15'),add(tiqPlayer,tiqAnswers,'2027-01-02'))
 const performance=monthPerformance(tiqPlayer,[serve(9,1),serve(11,2)],now,account)
 expect(performance.trend).toEqual(report(account).trend)
 const evidence=monthSkillEvidence(performance)
 expect(evidence).toHaveLength(6)
 expect(evidence[0]).toEqual({skill:'Serve',level:'Under pressure',before:'Steady',scored:true})
 expect(evidence.slice(1).every(row=>!row.scored)).toBe(true)
 expect(monthSkillEvidence(report({...account,owner:'other'}))).toEqual([])
 expect(monthSkillEvidence(report({...account,student:'child'}))).toEqual([])
})
it('labels the next calendar month and ignores uncounted practice',()=>{
 const {add}=tiqAccountServer()
 const result=report(history(add(tiqPlayer,tiqAnswers,'2027-01-08')))
 const text=monthPerformanceHtml(result)
 expect(text).toContain('Practice priorities · February')
 expect(text).not.toContain('Ask my coach')
 expect(monthMoment(scored([serve(10,6),serve(13,9,{note:'No counts'})]))).toBeUndefined()
})
it('shares only the selected highlights in an editable request for the exact drill and format',()=>{
 const impact=reviews(),results=scored([serve(11,9)])
 const [pick]=monthPriorities(results,court,impact)
 const request=monthRequest(results,impact,pick,'singles')
 expect(request.draft([])).toBe('Could you assign Serve Target Call for singles?')
 expect(request.draft(['practice'])).toContain('27 of 30')
 expect(request.draft(['practice'])).not.toContain('reviews')
 const draft=request.draft(['reviews','practice','Private rival','extra'])
 expect(draft).toContain('2 need work')
 expect(draft).not.toMatch(/Private|Personal|2027|TiQ|3-6|Jan/)
 expect(requestedDrill(draft)).toMatchObject({skill:{id:'serve'},format:'singles'})
 expect(monthRequest(scored([serve(11,9,{context:'singles'})]),impact,pick,'doubles').items.map(i=>i.id)).toEqual(['focus'])
 impact[0].skills[0].limited=true
 expect(monthRequest(results,impact,pick,'singles').draft(['reviews'])).not.toContain('reviews')
})
