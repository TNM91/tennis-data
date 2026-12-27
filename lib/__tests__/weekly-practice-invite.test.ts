import {describe,expect,it} from 'vitest'
import type {PlayerCalendarItem} from '../player-calendar-items'
import {stLouisHittingClubs} from '../hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
import {partnerMessage,partnerPractice,samePartnerPractice} from '../../mobile/src/weekly-practice-invite'

const now=new Date(2026,11,24,12)
const saved:PlayerCalendarItem={
 id:'practice',kind:'practice',date:'2026-12-26',time:'17:30',title:'Sensitive title',location:'Private address',
 availabilityStatus:'',recurrenceRule:'',createdAt:now.toISOString(),updatedAt:now.toISOString(),
 practiceFocus:{cardId:'return-depth-lane',target:'Private target'}
}
describe('Weekly practice invitations',()=>{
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
