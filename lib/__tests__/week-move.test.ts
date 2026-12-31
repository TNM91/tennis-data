import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {calendarOccurrences,calendarRequest} from '../../mobile/src/calendar-data'
import {loadCalendarSources} from '../../mobile/src/calendar-practices-data'
import {loadTrainingCoachWork,type TrainingCoachWork} from '../../mobile/src/training-inbox-data'
import {practiceMoves,moveWindow,movePractice,type MoveContext} from '../../mobile/src/week-move'
import {menu,quickTarget} from '../level-up/weekly-drill-options'
import type {PlayerCalendarItem} from '../player-calendar-items'

vi.mock('../../mobile/src/calendar-data',async original=>({
 ...await original<typeof import('../../mobile/src/calendar-data')>(),calendarRequest:vi.fn()
}))
vi.mock('../../mobile/src/calendar-practices-data',()=>({loadCalendarSources:vi.fn()}))
vi.mock('../../mobile/src/training-inbox-data',async original=>({
 ...await original<typeof import('../../mobile/src/training-inbox-data')>(),loadTrainingCoachWork:vi.fn()
}))

const owner='player',today='2026-11-04',start='2026-11-02',date='2026-11-05'
const now=new Date(2026,10,4,12),updatedAt=now.toISOString()
const context:MoveContext={owner,today,start,goal:3,times:{[today]:'rest'},matchDays:[],history:[]}
const focus={cardId:'serve-target-call' as const,target:'Call wide'}
const id=()=>'player-calendar-'+crypto.randomUUID()
const practice:PlayerCalendarItem={id:id(),title:'Serve',kind:'practice',location:'Park · Court 4',
 date:'2026-11-07',time:'10:00',practiceFocus:focus,updatedAt,createdAt:updatedAt,recurrenceRule:'',availabilityStatus:''}
const match:PlayerCalendarItem={...practice,id:id(),kind:'match',title:'Match',time:'14:00',practiceFocus:undefined}
const past={...practice,id:id(),date:start}
const work:TrainingCoachWork={links:[],assignments:[]}
const coached:TrainingCoachWork={links:[{id:'coach',identitySlug:'player',status:'active'}],
 assignments:[{id:'a',title:'Serve',studentLinkId:'coach',focus:'Placement',dueDate:date,status:'assigned',
 assignment:{cardId:focus.cardId,expectedEvidence:focus.target},updatedAt}]}
const week={owner,range:moveWindow(today),personal:[practice,match],competitions:[],coach:[],practices:[],warnings:[]}
const request=vi.mocked(calendarRequest),dates=vi.mocked(loadCalendarSources),coach=vi.mocked(loadTrainingCoachWork)
const moves=(personal=week.personal,changes:Partial<MoveContext>={},tasks=work)=>
 practiceMoves({...context,...changes},tasks,personal,calendarOccurrences({...week,personal}),now)
const change=()=>({client:{} as SupabaseClient,current:()=>true,context,move:moves()[0],date,time:'16:00'})
const writes=()=>request.mock.calls.flatMap(c=>c[4]?[c[4]]:[])
beforeEach(()=>{
 vi.useFakeTimers()
 vi.setSystemTime(now)
 vi.resetAllMocks()
 request.mockResolvedValue({practiceFocusVersion:2})
 dates.mockResolvedValue(week)
 coach.mockResolvedValue(work)
})
afterEach(()=>vi.useRealTimers())

it('prioritizes explicit openings, protects rest, full days and pre-match warmups, and looks seven days ahead',()=>{
 const available:PlayerCalendarItem={...match,id:id(),kind:'availability',date:'2026-11-08',time:'19:00',availabilityStatus:'available'}
 const blocked:PlayerCalendarItem={...available,id:id(),date:'2026-11-09',availabilityStatus:'unavailable'}
 const [move]=moves([practice,match,available,blocked],{matchDays:['2026-11-10']})
 expect(move.options.map(s=>s.date)).toEqual(['2026-11-08',date,'2026-11-11'])
 expect(move.options[0]).toMatchObject({reason:'Your availability',time:'19:00'})
 const quick={...practice,practiceFocus:{...focus,target:quickTarget(menu[focus.cardId])}}
 expect(moves([quick,match])[0].options.some(s=>s.date==='2026-11-06')).toBe(true)
})
it('distinguishes pending and declined matches without leaking opponent names',()=>{
 const events=calendarOccurrences(week)
 const forStatus=(readiness:string)=>practiceMoves(context,work,week.personal,events.map(e=>e.kind==='match'?{...e,readiness}:e),now)
 expect(forStatus('Maybe')[0].reason).toBe('Possible match')
 expect(forStatus('Can’t play')).toEqual([])
 expect(forStatus('Cancelled')).toEqual([])
 expect(moves([practice])).toEqual([])
 expect(moves([practice],{matchDays:[practice.date]})[0].reason).toBe('Match day')
})
it('keeps repeat, imported, shared, unresolved and completed practices out of the flow',()=>{
 const other:PlayerCalendarItem[]=[{...past,id:'team-calendar-1'},{...past,recurrenceRule:'FREQ=WEEKLY'},
  {...past,practiceFocus:undefined},{...past,hittingPlan:{} as NonNullable<PlayerCalendarItem['hittingPlan']>},
  {...past,practiceCompletion:{state:'unavailable'}},
  {...past,practiceCompletion:{state:'changed',sessionId:'abc',completedAt:updatedAt}},
  {...past,practiceCompletion:{state:'completed',sessionId:'abc',completedAt:updatedAt}}]
 for(const item of other)expect(practiceMoves(context,work,[item],[],now)).toEqual([])
})
it('waits for the session to end and suppresses repeats, old drills and already met goals',()=>{
 expect(moves([{...past,date:today,time:'11:30'}])).toEqual([])
 expect(moves([{...past,date:today,time:'10:30'}])[0].reason).toBe('No session logged')
 expect(moves([{...past,date:'2026-10-27'}])).toEqual([])
 expect(moves([past,practice])).toEqual([])
 expect(moves([past],{goal:0})).toEqual([])
 const session={id:'session',playerUserId:owner,cardId:focus.cardId,completedAt:updatedAt,
  focusId:'serve',focusTitle:'Serve',drillTitle:'Serve',rating:4,note:'',elapsedSeconds:500,
  context:'',feeling:'',accessMode:'',sharedWithCoach:false,workType:''}
 expect(moves([past],{history:[session]})).toEqual([])
 expect(moves([past],{history:[{...session,playerUserId:'other'}]})).toHaveLength(1)
})
it('keeps the exact coach target inside its deadline and never stretches a closed window',()=>{
 const [move]=moves(week.personal,{},coached)
 expect(move.coach?.id).toBe('a')
 expect(move.options.map(s=>s.date)).toEqual([date])
 expect(moves(week.personal,{times:{[today]:'rest',[date]:'quick'}},coached)[0].options).toEqual([])
})
it('keeps the first actionable review tied to its own practice when a coach deadline leaves no time',()=>{
 const wall:PlayerCalendarItem={...past,title:'Wall Rally',practiceFocus:{cardId:'wall-rally-rhythm',target:'Ten in a row'}}
 const [open,closed]=moves([practice,match,wall],{times:{[today]:'rest',[date]:'quick'}},coached)
 expect(open.item.id).toBe(wall.id)
 expect(open.options.length).toBeGreaterThan(0)
 expect(closed.item.id).toBe(practice.id)
 expect(closed.options).toEqual([])
})
it('rejects stale practice revisions, vanished conflicts and changed coach work without saving',async()=>{
 for(const personal of [[practice],[match],[{...practice,updatedAt:'2026-11-04T15:12:04Z'},match]]){
  dates.mockResolvedValueOnce({...week,personal})
  expect(await movePractice(change())).toBe('changed')
 }
 coach.mockResolvedValueOnce(coached)
 expect(await movePractice(change())).toBe('changed')
 expect(writes()).toEqual([])
})
it('checks account, capability, incomplete calendars, invalid times and newly busy days before updating',async()=>{
 expect(await movePractice({...change(),current:()=>false})).toBe('invalid')
 expect(await movePractice({...change(),time:'28:00'})).toBe('invalid')
 expect(await movePractice({...change(),date:today})).toBe('invalid')
 expect(request).not.toHaveBeenCalled()
 request.mockResolvedValueOnce({})
 expect(await movePractice(change())).toBe('unavailable')
 dates.mockResolvedValueOnce({...week,warnings:['Offline']})
 expect(await movePractice(change())).toBe('unavailable')
 dates.mockResolvedValueOnce({...week,personal:[practice,match,{...match,date,id:id(),kind:'lesson'}]})
 expect(await movePractice(change())).toBe('blocked')
 expect(writes()).toEqual([])
})
it('reconciles a lost response on the original ID and treats an already-applied move as saved',async()=>{
 const updated={...practice,date,time:'16:00',updatedAt:'2026-11-04T15:12:04Z'}
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockRejectedValueOnce(Error('timeout')).mockResolvedValueOnce({item:updated})
 expect(await movePractice(change())).toBe('saved')
 expect(request.mock.calls[2][3]).toEqual({item:practice.id})
 dates.mockResolvedValueOnce({...week,personal:[updated,match]})
 expect(await movePractice(change())).toBe('saved')
 expect(writes()).toMatchObject([{action:'update',expectedUpdatedAt:updatedAt,item:{id:practice.id,date,time:'16:00',location:practice.location,practiceFocus:focus}}])
})
it('distinguishes an unchanged practice from an unknown outcome without retrying the write',async()=>{
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockRejectedValueOnce(Error('timeout')).mockResolvedValueOnce({item:practice})
 expect(await movePractice(change())).toBe('retry')
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockRejectedValueOnce(Error('timeout')).mockRejectedValueOnce(Error('offline'))
 expect(await movePractice(change())).toBe('unknown')
 expect(writes()).toHaveLength(2)
})
