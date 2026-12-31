import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readCoachGrowthOverview, type CoachGrowthOverview,type PlayerPriority} from '../../lib/coach-growth-overview'
import {getCoachAssignmentReview,getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import type {NativeCoachSnapshot} from '../../lib/native-coach-contract'
import {formatCalendarDay} from '../../lib/calendar-date'
import {scenarioOwner} from './captain-scenarios-data'
import type {CoachSend} from './coach-workspace-data'
import {html} from './match-details'
export const growthDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
export async function loadCoachGrowthOverview(client: SupabaseClient, owner: string, current: () => boolean, send: CoachSend = (_, o) => CapacitorHttp.get(o)) {
  const session = await scenarioOwner(client, owner, current), day = growthDay()
  const response = await send('GET', {url: 'https://www.tenaceiq.com/api/mobile/coach/overview?day='+day,
    headers: {Authorization: 'Bearer '+session.access_token, 'Cache-Control': 'no-store'}, webFetchExtra: {cache:'no-store'}, disableRedirects:true, responseType:'json', connectTimeout:12000, readTimeout:20000})
  await scenarioOwner(client, owner, current)
  if (response.status !== 200) throw Error('Coach attention couldn’t load. Refresh to try again.')
  return readCoachGrowthOverview(response.data, owner, day)
}
const categories={feedback:'Feedback',overdue:'Overdue',recognition:'Recognize'}
export type PriorityFilter=keyof typeof categories
export function priorityDraft(row:PlayerPriority,detail:NativeCoachSnapshot['detail'],now=new Date()){
  const student=detail?.student
  if(!row.linked||!student?.linked||student.status==='paused'||student.id!==row.student)return ''
  const work=detail?.assignments.find(a=>a.id===row.assignment&&a.studentLinkId===row.student)
  if(!work||work.title!==row.title)return ''
  const greeting='Hi '+student.name.trim()+'!'
  if(row.kind==='overdue'&&work.status==='assigned'&&work.dueDate===row.day&&row.day<growthDay(now))
    return greeting+' How did “'+work.title+'” go? It was due '+formatCalendarDay(row.day,false)+'. Send me a quick check-in or let me know if you need more time.'
  if(row.kind!=='recognition'||work.status!=='completed')return ''
  const review=getCoachAssignmentReview(work.assignment)
  const at=Date.parse(getPlayerAssignmentCheckIn(work.assignment)?.completedAt??'')
  if(!review||review.medal||!Number.isFinite(at)||at>now.getTime()||new Date(at).toISOString().slice(0,10)!==row.day||
    Date.parse(growthDay(now))-Date.parse(row.day)>=14*86400000)return ''
  return greeting+' Nice work following through on “'+work.title+'”! What felt strongest on court?'
}
function playerActions(data:CoachGrowthOverview,filter?:PriorityFilter){
  if(!data.priorities)return ''
  const rows=data.priorities
  const visible=rows.filter(row=>row.kind===filter)
  const hint=filter==='recognition'?'Reviewed without a medal · Last 14 days':filter==='feedback'?'Oldest shared check-in per player.':'Earliest overdue assignment per player.'
  return `<div class="coach-priority-tabs" role="group" aria-label="Players by priority">${(Object.keys(categories) as PriorityFilter[]).map(key=>
    `<button type="button" class="secondary" data-priority-filter="${key}" aria-pressed="${filter===key}"><strong>${rows.find(r=>r.kind===key)?.players??0}</strong>${categories[key]}</button>`).join('')}</div>
    ${filter?`<p role="status">${visible.length?hint:'No players in this group.'} ${(visible[0]?.players??0)>25?'Showing the first 25 players.':''}</p>
    <div class="coach-record-list">${visible.map(row=>`<div class="priority-player"><button type="button" class="secondary coach-record" data-player-priority="${rows.indexOf(row)}">
      <span><strong>${html(row.name)}</strong><small>${html(row.title)}</small><small>${filter==='overdue'?'Due':'Checked in'} ${html(new Date(row.day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}))}${row.amount>1?' · +'+(row.amount-1)+' more':''}</small></span><span aria-hidden="true">›</span></button>
      ${row.linked&&filter!=='feedback'?`<button type="button" class="secondary" data-priority-draft="${rows.indexOf(row)}">${filter==='overdue'?'Draft reminder':'Draft encouragement'}<span class="sr-only"> for ${html(row.name)}</span></button><small role="status"></small>`:''}</div>`).join('')}</div>
    <button type="button" class="secondary" data-priority-clear>All coaching tasks</button>`:''}`
}
export function coachGrowthOverviewHtml(data: CoachGrowthOverview | null, error: string,filter?:PriorityFilter) {
  // A quiet day should leave the player search within reach. Never imply a partial roster was fully checked.
  if(data&&!filter&&!data.limited&&!data.more&&!data.rows.length&&
    !Object.values(data.counts).some(Boolean)&&data.priorities&&!data.priorities.some(row=>row.players)){
    return '<section class="tiq-growth-attention coach-clear" aria-label="Coaching attention"><h3>Up next for your players</h3><p>You’re caught up. No coaching tasks are due.</p></section>'
  }
  const labels = {feedback:'Review check-in', plan:'Plan practice', reassess:'Review progress'}
  return `<section class="tiq-growth-attention" aria-label="Coaching attention"><h3>Up next for your players</h3>${data ? `
    ${playerActions(data,filter)}
    <div ${filter&&data.priorities?'hidden':''}><p>${data.counts.feedback} awaiting feedback · ${data.counts.plan} need a plan · ${data.counts.reassess} progress reviews due</p>
    <div class="coach-record-list">${data.rows.map((row, i) => `<button type="button" class="secondary coach-record" data-growth-attention="${i}"><span><strong>${html(row.name)}</strong><small>${labels[row.kind]} · ${html(new Date(row.since).toLocaleDateString())}</small><small>${html(row.title)}</small></span><span aria-hidden="true">›</span></button>`).join('') || '<p>No outstanding coaching tasks in the records checked.</p>'}</div>
    ${data.more ? '<p>Showing the oldest 25 tasks. Open a player for their full history.</p>' : ''}</div>${data.limited ? '<p>Counts cover the latest 500 players and 2,000 assignments. Search your roster for older records.</p>' : ''}` : `<p role="status">${html(error || 'Loading coaching attention…')}</p>`}</section>`
}
