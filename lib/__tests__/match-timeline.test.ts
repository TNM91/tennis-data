import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {timelineCheck,timelinePage} from '../../mobile/src/match-timeline'
import {matchIQ} from '../../mobile/src/match-iq'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import type {CountedPractice} from '../../mobile/src/tiq-practice-progress'

const owner='a',today='2026-12-24',store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{
  getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)
 })
})
afterEach(()=>vi.unstubAllGlobals())
const card=(day:number,overrides:Partial<ReviewCard>={}):ReviewCard=>({
 id:String(day),format:'doubles',match_date:'2026-12-'+String(day).padStart(2,'0'),
 outcome:'Won',score:'6-3 6-4',opponent:'A & B',...overrides
})
const read=(cards:ReviewCard[],practice:CountedPractice[]=[])=>matchIQ(owner,cards,'doubles',today,practice)
const session=(day:string,context='partner'):CountedPractice=>({
 sessionId:day+'-'+context,day,context,skill:tiqSkills.find(s=>s.id==='return')!,time:Date.parse(day+'T15:00:00Z'),
 result:{version:'control',label:'Build control',counts:[7,8,6],clean:21,attempts:30,recorded:3,rounds:3,percent:70}
})
function rate(row:ReviewCard,best:string,work:string,extra:object={}){
 store.set(reviewKey(owner,row.id),JSON.stringify({match:reviewFingerprint(row),best,work,...extra}))
 return row
}
function check(cards:ReviewCard[],sessions:CountedPractice[]){
 const {history,events}=read(cards,sessions)
 return timelineCheck(owner,cards,today,'doubles',history,events)
}

it('links the latest drill to the first eligible match and separates a rating from the result',()=>{
 const before=rate(card(14),'net','return')
 const after=rate(card(18,{outcome:'Lost'}),'return','serve')
 const rows=[card(20),after,card(17,{format:'singles'}),before]
 const value=check(rows,[session('2026-12-15'),session('2026-12-16')])
 expect(value).toMatchObject({
  index:1,practice:{day:'2026-12-16'},before:{state:'Needs work',date:'2026-12-14'},
  after:{state:'Held up',date:'2026-12-18',outcome:'Lost',opener:'3–6'}
 })
})
it('never skips an unreviewed match to get to a better outcome',()=>{
 const later=rate(card(19),'return','')
 const first=card(17,{outcome:'Lost'})
 expect(check([later,first],[session('2026-12-16')])?.after).toMatchObject({state:'To review',date:'2026-12-17'})
})
it('does not guess the order of same-day results or compare across an ambiguous earlier match',()=>{
 const p=session('2026-12-16')
 const pair=[card(17),card(17,{id:'second'})]
 expect(check([...pair,card(22)],[p])).toBeUndefined()
 expect(check([card(16)],[p])).toBeUndefined()
 expect(check([...pair,card(22)],[session('2026-12-18')])).toMatchObject({before:undefined,after:{date:'2026-12-22'}})
})
it('includes day 28 and excludes stale or future sessions and the wrong match format',()=>{
 const cards=[card(24)]
 expect(check(cards,[session('2026-11-26')])?.after.date).toBe(today)
 expect(check(cards,[session('2026-11-25')])).toBeUndefined()
 expect(read(cards,[session('2026-12-23','singles'),session('2026-12-25')]).events).toHaveLength(1)
})
it('compares only an earlier session with the same drill, mode and context',()=>{
 const older=session('2026-12-09'),pressure=session('2026-12-10')
 pressure.result={...pressure.result,version:'pressure'}
 const other=session('2026-12-11')
 other.skill=tiqSkills.find(skill=>skill.id==='serve')!
 const newest=session('2026-12-14')
 const list=read([],[newest,session('2026-12-13','alone'),older,pressure,other]).events
 expect(list[0]).toMatchObject({session:newest,prior:older})
 expect(read([],[newest,older,{...older,sessionId:'tie'}]).events[0]).toMatchObject({prior:undefined})
})
it('keeps the whole doubleheader together and preserves original match indices after filtering',()=>{
 const cards=[card(24),card(23),card(22),card(22,{id:'b'}),card(20)]
 rate(cards[2],'net','return')
 rate(cards[3],'return','')
 rate(cards[4],'net','')
 const events=read(cards).events
 expect(timelinePage(events,'all',3).items).toHaveLength(4)
 expect(timelinePage(events,'return',1)).toMatchObject({items:[{index:2},{index:3}],total:2})
 expect(timelinePage(events,'serve')).toEqual({items:[],total:0})
})
it('retains mixed answers in the timeline without counting them as a strength or a weakness',()=>{
 const row=rate(card(24),'return','return')
 const {history,events}=read([row])
 expect(history[0]).toMatchObject({best:undefined,work:undefined,mixed:{id:'return'}})
 expect(timelinePage(events,'return').items).toHaveLength(1)
})
it('uses only current, validated strategy choices and never copies player notes into events',()=>{
 const row=rate(card(20),'return','net',{change:{from:'serve',area:'return',result:'best'},extra:'Private text',detail:'Private text'})
 const shadow=card(20,{id:'copy',calendar_match_id:'20'})
 const {events,history}=read([row,shadow])
 expect(events).toHaveLength(1)
 expect(history[0].strategy).toEqual({label:'Serve → Return · Helped',result:'best'})
 expect(JSON.stringify(events)).not.toContain('Private text')
 expect(read([{...row,score:'6-2 6-2'}]).history[0].strategy).toBeUndefined()
 expect(matchIQ('other',[row],'doubles',today,[]).history[0].strategy).toBeUndefined()
 rate(row,'return','net',{change:{from:'serve',area:'return',result:'work'}})
 expect(read([row]).history[0].strategy).toBeUndefined()
})
