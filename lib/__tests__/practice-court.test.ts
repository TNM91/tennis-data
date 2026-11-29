import {describe,it,expect} from 'vitest'
import {stLouisHittingClubs} from '../hitting-clubs'
import {calendarDraft} from '../native-calendar-contract'
import {practiceCourtLocation,practiceCourtFromLocation,practiceCourtDisplayLocation,practiceCourtLabelLimit} from '../../mobile/src/practice-court'

describe('private practice court locations',()=>{
 it('round-trips every existing club and court label within the calendar limit',()=>{
  for(const club of stLouisHittingClubs){
   for(const label of ['', 'Court 2', 'North end · Court 4', 'x'.repeat(practiceCourtLabelLimit)]){
    const location=practiceCourtLocation(club,label)
    expect(location.length).toBeLessThanOrEqual(160)
    expect(practiceCourtFromLocation(location)).toEqual({club,label})
   }
  }
 })
 it('does not guess a club from a similar name, arbitrary address or malformed suffix',()=>{
  const base=practiceCourtLocation(stLouisHittingClubs[0])
  for(const value of ['Vetta West','My home court','School courts',base+' Drive',base+' · ',base+' · Court 2\nElsewhere',base+' · '+'x'.repeat(41)])expect(practiceCourtFromLocation(value)).toBeUndefined()
 })
 it('shows a concise club and court label while preserving other locations literally',()=>{
  const club=stLouisHittingClubs[2]
  expect(practiceCourtDisplayLocation(practiceCourtLocation(club,' Court 2 '))).toBe(club.name+' · Court 2')
  expect(practiceCourtDisplayLocation('Other court <img src=x>')).toBe('Other court <img src=x>')
 })
 it('uses the existing private calendar contract without creating a hitting plan or venue ID',()=>{
  const focus={cardId:'serve-target-call',target:'Call a target before each serve.'}
  const item=calendarDraft({id:'player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Serve practice',date:'2026-11-25',time:'18:30',location:practiceCourtLocation(stLouisHittingClubs[2],'Court 2'),kind:'practice',recurrenceRule:'',availabilityStatus:'',practiceFocus:focus})
  expect(item.practiceFocus).toEqual(focus);expect(item.hittingPlan).toBeUndefined()
  expect(item.venueDirectoryId).toBe('');expect(item.venuePreferenceId).toBe('')
 })
})
