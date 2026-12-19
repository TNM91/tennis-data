import {expect,it} from 'vitest'
import {livePractice,remainingLabel} from '../../mobile/src/practice-live'

it('stops at zero and rounds the last fraction of a second up',()=>{
 expect([-999,0,1,60000,60001,5400000].map(remainingLabel)).toEqual(['0:00','0:00','0:01','1:00','1:01','90:00'])
})
it('accepts a paused or running clock and rejects contradictory states',()=>{
 const paused={round:2,finished:false,pausedMs:1000}
 expect(livePractice(paused)).toMatchObject(paused)
 expect(livePractice({...paused,endsAt:100})).toBeUndefined()
 expect(livePractice({...paused,round:7})).toBeUndefined()
 expect(livePractice({...paused,pausedMs:-1})).toBeUndefined()
 expect(livePractice({round:3,finished:false,endsAt:123})).toMatchObject({round:3})
 expect(livePractice({round:3,finished:true})).toMatchObject({finished:true})
})
