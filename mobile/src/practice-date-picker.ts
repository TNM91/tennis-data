import type {SupabaseClient} from '@supabase/supabase-js'
import {privateTeamRoomId} from '../../lib/private-team-contract'
import {pollId,type TeamPoll} from '../../lib/team-poll-contract'
import {firstPartyBuild} from './build-scope'
import {html} from './html'
import {teamNextMatchRequest,type TeamScope} from './team-room-data'
import {requestTeamPoll} from './team-polls-data'
import {openTeamPoll} from './team-polls-view'
import {practiceDateLabel,practiceQuestion,rankPracticeDates} from './practice-date-ranking'
import type {PracticeSnapshot} from './captain-practices-data'

export function practiceDatePicker(client:SupabaseClient,owner:string,scope:TeamScope,current:()=>boolean,history?:PracticeSnapshot|null){
 const room=privateTeamRoomId(scope.leagueName)
 if(!firstPartyBuild||!room||scope.chatRoomId||!history)return
 const key='tiq:practice-poll:'+owner+':'+room
 let pollIdHint='',sheet:ReturnType<typeof openTeamPoll>|undefined
 try{pollIdHint=localStorage.getItem(key)||''}catch{}
 const bind=(root:HTMLElement)=>{
  const panel=root.querySelector<HTMLDetailsElement>('[data-practice-dates]')
  const input=root.querySelector<HTMLInputElement>('input[name=date]')
  if(!panel||!input)return
  const area=panel.querySelector<HTMLElement>('section')!
  const valid=()=>current()&&panel.isConnected
  let loading=false,loaded=false,matchDay=''
  const warning=document.createElement('p')
  warning.className='practice-day-warning'
  warning.setAttribute('role','status')
  input.closest('label')?.after(warning)
  const warn=()=>{
   const taken=history.practices.some(p=>p.date===input.value&&p.status!=='cancelled')
   warning.textContent=input.value&&input.value===matchDay?'Your next team match is on this day. Check the start times before saving.':taken?'Another practice is on this day. Check the times before saving.':''
   warning.hidden=!warning.textContent
  }
  input.addEventListener('input',warn)
  warn()
  const load=async()=>{
   if(loading||!valid())return
   loading=true
   area.innerHTML='<p role="status">Checking your next match and practice dates…</p>'
   const [match,poll]=await Promise.allSettled([
    teamNextMatchRequest(client,owner,valid,{...scope,id:room,manualFixture:true,canScheduleMatch:false}),
    pollId(pollIdHint)?requestTeamPoll(client,owner,valid,scope,room,{action:'get',id:pollIdHint}):undefined
   ])
   loading=false
   if(!valid())return
   loaded=true
   const next=match.status==='fulfilled'?match.value.nextMatch:null
   matchDay=next?.date||''
   warn()
   const result=poll.status==='fulfilled'?poll.value:undefined
   const now=new Date()
   const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
   const dates=rankPracticeDates(today,history.practices,next?.date||'',result)
   const options=dates.slice(0,3)
   const pollDates=dates.filter(d=>d.votes!==undefined)
   const notice=match.status==='rejected'?'Next match unavailable. Check the team schedule before saving.':next?'Match · '+practiceDateLabel(next.date).replace(/, [0-9]{4}$/, '')+' skipped':'No next match listed.'
   area.innerHTML=`<p>${html(notice)} ${history.more?'Only the latest practices were checked.':''}</p>
    ${poll.status==='rejected'?'<p role="status">Poll unavailable. Showing schedule suggestions only.</p>':''}
    ${pollDates.length?`<p>${result?.closed?'Final':'Current'} votes · RSVP separately.</p>`:''}
    <div class="practice-date-picks">${dates.map((d,i)=>{
     const [weekday,month]=practiceDateLabel(d.date).split(', ')
     const signal=d.votes!==undefined?d.votes+' '+(d.votes===1?'vote':'votes'):d.sample?d.average.toFixed(1)+' In on average · '+d.sample+' past '+(d.sample===1?'practice':'practices'):'No practice listed'
     return `<button type="button" class="secondary" aria-label="${practiceDateLabel(d.date)} · ${signal}" data-pick-day="${d.date}" aria-pressed="${input.value===d.date}" ${i>=3&&d.votes===undefined?'hidden':''}><span class="practice-weekday">${weekday}</span><span><strong>${month}</strong><small>${signal}</small></span><span aria-hidden="true">›</span></button>`
    }).join('')}</div>
    ${!dates.length?'<p>No open dates in the next two weeks.</p>':dates.some((d,i)=>i>=3&&d.votes===undefined)?'<button type="button" class="secondary" data-more-days>More days</button>':''}
    ${options.length>=2?'<button type="button" data-ask-days>Review team poll</button>':''}
    <button type="button" class="secondary" data-recheck-days>Refresh match &amp; votes</button>
    <p>Next 14 days · Votes come first, then past sign-ups. Pick a day to include it in a new poll.</p>`
   area.querySelectorAll<HTMLButtonElement>('[data-pick-day]').forEach(b=>b.onclick=()=>{
    input.value=b.dataset.pickDay!
    input.dispatchEvent(new Event('input',{bubbles:true}))
    panel.open=false
    input.focus()
   })
   area.querySelector('[data-more-days]')?.addEventListener('click',e=>{
    area.querySelectorAll<HTMLButtonElement>('[data-pick-day]').forEach(b=>b.hidden=false)
    ;(e.currentTarget as HTMLElement).hidden=true
   })
   area.querySelector('[data-recheck-days]')?.addEventListener('click',()=>void load())
   area.querySelector('[data-ask-days]')?.addEventListener('click',()=>{
    if(!valid()||sheet?.isOpen())return
    const chosen=dates.find(d=>d.date===input.value)
    const choices=chosen?[chosen,...dates.filter(d=>d!==chosen)].slice(0,3):options
    sheet=openTeamPoll(client,owner,scope,room,valid,(_changed,saved?:TeamPoll)=>{
     if(!saved||saved.question!==practiceQuestion)return
     pollIdHint=saved.id
     try{localStorage.setItem(key,saved.id)}catch{}
     void load()
    },'','General','Back to practice',{question:practiceQuestion,options:choices.map(o=>practiceDateLabel(o.date))})
   })
  }
  panel.ontoggle=()=>{
   if(!panel.open)return
   if(!loaded)void load()
   else area.querySelectorAll<HTMLButtonElement>('[data-pick-day]').forEach(b=>b.setAttribute('aria-pressed',String(input.value===b.dataset.pickDay)))
  }
 }
 return {bind,back:()=>{if(!sheet?.isOpen())return false;sheet.back();return true},dispose:()=>sheet?.dispose()}
}
