import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {dailyCoachingCue} from '../../mobile/src/daily-coaching-cue'
import {playerProfile} from '../../mobile/src/player-intelligence'
import {saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import type {CountedPractice} from '../../mobile/src/tiq-practice-progress'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'

const owner='player',today='2026-12-24'
const store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,
  setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
})
afterEach(()=>vi.unstubAllGlobals())
const before:ReviewCard={id:'before',match_date:'2026-12-21',format:'singles',outcome:'Won',score:'6-4 6-4',opponent:'Private rival'}
const after:ReviewCard={...before,id:'after',match_date:today,outcome:'Lost',score:'2-6 2-6'}
const session:CountedPractice={
 sessionId:'return-drill',day:'2026-12-23',time:23,context:'partner',skill:tiqSkills.find(s=>s.id==='return')!,
 result:{version:'control',label:'Build control',counts:[7,8,8],clean:23,attempts:30,recorded:3,rounds:3,percent:77}
}
const prior:CountedPractice={...session,sessionId:'baseline',day:'2026-12-16',time:16,
 result:{...session.result,counts:[5,7,6],clean:18,percent:60}}
function mark(card:ReviewCard,work='',best=''){
 store.set(reviewKey(owner,card.id),JSON.stringify({match:reviewFingerprint(card),work,best}))
}
function coaching(rows:ReviewCard[],practices:CountedPractice[]=[],cutoff='',user=owner){
 const profile=playerProfile(user,rows,today,rows[0].format,practices)
 return dailyCoachingCue(user,profile,rows,practices,today,cutoff)
}

it('uses explicit private reviews and respects today’s saved play',()=>{
 expect(coaching([before])).toBeUndefined()
 mark(before,'return')
 expect(coaching([before])?.tip).toContain('Split at contact')
 expect(JSON.stringify(coaching([before]))).not.toContain('Private rival')
 expect(coaching([before],[],'','someone else')).toBeUndefined()
 expect(coaching([{...before,score:'6-1 6-0'}])).toBeUndefined()
 saveMatchFocus(owner,today,'singles','return')
 expect(coaching([before])).toBeUndefined()
})

it('compares the same drill on separate days, in the same setting, mode and rep count',()=>{
 mark(before,'return')
 const note=(other:CountedPractice)=>coaching([before],[session,other])
 expect(note(prior)?.title).toBe('5 more deep returns in practice')
 expect(note(prior)?.tip).toContain('service line')
 for(const change of [
  {...prior,day:session.day},{...prior,day:'2026-11-01'},{...prior,context:'alone' as const},
  {...prior,result:{...prior.result,version:'pressure' as const}},
  {...prior,result:{...prior.result,attempts:24}},{...prior,skill:tiqSkills[0]}
 ])expect(note(change)?.title).toBe('Deep returns · 23/30 in practice')
 expect(note({...prior,result:{...prior.result,clean:22}})?.title).toContain('One more clean rep')
 expect(note({...prior,result:session.result})?.title).toContain('both days')
 expect(note({...prior,result:{...prior.result,clean:26}})?.tip).toContain('Split at contact')
})

it('targets the exact first match, then uses the verdict even after a loss',()=>{
 const rows=[after,before]
 mark(before,'return')
 const check=coaching(rows,[session])
 expect(check?.check).toEqual({card:after,sessionId:session.sessionId})
 expect(check?.tip).toContain('23/30')
 mark(after,'','return')
 const held=coaching(rows,[session])
 expect(held?.title).toContain('Needs work” to “Held up')
 expect(held?.tip).toContain('Step in')
 expect(held?.check).toBeUndefined()
 mark(after,'return')
 expect(coaching(rows,[session])?.title).toContain('Your focus')
 mark(after,'return','return')
 expect(coaching(rows,[session])).toBeUndefined()
})

it('does not skip an intervening match or guess across date ties, incomplete downloads or stale results',()=>{
 mark(before,'return')
 expect(coaching([after,{...after,id:'tie'},before],[session])).toBeUndefined()
 expect(coaching([after,before],[session],session.day)).toBeUndefined()
 expect(coaching([after,before],[session],today)).toBeUndefined()
 expect(coaching([after,{...after,id:'earlier',match_date:'2026-12-23'},before],[{...session,day:'2026-12-22'}])).toBeUndefined()
 const old={...before,match_date:'2026-12-01'}
 mark(old,'return')
 expect(coaching([old])).toBeUndefined()
})

it('keeps doubles practice and partner advice separate from singles',()=>{
 const doubles={...before,format:'doubles' as const}
 mark(doubles,'return')
 const pair={...session,context:'doubles' as const}
 expect(coaching([doubles],[pair])?.tip).toContain('net player')
 expect(coaching([after],[pair])).toBeUndefined()
 mark(doubles,'','return')
 expect(coaching([doubles])?.tip).toContain('lob signal')
})
