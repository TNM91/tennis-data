import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {combinedRoster} from './schools/school-roster.mjs'
import {changeGoal,goalFor} from './schools/player-insights.mjs'
import {checkIns,conferenceFor,updateConference} from './schools/player-conference.mjs'
import {checkOff,filterFollowUps,followUps,reminderFor,scheduleReminder,seedCoachCalendar} from './schools/coach-follow-ups.mjs'

function demo(season){
 const {coach,athlete,guardian}=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 for(const user of [coach,athlete,guardian])user.season=season
 athlete.drills=coach.drills
 const id=athlete.me.id
 const player=coach.roster.find(m=>m.id===id)
 const squads=[coach.roster,combinedRoster(coach).slice(coach.roster.length),[]]
 const read=()=>conferenceFor(coach,id)
 const act=(user,action,skill='return-depth-lane',practice='season')=>updateConference(user,id,read(),action,skill,practice)
 const items=()=>followUps(coach,[[player]])[0]?.items??[]
 return {coach,athlete,guardian,id,player,squads,read,act,items}
}
const reason='Midseason conference'

test('School dates include today, sort oldest first and count each player once in the current squad',()=>{
 const {coach:d,squads}=demo('Dates')
 d.events=[]
 const [a,b,c]=d.roster
 seedCoachCalendar(d,[[a.id,'2027-04-15',reason],[b.id,'2027-04-14',reason],
  [c.id,'2027-04-07',reason],['jv4','2027-04-16',reason],['unknown','2027-04-12',reason]])
 squads[2].push(a,{id:'unknown'})
 const rows=followUps(d,squads)
 assert.deepEqual(rows.map(r=>[r.player.id,r.items[0].late]),[[c.id,8],[b.id,1],[a.id,0],['jv4',0]])
 assert.deepEqual(filterFollowUps(rows,'all','all').counts,{due:3,upcoming:1,support:0})
 assert.deepEqual(filterFollowUps(rows,'1','upcoming').visible.map(r=>r.player.id),['jv4'])
 assert.equal(filterFollowUps(rows,'2','all').visible.length,0)
 d.schoolDay='2027-04-16'
 assert.equal(followUps(d,squads).at(-1).items[0].bucket,'due')
})

test('Only this supervised coach can read, schedule or complete a private reminder',()=>{
 const {coach:d,athlete,guardian,id,squads}=demo('Private')
 const put=(user,who)=>scheduleReminder(user,who,undefined,d.schoolDay,reason)
 assert.ok(put(d,id))
 const current=reminderFor(d,id)
 for(const user of [athlete,guardian,{...d,supervised:false}]){
  assert.deepEqual(followUps(user,squads,()=>assert.fail('read private sessions')),[])
  assert.equal(put(user,id),false)
 }
 for(const user of [athlete,guardian,{...d,supervised:false},{...d,me:{...d.me,id:'other'}},
  {...d,school:'Another school'},{...d,season:'Next year'}]){
  assert.equal(reminderFor(user,id),undefined)
  assert.equal(checkOff(user,id,current),false)
 }
 assert.equal(put(d,'foreign'),false)
 assert.equal(reminderFor(d,id),current)
})

test('No past or malformed dates, overwriting new reminders or stale undo',()=>{
 const {coach:d,id,items}=demo('Undo')
 for(const date of ['2027-04-14','2027-04-31','2027-4-17','tomorrow','']){
  assert.equal(scheduleReminder(d,id,undefined,date,reason),false)
 }
 assert.equal(scheduleReminder(d,id,undefined,d.schoolDay,'Other'),false)
 assert.ok(scheduleReminder(d,id,undefined,d.schoolDay,'Practice check-in'))
 assert.equal(items()[0].view,'overview')
 const first=reminderFor(d,id)
 assert.ok(checkOff(d,id,first))
 assert.equal(checkOff(d,id,first),false)
 assert.equal(items().length,0)
 assert.ok(checkOff(d,id,first,true))
 assert.ok(scheduleReminder(d,id,first,'2027-04-16','Attendance check-in'))
 assert.equal(scheduleReminder(d,id,first,'2027-04-17',reason),false)
 assert.equal(checkOff(d,id,first),false)
 assert.equal(checkOff(d,id,first,true),false)
 assert.equal(items()[0].filter,'Attendance')
 assert.equal(items()[0].date,'2027-04-16')
})

test('Attendance uses seven school days, ignores cancelled, excused and unmarked sessions and keeps support after Done',()=>{
 const {coach:d,id,player}=demo('Attendance')
 const mark=(day,status)=>({kind:'Practice',started:true,starts:day+'T15:30',attendance:status?[{student:id,status}]:[]})
 d.events=[mark('2027-04-08','Absent'),mark('2027-04-09','Late'),mark('2027-04-10','Excused'),
  mark('2027-04-11'),{...mark('2027-04-12','Absent'),cancelled:true},mark('2027-04-16','Absent')]
 const rows=()=>followUps(d,[[player]])
 assert.equal(rows().length,0)
 d.events.push(mark('2027-04-15','Late'))
 assert.match(rows()[0].items[0].title,/2 late/)
 d.events.push(mark('2027-04-14','Absent'))
 assert.ok(scheduleReminder(d,id,undefined,d.schoolDay,reason))
 assert.equal(rows().length,1)
 assert.deepEqual(filterFollowUps(rows(),'all','all').counts,{due:1,upcoming:0,support:1})
 assert.ok(checkOff(d,id,reminderFor(d,id)))
 assert.match(rows()[0].items[0].title,/1 missed/)
 assert.equal(rows()[0].items[0].filter,'Attendance')
})

test('A drop in the same drill links to feedback and a recovery clears the flag',()=>{
 const {coach:d,player}=demo('Feedback')
 const entry=rating=>[{player,station:'return-depth-lane',rating}]
 const track=ratings=>followUps(d,[[player]],()=>ratings.map(entry))
 assert.equal(track([2,1])[0].items[0].filter,'Feedback')
 assert.equal(track([0])[0].items[0].bucket,'support')
 assert.deepEqual(track([2,1,2]),[])
})

test('Practice changes replace stale dates with a coach action, and season-end goals do not invent deadlines',()=>{
 const {coach:d,id,act,items,read}=demo('Cancelled')
 const event=checkIns(d)[0]
 assert.ok(act(d,'propose'))
 assert.equal(items().length,0)
 assert.equal(checkOff(d,id,read()),false)
 assert.ok(act(d,'propose',undefined,event.id))
 const old=read()
 assert.equal(items()[0].date,event.starts.slice(0,10))
 event.cancelled=true
 assert.match(items()[0].title,/Set a new date/)
 assert.equal(items()[0].date,undefined)
 assert.equal(checkOff(d,id,old),false)
 assert.ok(act(d,'withdraw'))
 assert.deepEqual(items(),[])
})

test('Finishing a conference reminder cannot sign off a drill or clear a coaching action',()=>{
 const {coach:d,athlete,id,act,items,read}=demo('Agreement')
 const date=checkIns(d)[0].id
 assert.ok(act(d,'propose',undefined,date))
 assert.ok(act(athlete,'request','serve-target-call'))
 assert.ok(items().some(i=>i.title.includes('suggested')))
 assert.ok(act(d,'propose','serve-target-call',date))
 assert.ok(act(athlete,'agree'))
 assert.ok(items().some(i=>i.title.includes('Review assignment')))
 assert.ok(act(d,'assign'))
 const current=read()
 assert.ok(checkOff(d,id,current))
 assert.equal(goalFor(d,id).stage,'assigned')
 assert.ok(changeGoal(athlete,id,'practice'))
 assert.match(items()[0].title,/Ready for review/)
 assert.ok(checkOff(d,id,current,true))
 assert.ok(items().some(i=>i.source===current))
 assert.ok(changeGoal(d,id,'review'))
 assert.deepEqual(items(),[])
 assert.equal(checkOff(d,id,current),false)
 assert.ok(changeGoal(d,id,'remove'))
})
