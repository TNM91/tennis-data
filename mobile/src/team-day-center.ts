import {dayAction,dayTotals,disruptions,isScoreCorrection,scoreCorrections,type DayAction,type DayBoard,type MatchDay} from '../../lib/team-match-day'
import type {CourtCheckInSnapshot} from '../../lib/native-team-court-check-in'
import {html} from './html'
import {nextMatchTime} from './team-match-time'
import {eventCalendarStart} from '../../lib/calendar-date'

export function dayReceipt(kind:DayAction['kind']){
 const labels:Partial<Record<DayAction['kind'],string>>={
  report:'Score sent to your captain for review.',approve:'Court approved · Team score updated.',
  returnScore:'Score returned to the player for correction.',games:'Live score updated.',
  ack:'Your captain has your acknowledgment.',assign:'Court assignment saved.',announce:'Update posted to Match Day.'
 }
 return labels[kind]
}

export function effectiveFixture(match:CourtCheckInSnapshot['match'],board?:DayBoard){
 const n=board?.notice
 return {...match,facility:n?.venue??match.facility,time:n?.time??match.time}
}

export function boardUpdate(day:MatchDay,snap:CourtCheckInSnapshot,owner:string,compact=false){
 const note=day.board?.notice
 if(!note)return ''
 const match=effectiveFixture(snap.match,day.board)
 const assigned=snap.lineup.courts.flatMap(c=>c.players)
 const outstanding=assigned.filter(id=>!note.seen?.includes(id))
 const summary=compact&&note.mine?'':[note.venue,note.time&&nextMatchTime(match)].filter(Boolean).join(' · ')
 return `<div class="day-notice" data-paused="${!!note.paused}">
  <strong>${disruptions[note.reason]}</strong>
  ${note.paused&&note.paused!==note.reason?'<span>'+disruptions[note.paused]+'</span>':''}
  ${summary?'<span>'+html(summary)+'</span>':''}
  ${assigned.includes(owner)?note.mine?'<small>Update acknowledged</small>':'<button type="button" data-day="ack">Got it</button>':''}
  ${day.captain&&note.seen?outstanding.length?`<details><summary>${assigned.length-outstanding.length} of ${assigned.length} acknowledged</summary><p>Waiting for ${outstanding.map(id=>html(snap.lineup.names[id])).join(', ')}</p></details>`:'<small>Everyone acknowledged</small>':''}
 </div>`
}

export function boardControls(board:DayBoard){
 return `<details class="day-controls"><summary>Send match update</summary>
  <p>Alert the published lineup and see who responds. Updates apply to Match Day only. Edit the team schedule separately for a new date.</p>
  <div class="md-actions">
  ${board.notice?.paused!=='weather'?'<button class="secondary" data-day="weather">Weather delay</button>':''}
  ${board.notice?.paused!=='postponed'?'<button class="secondary" data-day="postponed">Postpone</button>':''}
  ${board.notice?.paused?'<button class="secondary" data-day="resume">Resume play</button>':''}
  </div>
  <form data-board="time"><label>New start time · venue time<input type="time" required></label><button class="secondary">Review time</button></form>
  <form data-board="venue"><label>New venue or address<input maxlength="120" minlength="2" required></label><button class="secondary">Review venue</button></form>
 </details>`
}

export function boardOverview(day:MatchDay,snap:CourtCheckInSnapshot,owner:string,labels:string[]){
 if(!day.board)return ''
 const board=day.board
 const mine=snap.lineup.courts.findIndex(c=>c.players.includes(owner))+1
 const reports=board.reports.filter(r=>!r.returned)
 const warming=day.progress.filter(p=>p.phase==='warming').length
 const finished=day.progress.filter(p=>p.phase==='finished').length
 const help=day.requests.length
 const late=day.captain?board.late?.filter(id=>snap.lineup.courts.some((c,i)=>c.players.includes(id)&&!day.progress.some(p=>p.court===i+1&&(p.phase==='playing'||p.phase==='finished')))).length??0:0
 const review=day.captain&&reports.length?`<button type="button" data-day="jump/${reports[0].court}">Review ${reports.length} ${reports.length===1?'score':'scores'}</button>`:''
 return `<div class="day-strip">
  ${warming?`<span>${warming} warming up</span>`:''}${finished?`<span>${finished} finished</span>`:''}${late?`<span class="day-warning">${late} running late</span>`:''}${help?`<span>${help} out</span>`:''}
 </div>${review}${mine?`<button type="button" class="secondary" data-day="jump/${mine}">Your court · ${labels[mine-1]} ›</button>`:''}`
}

export function courtTools(day:MatchDay,n:number,owner:string,names:Record<string,string>,assigned:boolean,problem:boolean){
 const board=day.board!
 const report=board.reports.find(r=>r.court===n)
 const reason=report?.returned&&isScoreCorrection(report.reason)?scoreCorrections[report.reason]:undefined
 const progress=day.progress.find(p=>p.court===n)
 const location=board.locations.find(p=>p.court===n)?.number
 const score=board.games.find(p=>p.court===n)?.score
 if(progress?.phase==='finished')return ''
 const form=(kind:string,title:string,label:string,value:string,button:string)=>`<details class="day-form"><summary>${title}</summary>
  <form data-board="${kind}" data-line="${n}"><label>${label}<input required maxlength="64" placeholder="${kind==='report'?'6-4, 7-5':'6-4, 3-2'}" value="${html(value)}"></label>
  <button type="submit">${button}</button></form></details>`
 return `${score?`<b class="day-games" data-running-score="${html(score)}">Live · ${html(score)}</b>`:''}
  ${report?`<div class="day-report">
    <small>${day.captain?'Reported score':report.returned?'Your score':'Awaiting captain approval'}</small>
    <strong>${report.won?'Won':'Lost'} · ${html(report.score)}</strong>
    ${day.captain?'<span>Reported by '+html(names[report.player]||'Teammate')+'</span>':''}
    ${reason?`<span class="day-correction"><b>${reason.label}</b>${report.player===owner?reason.tip:'Waiting for a new score.'}</span>`:''}
    ${day.captain&&!report.returned?`<button type="button" data-day="approve/${n}">Approve score</button>
     <details class="day-return"><summary>Send back for correction</summary>
      <p>Tap a reason to ask ${html(names[report.player]||'the player')} to check this score.</p>
      <div role="group" aria-label="Send correction request">${Object.entries(scoreCorrections).map(([key,choice])=>
       `<button type="button" class="secondary" data-day="returnScore/${n}" data-reason="${key}">${choice.label}</button>`).join('')}</div>
     </details>`:''}
   </div>`:''}
  ${assigned&&!problem&&!day.captain&&(!report||report.returned&&report.player===owner)?
    form('report',report?'Correct score':'Report score','Final score · our team first',report?.score??'','Review score'):''}
  ${day.captain&&!problem&&progress?.phase==='playing'&&!report?form('games','Update live games','Games by set · our team first',score??'','Review live score'):''}
  ${day.captain?`<details class="day-form"><summary>${location?'Change court number':'Assign court number'}</summary>
    <form data-board="assign" data-line="${n}"><label>Court at venue<input inputmode="numeric" pattern="[0-9]{1,3}" maxlength="3" value="${location??''}" ${location?'':'required'}></label>
    ${location?'<small>Clear the number to unassign.</small>':''}<button class="secondary">Review assignment</button></form></details>`:''}`
}

export function scoreEntry(form:HTMLFormElement,day:MatchDay,labels:string[]){
 const board=day.board
 if(!board)return
 const kind=form.dataset.board,court=Number(form.dataset.line??0)
 const input=form.querySelector('input')!,value=input.value.trim()
 const warn=(message:string)=>{input.setCustomValidity(message);input.oninput=()=>input.setCustomValidity('');input.reportValidity()}
 const prior=day.progress.find(p=>p.court===court)?.stamp??null
 const name=labels[court-1]
 if(kind==='assign'){
  const number=value?Number(value):null
  const current=board.locations.find(item=>item.court===court)
  if((current?.number??null)===number){warn('Choose a different court.');return}
  const other=board.locations.find(item=>number&&item.number===number&&item.court!==court&&!day.progress.some(p=>p.court===item.court&&p.phase==='finished'))
  if(other){warn('Court '+number+' is in use by '+labels[other.court-1]+'.');return}
  const change=dayAction({kind,court,number,expected:current?.stamp??null})
  if(!change){warn('Enter a court number from 1 to 999.');return}
  return {change,label:'Save & notify players',detail:name+' · '+(number?'Court '+number:'Remove court number')}
 }
 if(kind==='time'||kind==='venue'){
  const change=dayAction({kind:'announce',court:0,expected:board.notice?.stamp??null,update:{reason:kind,[kind]:value}})
  if(!change){warn('Check the new '+kind+'.');return}
  if(board.notice?.[kind]===value){warn('That '+kind+' is already posted.');return}
  return {change,label:'Send update',detail:disruptions[kind]+' · '+value+(kind==='time'?' local time':' · Clears the previous court numbers')+' · Notify your lineup.'}
 }
 if(kind==='report'||kind==='games'){
  const expected=(kind==='report'?board.reports:board.games).find(r=>r.court===court)?.stamp??null
  const change=dayAction({kind,court,expected,prior,score:value})
  if(!change||change.kind!=='report'&&change.kind!=='games'){
   warn(kind==='report'?'Enter a complete match score, like 6-4, 7-5.':'Enter games by set, like 6-4, 3-2.');return
  }
  return {change,label:kind==='report'?'Send to captain':'Update live score',detail:name+' · '+(change.kind==='report'?change.won?'Won':'Lost':'In play')+' · '+change.score}
 }
}

export function scoreDayStarted(match:CourtCheckInSnapshot['match']){
 return (eventCalendarStart(match.date,'00:00',match.timeZone)?.getTime()??Infinity)<=Date.now()
}

// The ticket can point at a score, never approve or submit it. Re-evaluate
// this choice on the live board before expanding anyone's score form.
export function ticketScore(day:MatchDay|undefined,snap:CourtCheckInSnapshot,owner:string){
 const board=day?.board
 if(!day||!board||board.notice?.paused)return
 if(day.captain){
  const pending=board.reports.filter(r=>!r.returned)
  if(pending.length)return {court:pending[0].court,label:pending.length===1?'Review score':'Review '+pending.length+' scores',edit:false}
  return
 }
 const court=snap.lineup.courts.findIndex(c=>c.players.includes(owner))+1
 if(!court)return
 const phase=day.progress.find(p=>p.court===court)?.phase
 const report=board.reports.find(r=>r.court===court)
 if(phase==='finished')return {court,label:'Your result',edit:false}
 if(report&&!report.returned)return {court,label:'View score',edit:false}
 if(!scoreDayStarted(snap.match)||day.requests.some(r=>snap.lineup.courts[court-1].players.includes(r.player)))return
 if(report)return report.player===owner?{court,label:'Correct score',edit:true}:undefined
 if(phase==='playing')return {court,label:'Report score',edit:true}
}

export function passState(day:MatchDay|undefined,snap:CourtCheckInSnapshot,owner:string){
 if(!day?.board)return ''
 const {board}=day
 const court=snap.lineup.courts.findIndex(c=>c.players.includes(owner))+1
 const number=board.locations.find(p=>p.court===court)?.number
 const report=board.reports.find(p=>p.court===court)
 const score=day.progress.find(p=>p.court===court)
 const games=board.games.find(p=>p.court===court)
 const {won,lost}=dayTotals(day,snap.lineup.courts.length)
 const tag=score?.score?(score.won?'Won':'Lost')+' · '+score.score:report?.returned?'Correction requested':report?'Score under review':games?'Live · '+games.score:''
 return `${boardUpdate(day,snap,owner,true)}<div class="day-pass-state">
   <span>Team · ${won}–${lost}</span>${number?'<strong>Court '+number+'</strong>':''}
   ${tag?'<b>'+html(tag)+'</b>':''}
  </div>${court&&(!score||score.phase==='ready'||score.phase==='warming')&&!report?'<button class="secondary" data-pass-assignment>Review assignment</button>':''}`
}
