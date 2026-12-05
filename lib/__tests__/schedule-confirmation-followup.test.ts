import {describe,it,expect,vi} from 'vitest'
import type {ScheduleAcknowledgement,AckSource} from '../native-schedule-acknowledgement'
import {confirmationFollowup,reviewedConfirmationFollowup} from '../../mobile/src/schedule-confirmation-followup'
const resource='10000000-0000-4000-8000-000000000001'
const item=(source:AckSource='league'):ScheduleAcknowledgement=>({owner:'owner',source,resource:source==='tournament'?'tiq-native-division-'+resource+':r1-m1':resource,title:'Friday tennis',revision:'1'.repeat(32),snapshot:{date:'2099-12-12',time:'18:30',endTime:'20:00',facility:'Northside Tennis',court:'Court 3',zone:'America/Chicago',status:'scheduled'},open:true,manager:true,canAcknowledge:false,acknowledged:false,previouslyAcknowledged:false,acknowledgedAt:null,groups:[{name:'Morgan Serve',linked:true,acknowledged:false},{name:'Rally Crew',linked:false,acknowledged:false},{name:'Casey Court',linked:true,acknowledged:true}]})
describe('reviewed schedule follow-up',()=>{
 it.each(['practice','league','tournament'] as const)('shares only the selected %s recipient and complete schedule',async source=>{
  const current=item(source),draft=confirmationFollowup(current,'Morgan Serve')!,deliver=vi.fn()
  expect(draft.text).toContain('Court: Court 3');expect(draft.text).toContain('America/Chicago');expect(draft.text).toContain('RSVP separately')
  expect(draft.text).not.toContain('Rally Crew');expect(draft.text).not.toContain('Casey Court')
  const link=draft.text.match(/https:\/\/www\.tenaceiq\.com\/schedule\/confirm\?\S+/)?.[0]
  expect(link).toBeTruthy();expect(new URL(link!).searchParams.get('source')).toBe(source);expect(new URL(link!).searchParams.get('resource')).toBe(current.resource)
  expect((await reviewedConfirmationFollowup(draft,async()=>current,()=>true,deliver)).done).toBe(true);expect(deliver).toHaveBeenCalledExactlyOnceWith(draft)
 })
 it('gives unlinked contacts reply instructions without claiming an app confirmation',()=>{
  const text=confirmationFollowup(item(),'Rally Crew')!.text
  expect(text).toContain('Please reply');expect(text).toContain('will not be recorded as an app confirmation');expect(text).not.toContain('choose Schedule confirmations')
 })
 it('withholds reminders for incomplete, closed, unauthorized or ambiguous schedules',()=>{
  const base=item()
  for(const row of [{...base,manager:false},{...base,open:false},{...base,snapshot:{...base.snapshot,court:''}},{...base,snapshot:{...base.snapshot,status:'cancelled'}},{...base,snapshot:{...base.snapshot,date:'2099-02-30'}},{...base,snapshot:{...base.snapshot,time:''}},{...base,snapshot:{...base.snapshot,facility:' '}},{...base,groups:[base.groups[0],base.groups[0]]}])expect(confirmationFollowup(row,'Morgan Serve')).toBeNull()
  expect(confirmationFollowup(base,'Casey Court')).toBeNull()
 })
 it('requires another review if the schedule, role, recipient link or confirmation changes',async()=>{
  const base=item(),draft=confirmationFollowup(base,'Morgan Serve')!,deliver=vi.fn()
  for(const fresh of [{...base,revision:'2'.repeat(32)},{...base,owner:'another'},{...base,resource:'another'},{...base,manager:false},{...base,snapshot:{...base.snapshot,time:'19:30'}},{...base,groups:[{...base.groups[0],acknowledged:true}]},{...base,groups:[{...base.groups[0],linked:false}]}])expect((await reviewedConfirmationFollowup(draft,async()=>fresh,()=>true,deliver)).done).toBe(false)
  expect(deliver).not.toHaveBeenCalled()
 })
 it('checks context before and after the fresh read and propagates delivery failure',async()=>{
  const base=item(),draft=confirmationFollowup(base,'Morgan Serve')!,read=vi.fn(async()=>base),deliver=vi.fn()
  await expect(reviewedConfirmationFollowup(draft,read,()=>false,deliver)).rejects.toThrow('account changed');expect(read).not.toHaveBeenCalled()
  let active=true
  await expect(reviewedConfirmationFollowup(draft,async()=>{active=false;return base},()=>active,deliver)).rejects.toThrow('account changed');expect(deliver).not.toHaveBeenCalled()
  await expect(reviewedConfirmationFollowup(draft,read,()=>true,async()=>{throw Error('Share cancelled')})).rejects.toThrow('Share cancelled')
 })
})
