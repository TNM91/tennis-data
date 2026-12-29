import {describe,expect,it} from 'vitest'
import type {PlayerCalendarItem} from '../player-calendar-items'
import {stLouisHittingClubs} from '../hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
import {myPartnerDrill,partnerMessage,partnerPractice,samePartnerPractice,weekPartnerDrill} from '../../mobile/src/weekly-practice-invite'
import {nextPractice} from '../../mobile/src/partner-practice-again'
import {partnerTarget,quickPartnerCue,readPartnerSessions,readPracticeShare,type PartnerSession} from '../partner-practice'

const now=new Date(2026,11,24,12)
const saved:PlayerCalendarItem={
 id:'practice',kind:'practice',date:'2026-12-26',time:'17:30',title:'Sensitive title',location:'Private address',
 availabilityStatus:'',recurrenceRule:'',createdAt:now.toISOString(),updatedAt:now.toISOString(),
 practiceFocus:{cardId:'return-depth-lane',target:'Private target'}
}
describe('Weekly practice invitations',()=>{
 const event='player-calendar-10000000-0000-4000-8000-000000000003',recipient='10000000-0000-4000-8000-000000000004'
 it('keeps a short practice short on both calendars without accepting free-form targets',()=>{
  const cardId='crosscourt-consistency',target=quickPartnerCue(cardId)!
  const share={event,recipient,updatedAt:saved.updatedAt,date:saved.date,time:saved.time,cardId,oneRound:true}
  expect(weekPartnerDrill(cardId,target)).toBe(true)
  expect(weekPartnerDrill('wall-rally-rhythm',target)).toBe(false)
  expect(weekPartnerDrill('split-step-rhythm','Solo warmup')).toBe(false)
  expect(partnerTarget(readPracticeShare(share))).toBe(target)
  expect(partnerTarget({cardId})).not.toBe(target)
  const preview=partnerPractice({...saved,practiceFocus:{cardId,target}},now)!
  expect(partnerMessage(preview,true)).toContain('5-minute round of Crosscourt Consistency')
  expect(partnerMessage(preview,true)).not.toMatch(/Sensitive|Private/)
  expect(()=>readPracticeShare({...share,target:'Private notes'})).toThrow()
  expect(()=>readPracticeShare({...share,oneRound:'true'})).toThrow()
  expect(()=>readPracticeShare({...share,cardId:'30-30-pressure-game'})).toThrow()
 })
 it('opens only the exact confirmed event and withholds private links from legacy clients',()=>{
  const data={id:recipient,revision:recipient,cardId:'return-depth-lane',date:saved.date,time:saved.time,
   phase:'scheduled',shared:false,partnerShared:false,phone:true,minutes:0,muted:false,myEvent:event}
  const [session]=readPartnerSessions([data]),item={...saved,id:event}
  expect(myPartnerDrill(session,item)).toMatchObject({scheduled:{eventId:event},focus:saved.practiceFocus})
  expect(myPartnerDrill(session,saved)).toBeUndefined()
  expect(myPartnerDrill(session,null)).toBeUndefined()
  expect(myPartnerDrill(session,{...item,time:'16:00'})).toBeUndefined()
  expect(myPartnerDrill(session,{...item,date:'2026-12-27'})).toBeUndefined()
  expect(myPartnerDrill(session,{...item,practiceFocus:undefined})).toBeUndefined()
  const completed={sessionId:'session',completedAt:now.toISOString()}
  expect(myPartnerDrill(session,{...item,practiceCompletion:{...completed,state:'completed'}})).toBe('completed')
  expect(myPartnerDrill(session,{...item,practiceCompletion:{...completed,state:'changed'}})).toBeUndefined()
  expect(myPartnerDrill(session,{...item,practiceCompletion:{state:'unavailable'}})).toBeUndefined()
  expect(readPartnerSessions([data],false)[0].myEvent).toBeUndefined()
  expect(readPartnerSessions([{...data,myEvent:'not-a-calendar-id'}])[0].myEvent).toBeUndefined()
 })
 it('prepares the same weekday in Central time and skips a past or nonexistent start',()=>{
  const original:PartnerSession={id:'example',revision:'revision',phase:'recap',cardId:'return-depth-lane',
   date:'2027-03-07',time:'17:30',clubId:'vetta-west',phone:true,muted:false,minutes:0,shared:true,
   partnerShared:false,nextFocus:'Recover to the middle'}
  const later=new Date('2027-03-08T01:30:00Z')
  expect(nextPractice(original,later)).toMatchObject({date:'2027-03-14',time:'17:30',club:'vetta-west',focus:original.nextFocus,review:false})
  expect(nextPractice({...original,time:'02:30'},later)).toMatchObject({date:'2027-03-21',time:'02:30'})
  expect(nextPractice(original,new Date('2027-03-14T22:31:00Z')).date).toBe('2027-03-21')
  expect(nextPractice({...original,time:'',clubId:undefined},later)).toMatchObject({date:'2027-03-14',time:'',club:''})
 })
 it('uses the public drill name, including for untimed practices, and omits free text',()=>{
  const details=partnerPractice(saved,now)!
  expect(details).toEqual({title:'Return Depth Lane',when:'Sat, Dec 26 at 5:30 PM',club:undefined})
  expect(partnerMessage(details,true)).not.toMatch(/Private|Sensitive/)
  expect(partnerPractice({...saved,time:'',date:'2027-01-02'},now)?.when).toBe('Sat, Jan 2, 2027 (time flexible)')
 })
 it('can include only an opted-in listed club name, never a court label or street address',()=>{
  const club=stLouisHittingClubs[0]
  const details=partnerPractice({...saved,location:practiceCourtLocation(club,'Private court access')},now)!
  expect(partnerMessage(details,false)).not.toContain(club.name)
  expect(partnerMessage(details,true)).toContain(club.name)
  expect(partnerMessage(details,true)).not.toContain(club.destination)
  expect(partnerMessage(details,true)).not.toMatch(/Sensitive|Private/)
 })
 it('will not invite from deleted, past, completed, changed or unrelated events',()=>{
  expect(samePartnerPractice(saved,{...saved},now)).toBe(true)
  expect(samePartnerPractice(saved,null,now)).toBe(false)
  expect(samePartnerPractice(saved,saved,new Date(2026,11,26,17,30))).toBe(false)
  const changes:Partial<PlayerCalendarItem>[]=[
   {id:'other'},{time:'18:30'},{date:'2026-12-25'},{updatedAt:'other'},{location:'Elsewhere'},
   {practiceFocus:undefined},{practiceFocus:{cardId:'return-depth-lane',target:'Different target'}},
   {kind:'match'},{recurrenceRule:'FREQ=WEEKLY'},{practiceCompletion:{state:'unavailable'}},
   {practiceCompletion:{state:'changed',sessionId:'session',completedAt:now.toISOString()}},
   {practiceCompletion:{state:'completed',sessionId:'session',completedAt:now.toISOString()}}
  ]
  for(const change of changes)expect(samePartnerPractice(saved,{...saved,...change},now)).toBe(false)
 })
})
