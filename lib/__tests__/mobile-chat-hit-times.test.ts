import { describe,expect,it } from 'vitest'
import { hitDraftIssue,quickHitTimes } from '../../mobile/src/chat-hit-times'
import type { ChatHit } from '../chat-hit-contract'
import { hittingPlanStart } from '../hitting-plan'

function original(date:string,time:string):ChatHit {
  return {id:'original',room:'private',clubId:'vetta-west',proposedBy:'partner',status:'accepted',
    date,time,startsAt:hittingPlanStart({date,time})!.toISOString()}
}

describe('club time shortcuts in a direct chat',()=>{
  it('uses the club day, skips imminent times and rolls through the weekend',()=>{
    const options=quickHitTimes(undefined,new Date('2026-11-20T23:45:00Z'))
    expect(options.map(({date,time})=>[date,time])).toEqual([
      ['2026-11-21','09:00'],['2026-11-22','09:00'],['2026-11-23','18:00'],
    ])
  })
  it('handles midnight, year end and an unchanged weekday for the weekly suggestion',()=>{
    const options=quickHitTimes(original('2026-12-31','23:45'),new Date('2026-12-27T00:00Z'))
    expect(options.map(({date,time})=>[date,time])).toEqual([
      ['2027-01-01','00:15'],['2027-01-01','23:45'],['2027-01-07','23:45'],
    ])
  })
  it('keeps a morning hit at the same local hour when daylight saving begins',()=>{
    const options=quickHitTimes(original('2027-03-13','09:00'),new Date('2027-03-10T00:00Z'))
    expect(options.map(({start})=>start.toISOString())).toEqual([
      '2027-03-13T15:30:00.000Z','2027-03-14T14:00:00.000Z','2027-03-20T14:00:00.000Z',
    ])
  })
  it('skips a nonexistent next day time and an ambiguous half-hour that would go backward',()=>{
    const spring=quickHitTimes(original('2027-03-13','02:30'),new Date('2027-03-10T00:00Z'))
    expect(spring.map(slot=>slot.date)).toEqual(['2027-03-13','2027-03-20'])
    const fall=quickHitTimes(original('2026-11-01','01:45'),new Date('2026-10-30T12:00Z'))
    expect(fall.map(slot=>slot.date)).toEqual(['2026-11-02','2026-11-08'])
  })
  it('enforces the server time window for both quick times and manual edits',()=>{
    const now=new Date('2026-11-18T18:00Z')
    const last=original('2027-11-18','12:00')
    expect(quickHitTimes(last,now)).toEqual([])
    expect(hitDraftIssue(last,undefined,undefined,+now)).toBe('')
    expect(hitDraftIssue({...last,time:'12:01'},undefined,undefined,+now)).toContain('365 days')
    expect(hitDraftIssue({...last,date:'2026-11-18'},undefined,undefined,+now)).toContain('future')
    expect(hitDraftIssue({...last,date:'2027-03-14',time:'02:30'},undefined,undefined,+now)).toContain('future')
  })
  it('rejects repeats of either open plan, but allows a change of club alone',()=>{
    const confirmed=original('2026-11-18','18:00')
    const proposal=original('2026-11-18','18:30')
    const now=Date.parse('2026-11-16T12:00Z')
    expect(hitDraftIssue(confirmed,proposal,confirmed,now)).toContain('already confirmed')
    expect(hitDraftIssue(proposal,proposal,confirmed,now)).toContain('Change')
    expect(hitDraftIssue({...proposal,clubId:'vetta-sunset'},proposal,confirmed,now)).toBe('')
    expect(hitDraftIssue({...proposal,clubId:'unlisted'},proposal,confirmed,now)).toContain('listed club')
  })
})
