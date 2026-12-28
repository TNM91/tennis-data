import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {SchoolBoard} from '../school-dashboard'
import {practiceAccessRead,samePracticeAccess,watchPracticeAccess} from '../../mobile/src/school-practice-access'

beforeEach(()=>{vi.useFakeTimers()})
afterEach(()=>{vi.useRealTimers()})

const idle=()=>({coaching:{detail:null},center:{feedback:[]}} as unknown as SchoolBoard)
it('requests only the current shared view and ignores unrelated schedule changes',()=>{
 const page=idle()
 expect(practiceAccessRead(page)).toBeUndefined()
 page.center!.feedback.push({post:'A',revision:1,reply:true,starts:'now'})
 expect(practiceAccessRead(page)).toEqual({intent:'center'})
 page.guardianActivity={items:[],pending:['conduct']}
 expect(practiceAccessRead(page)).toEqual({intent:'guardianActivity'})
 const before=structuredClone(page)
 page.guardianActivity.pending=[]
 expect(samePracticeAccess(before,page)).toBe(false)
 const current={...page,coaching:{detail:{post:'B',members:[{code:'athlete',followUp:{allowed:true}}]}}} as unknown as SchoolBoard
 expect(practiceAccessRead(current)).toEqual({intent:'practice',post:'B'})
 expect(samePracticeAccess(current,{...current,students:125})).toBe(true)
 const revoked=structuredClone(current)
 revoked.coaching.detail!.members=[]
 expect(samePracticeAccess(current,revoked)).toBe(false)
 expect(practiceAccessRead(revoked)).toEqual({intent:'center'})
})

it('bounds reads on an unattended screen and stops after hiding records',async()=>{
 const read=vi.fn(async()=>{}),hide=vi.fn()
 watchPracticeAccess(new EventTarget(),read,hide,new EventTarget())
 await vi.advanceTimersByTimeAsync(29_999)
 expect(read).not.toHaveBeenCalled()
 await vi.advanceTimersByTimeAsync(90_001)
 expect(read).toHaveBeenCalledTimes(3)
 expect(hide).toHaveBeenCalledWith('idle')
 expect(vi.getTimerCount()).toBe(0)
})

it('notices one withdrawn check-in at the end of a 125-player practice roll',()=>{
 const view=idle()
 const members=Array.from({length:125},(_,i)=>{
  const code=(i+1).toString(16).toUpperCase().padStart(8,'0')
  return {
   handle:code+'-abcd-4000-a000-000000000000',code,hint:'T***',
   attendance:'present',cue:'none',medal:'none',drill:'wall-rally-rhythm',revision:3,
   followUp:{allowed:true,consent:null,report:'help',reportedAt:'2026-12-27T12:00:00Z',response:'demo',respondedAt:'2026-12-27T12:02:00Z'},
  } as const
 })
 view.coaching.detail={post:'practice',starts:'2026-12-27T11:30:00Z',checkIn:true,started:true,plan:null,members}
 const changed=structuredClone(view)
 expect(samePracticeAccess(view,changed)).toBe(true)
 delete changed.coaching.detail!.members[124].followUp
 expect(samePracticeAccess(view,changed)).toBe(false)
 console.info('Synthetic 125-player members array, uncompressed bytes:',Buffer.byteLength(JSON.stringify(members)))
})

it('editing extends the idle window without delaying the permission check',async()=>{
 const host=new EventTarget(),read=vi.fn(async()=>{}),hide=vi.fn()
 const stop=watchPracticeAccess(host,read,hide,new EventTarget())
 await vi.advanceTimersByTimeAsync(119_000)
 host.dispatchEvent(new Event('input'))
 await vi.advanceTimersByTimeAsync(1000)
 expect(read).toHaveBeenCalledTimes(4)
 expect(hide).not.toHaveBeenCalled()
 stop()
 expect(vi.getTimerCount()).toBe(0)
})

it.each(['offline','timeout','leave'])('discards an outstanding check on %s',async reason=>{
 const network=new EventTarget(),hide=vi.fn()
 let finish!:()=>void
 const read=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve}))
 const stop=watchPracticeAccess(new EventTarget(),read,hide,network)
 await vi.advanceTimersByTimeAsync(30_000)
 if(reason==='offline')network.dispatchEvent(new Event('offline'))
 if(reason==='leave')stop()
 if(reason==='timeout')await vi.advanceTimersByTimeAsync(8_000)
 if(reason!=='leave')expect(hide).toHaveBeenCalledWith('unverified')
 finish()
 await vi.advanceTimersByTimeAsync(120_000)
 expect(hide).toHaveBeenCalledTimes(reason==='leave'?0:1)
 expect(read).toHaveBeenCalledTimes(1)
 expect(vi.getTimerCount()).toBe(0)
})

it('fails closed after a rejected check without retrying',async()=>{
 const hide=vi.fn(),read=vi.fn(async()=>{throw Error('access changed')})
 watchPracticeAccess(new EventTarget(),read,hide,new EventTarget())
 await vi.advanceTimersByTimeAsync(150_000)
 expect(hide).toHaveBeenCalledWith('unverified')
 expect(read).toHaveBeenCalledTimes(1)
 expect(vi.getTimerCount()).toBe(0)
})
