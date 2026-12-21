import {expect,it} from 'vitest'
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
