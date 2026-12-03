import {it,expect} from 'vitest'
import type {PlayerPractice} from '../native-player-practice-contract'
import {playerPracticeCalendarPreview,samePlayerPracticeTravel} from '../player-practice-calendar'
import {buildPracticeIcs} from '../captain-practice-rsvp'
const practice:PlayerPractice={id:'44444444-4444-4444-8444-444444444444',title:'Return & first ball',date:'2026-12-04',time:'18:00:00',endTime:'19:30:00',facility:'Vetta West · Court 3',focus:'Practice focus: Return deep\nPlease mark In, Out, or Maybe.',status:'confirmed',updatedAt:'2026-12-03T12:00:00Z',capacity:1,inCount:1,waitlistCount:0,mine:{id:'55555555-5555-4555-8555-555555555555',name:'Private player name',response:'in',displayStatus:'in',note:'Private note never export',confirmedAt:null,updatedAt:'2026-12-03T12:00:00Z'}}

it('exports the exact title, court and minute range without the player, note, roster or RSVP link',()=>{
 const p=playerPracticeCalendarPreview(practice,'Aces')!,url=new URL(p.googleUrl)
 expect(url.searchParams.get('text')).toBe(practice.title)
 expect(url.searchParams.get('dates')).toBe('20261204T180000/20261204T193000')
 expect(url.searchParams.get('location')).toBe(practice.facility)
 expect(url.searchParams.get('details')).toBe('Return deep')
 expect(url.searchParams.has('recur')).toBe(false)
 const ics=buildPracticeIcs({uid:'captain-practice-'+practice.id,...p.input})
 expect(ics).toContain('SUMMARY:Return & first ball')
 for(const text of ['Private player name','Private note','55555555','Please mark','/practice/']){
  expect(ics).not.toContain(text);expect(p.googleUrl).not.toContain(text)
 }
})
it('requires an open occurrence and valid times, and exposes the existing fallback honestly',()=>{
 for(const change of [{status:'cancelled'},{status:'completed'},{time:''},{time:'24:00'},{time:'18:00:30'},{endTime:'17:00'},{date:'2026-02-30'}])expect(playerPracticeCalendarPreview({...practice,...change} as PlayerPractice,'Aces')).toBeNull()
 expect(playerPracticeCalendarPreview({...practice,time:'23:00',endTime:''},'Aces')).toMatchObject({endTime:'23:59',estimatedEnd:true})
})
it('requires renewed review for changed travel details while keeping a changed RSVP note private',()=>{
 expect(samePlayerPracticeTravel(practice,{...practice,mine:{...practice.mine,note:'Other private note'}})).toBe(true)
 for(const change of [{updatedAt:'2026-12-04T12:00:00Z'},{date:'2026-12-05'},{facility:'Different club'},{status:'cancelled'},{time:'19:00'},{focus:'Different focus'},{title:'Different practice'}])expect(samePlayerPracticeTravel(practice,{...practice,...change} as PlayerPractice)).toBe(false)
})
