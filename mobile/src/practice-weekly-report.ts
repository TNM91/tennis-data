import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerPractice} from '../../lib/native-player-practice-contract'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import {loadTrainingHistory,type TrainingSession} from './level-up-data'
import {practiceRecord,scoredRounds,suggestedDrill,type RecapLaunch} from './practice-insights'

type Session=Pick<TrainingSession,'completedAt'|'drillTitle'|'elapsedSeconds'>
export function weeklyProgress(items:PlayerPractice[],sessions:Session[]|null,now:Date,previous:boolean){
 const today=localCalendarDate(now)
 const monday=shiftCalendarDay(today,-((now.getDay()+6)%7)-(previous?7:0))
 const end=previous?shiftCalendarDay(monday,6):today
 const between=(day:string)=>day>=monday&&day<=end
 const team=items.filter(p=>p.status!=='cancelled')
 const week=team.filter(p=>between(p.date))
 const marked=week.filter(p=>typeof p.mine.attended==='boolean')
 const rounds=week.flatMap(scoredRounds)
 const record=practiceRecord(rounds)
 const priorStart=shiftCalendarDay(monday,-7),priorEnd=shiftCalendarDay(end,-7)
 const last=practiceRecord(team.filter(p=>p.date>=priorStart&&p.date<=priorEnd).flatMap(scoredRounds))
 const drills=sessions?.filter(s=>new Date(s.completedAt)<=now&&between(localCalendarDate(new Date(s.completedAt))))??null
 const seconds=drills?.reduce((sum,row)=>sum+row.elapsedSeconds,0)??0
 return {monday,end,marked:marked.length,attended:marked.filter(p=>p.mine.attended).length,
  record,prior:last.total?last.share:null,drills,minutes:Math.round(seconds/60),
  goal:rounds.length?suggestedDrill(rounds):null}
}

export const weeklyReportShell=`<details class="tiq-week-report">
 <summary>My weekly progress</summary>
 <div class="match-filters" role="group" aria-label="Progress week">
  <button type="button" class="secondary" aria-pressed="true">This week</button>
  <button type="button" class="secondary" aria-pressed="false">Last week</button>
 </div>
 <div class="tiq-score-coverage" data-week-body aria-live="polite"></div>
</details>`

const label=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
export function bindWeeklyReport(root:HTMLElement,items:PlayerPractice[],more:boolean,client:SupabaseClient,owner:string,current:()=>boolean,launch:RecapLaunch){
 const panel=root.querySelector<HTMLDetailsElement>('.tiq-week-report')
 if(!panel)return
 const body=panel.querySelector<HTMLElement>('[data-week-body]')!
 const tabs=panel.querySelectorAll<HTMLButtonElement>('.match-filters button')
 const active=()=>current()&&panel.isConnected
 let previous=false,loading=false,sessions:Session[]|null=null
 function paint(){
  if(!active())return
  const r=weeklyProgress(items,sessions,new Date(),previous)
  const {record,goal,drills}=r
  tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(previous===(i===1))))
  const restoreGoal=document.activeElement?.matches('[data-goal]')&&body.contains(document.activeElement)
  body.innerHTML=`<div class="tiq-form-label">${label(r.monday)} – ${label(r.end)} · This team</div>
   <div class="tiq-games"><b>Attended</b><span>${r.marked?r.attended+' of '+r.marked+' marked':'No attendance marked'}</span></div>
   ${record.total?`<div class="tiq-games"><b>${record.won} of ${record.total} games won</b><strong>${record.share}%</strong></div>
    <progress aria-label="Weekly games won" value="${record.won}" max="${record.total}"></progress>
    <small>${record.record}${r.prior!==null&&!more?' · '+(previous?'Week before':'Last week to date')+': '+r.prior+'%':''}</small>`:'<small>No finished rounds with scores.</small>'}
   ${more?'<small>Based on the latest 40 team practices.</small>':''}
   <div class="tiq-form-label">My drills · All training</div>
   ${loading?'<span role="status">Checking saved drills…</span>':!drills?`<button type="button" class="secondary" data-retry-drills>Retry loading drills</button>`:
    drills.length?`<div class="tiq-games"><b>${drills.length} saved session${drills.length===1?'':'s'}</b><span>${r.minutes?r.minutes+' min':''}</span></div>
    <small>Latest · ${html(drills[0].drillTitle)}</small>`:'<small>No drills saved this week.</small>'}
   ${sessions?.length===80?'<small>Based on the latest 80 saved sessions.</small>':''}
   <div class="tiq-form-label">${previous?'This week’s':'Next week’s'} goal</div>
   ${goal?`<b>${html(goal.title)}</b><span>${html(goal.task)}</span><button type="button" data-goal>Open drill</button>`:
    drills?.length?'Repeat your latest drill and compare your results.':'Save one drill in My Lab or play a scored practice round.'}`
  body.querySelector('[data-retry-drills]')?.addEventListener('click',load)
  const open=body.querySelector<HTMLButtonElement>('[data-goal]')
  if(restoreGoal)open?.focus({preventScroll:true})
  if(open&&goal)open.onclick=()=>{
   if(!active())return
   open.focus({preventScroll:true})
   launch(goal.id,()=>{
    if(!active())return
    body.querySelector<HTMLButtonElement>('[data-goal]')?.focus({preventScroll:true})
    void load()
   })
  }
 }
 async function load(){
  if(loading||!active())return
  loading=true
  paint()
  try{sessions=(await loadTrainingHistory(client,owner,active)).map(({completedAt,drillTitle,elapsedSeconds})=>({completedAt,drillTitle,elapsedSeconds}))}
  catch{sessions=null}
  finally{loading=false;paint()}
 }
 tabs.forEach((tab,i)=>tab.onclick=()=>{previous=i===1;paint()})
 panel.ontoggle=()=>{if(panel.open){if(!sessions)void load();else paint()}}
}
