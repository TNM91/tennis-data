import {coverage,seasonTarget} from '../../mobile/src/season-outlook'
import {expect,it,vi} from 'vitest'
import {seasonDates} from '../../mobile/src/season-drafts'
const slot={date:'2027-03-07',time:'18:00',timeZone:'America/Chicago',facility:'Court 1'}
const now=new Date('2027-03-01T04:00:00Z')
it('preserves local start times across DST and skips byes without shifting later matches',()=>{
 expect(seasonDates(slot,'A\r\nBYE\r\nB',7,now)).toEqual([{...slot,opponent:'A'},{...slot,date:'2027-03-21',opponent:'B'}])
 expect(seasonDates(slot,'A\n-\nB',14,now)[1].date).toBe('2027-04-04')
})
it('rejects invalid plans without creating a partial season',()=>{
 for(const names of ['A\n\nB','bye','A\n'+'x'.repeat(121),'A\n'.repeat(53)])expect(seasonDates(slot,names,7,now)).toEqual([])
 expect(seasonDates({...slot,time:'02:30'},'A\nB',7,now)).toEqual([])
 expect(seasonDates(slot,'A',7,new Date('2027-03-09'))).toEqual([])
 expect(seasonDates({...slot,timeZone:'unknown'},'A',7,now)).toEqual([])
})

it('counts firm replies only and never treats a surplus as a shortage',()=>{
 expect(coverage([4,2,5],6)).toMatchObject({short:2,label:'Need 2 more'})
 expect(coverage([7,1,0],6).short).toBe(0)
 expect(coverage([1,0,0],0).label).toBe('1 in')
})
it('uses lineup formats and isolates overrides by team and captain',()=>{
 const settings=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>settings.get(k),setItem:(k:string,v:string)=>settings.set(k,v)})
 try{
  const suggested=seasonTarget('a','team',[{format:'singles',players:[]},{format:'doubles',players:[]}])
  expect(suggested.count).toBe(3)
  expect(suggested.save(61)).toBe(false)
  expect(suggested.save(8)).toBe(true)
  expect(seasonTarget('a','team').count).toBe(8)
  expect(seasonTarget('a','other').count).toBe(0)
  expect(seasonTarget('b','team').count).toBe(0)
 }finally{vi.unstubAllGlobals()}
})
