import {describe,expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import type {GroupPractice} from '../group-practice-contract'
import {calendarOccurrences,calendarExport,isCurrentCalendarOccurrence} from '../../mobile/src/calendar-data'
import {createCalendarFinder} from '../../mobile/src/calendar-finder'
import {scheduleSlots,scheduleType} from '../../mobile/src/calendar-planner'
import {chatHitEvent,practiceEvent,practiceGoogleUrl,practiceIcs,samePracticeSlot} from '../../mobile/src/group-practice-calendar'

const room='bbbbbbbb-0000-4000-8000-000000000004'
const practice:GroupPractice={
  id:'aaaaaaaa-0000-4000-8000-000000000001',revision:'aaaaaaaa-0000-4000-8000-000000000002',
  startsAt:'2027-03-14T01:30:00-06:00',court:'Vetta West Racquet Sports',capacity:6,
  mine:'in',inCount:1,players:[{id:'bbbbbbbb-0000-4000-8000-000000000003',name:'Private Name'}],
  queue:{held:0,waiting:0,mine:null},
}

describe('confirmed hitting plan copies',()=>{
  const hit={room,id:practice.id,proposedBy:'private-player',clubId:'vetta-west',date:'2027-03-14',
    time:'01:30',startsAt:practice.startsAt,status:'accepted'} as const

  it('only exports a confirmed future time at a listed club',()=>{
    for(const status of ['proposed','cancelled','declined'] as const)expect(chatHitEvent({...hit,status},0)).toBeNull()
    expect(chatHitEvent({...hit,clubId:'unknown'},0)).toBeNull()
    expect(chatHitEvent({...hit,startsAt:'bad'},0)).toBeNull()
    expect(chatHitEvent(hit,Date.parse(hit.startsAt))).toBeNull()
  })

  it('keeps the event identity and 90 minute estimate without sharing a chat or player',()=>{
    const event=chatHitEvent(hit,0)!
    const numbered=chatHitEvent({...hit,courtNumber:6},0)!
    expect(numbered.title).toBe('Tennis hit · Court 6')
    expect(numbered.location).toBe(event.location)
    expect(new URL(practiceGoogleUrl(numbered)).searchParams.get('text')).toBe(numbered.title)
    expect(practiceIcs(hit.id,numbered,'hit')).toContain('SUMMARY:Tennis hit · Court 6')
    expect(event).toMatchObject({title:'Tennis hit',start:'2027-03-14T07:30:00.000Z',end:'2027-03-14T09:00:00.000Z'})
    expect(event.location).toContain('1330 Harvestowne Industrial Dr')
    const file=practiceIcs(hit.id,event,'hit').replace(/\r\n /g,'')
    expect(file).toContain('UID:chat-hit:'+hit.id+'@tenaceiq.com')
    expect(file).toContain('SUMMARY:Tennis hit')
    expect(file).toContain('DTSTART:20270314T073000Z\r\nDTEND:20270314T090000Z')
    const url=new URL(practiceGoogleUrl(event))
    expect(url.searchParams.get('dates')).toBe('20270314T073000Z/20270314T090000Z')
    expect(url.searchParams.get('location')).toBe(event.location)
    for(const text of [file,decodeURIComponent(url.href),JSON.stringify(event)]){
      expect(text).not.toMatch(/ATTENDEE|ORGANIZER|URL:|private-player|bbbbbbbb|Group tennis practice/)
    }
  })
})

describe('group practice calendar',()=>{
  it('keeps the local day, searchable details and exact start without leaking the adjacent UTC day',()=>{
    const day='2027-03-14'
    const startsAt=new Date(2027,2,14,0,30).toISOString()
    const entry={id:practice.id,room,title:'West doubles crew',court:practice.court,startsAt}
    const calendar={owner:'owner',range:{from:day,to:day},personal:[],competitions:[],coach:[],warnings:[],groupPractices:[
      {...entry,id:'before',startsAt:new Date(2027,2,13,23,45).toISOString()},
      entry,
      {...entry,id:'after',startsAt:new Date(2027,2,15,0,15).toISOString()},
    ]}
    const events=calendarOccurrences(calendar)
    expect(events).toMatchObject([{date:day,time:'00:30',key:'group-practice-'+entry.id,readiness:'Confirmed'}])
    const finder=createCalendarFinder(calendar)
    for(const query of ['group practice','Doubles','Vetta West','confirmed'])expect(finder.find(query)).toEqual(events)
    expect(scheduleType(events[0])).toBe('group')
    expect(scheduleSlots(events)[0].start).toBe(Date.parse(startsAt))
    expect(isCurrentCalendarOccurrence(events[0],calendar,new Date(Date.parse(startsAt)-1))).toBe(true)
    expect(isCurrentCalendarOccurrence(events[0],calendar,new Date(Date.parse(startsAt)+1))).toBe(false)
  })

  it('uses the chat calendar ID and venue in a calendar export regardless of the zone selected for other events',()=>{
    const entry={id:practice.id,room,title:'Private Friday group',court:practice.court,startsAt:practice.startsAt}
    const calendar={owner:'owner',range:{from:'2027-03-12',to:'2027-03-16'},personal:[],competitions:[],coach:[],warnings:[],groupPractices:[entry]}
    const file=calendarExport(calendarOccurrences(calendar),'Pacific/Honolulu').replace(/\r\n /g,'')
    const copy=practiceIcs(practice.id,practiceEvent(practice,0)!).replace(/\r\n /g,'')
    for(const field of ['UID','LOCATION','DTSTART','DTEND','SUMMARY','DESCRIPTION']){
      const line=copy.split('\r\n').find(text=>text.startsWith(field+':'))
      expect(line).toBeTruthy()
      expect(file.split('\r\n')).toContain(line)
    }
    expect(file).not.toContain(entry.title)
    expect(file).not.toContain(entry.room)
  })

  it('only prepares an upcoming practice for a confirmed player',()=>{
    for(const mine of [null,'out'] as const)expect(practiceEvent({...practice,mine},0)).toBeNull()
    expect(practiceEvent(practice,Date.parse(practice.startsAt))).toBeNull()
    expect(practiceEvent({...practice,startsAt:'invalid'},0)).toBeNull()
  })

  it('uses the same 90 elapsed minutes through a DST change across all providers',()=>{
    const plan=practiceEvent(practice,0)!
    expect(plan.start).toBe('2027-03-14T07:30:00.000Z')
    expect(plan.end).toBe('2027-03-14T09:00:00.000Z')
    const google=new URL(practiceGoogleUrl(plan))
    expect(google.origin).toBe('https://calendar.google.com')
    expect(google.searchParams.get('dates')).toBe('20270314T073000Z/20270314T090000Z')
    expect(google.searchParams.get('location')).toContain('1330 Harvestowne Industrial Dr')
    const file=practiceIcs(practice.id,plan).replace(/\r\n /g,'')
    expect(file).toContain('DTSTART:20270314T073000Z\r\nDTEND:20270314T090000Z')
    expect(file).toContain('LOCATION:'+plan.location.replaceAll(',', '\\,'))
    expect(file).not.toMatch(/ATTENDEE|ORGANIZER|URL:|Private Name|bbbbbbbb|000000000002/)
    expect(decodeURIComponent(google.href)).not.toMatch(/Private.Name|aaaaaaaa|bbbbbbbb/)
  })

  it('keeps manual court text in a single field and a stable file ID across edits',()=>{
    const moved={...practice,court:'Court 4; east, A & B?add=1',startsAt:'2027-05-02T00:00:00Z'}
    const plan=practiceEvent(moved,0)!
    const params=new URL(practiceGoogleUrl(plan)).searchParams
    expect(params.get('location')).toBe(moved.court)
    expect(params.has('add')).toBe(false)
    const before=practiceIcs(practice.id,practiceEvent(practice,0)!)
    const after=practiceIcs(moved.id,plan)
    expect(after).toContain('LOCATION:Court 4\\; east\\, A & B?add=1')
    for(const file of [before,after])expect(file).toContain('UID:group-practice-'+practice.id+'@tenaceiq.com')
    expect(samePracticeSlot(practice,{...practice,startsAt:'2027-03-14T07:30:00Z'})).toBe(true)
    expect(samePracticeSlot(practice,{...practice,court:moved.court})).toBe(false)
    expect(samePracticeSlot(practice,{...practice,id:'different'})).toBe(false)
    expect(samePracticeSlot(practice,{...practice,startsAt:moved.startsAt})).toBe(false)
  })

  it('registers the iOS editor only on supported devices without requesting calendar permissions',()=>{
    const native=readFileSync('mobile/native/TenAceIQPurchases.swift','utf8')
    expect(native).toMatch(/if #available\(iOS 17\.0, \*\) \{\s*bridge\?\.registerPluginInstance\(TenAceIQPracticeCalendar\(\)\)/)
    expect(native).toContain('let editor = EKEventEditViewController()')
    expect(native).toContain('"saved": action == .saved')
    expect(native).not.toMatch(/requestFullAccessToEvents|requestWriteOnlyAccessToEvents|requestAccess\(to: \.event/)
  })
})
