import {isTeamCourtDefault,readTeamCourtScore,teamCourtDefaults,maxTeamResultCourts} from '../../lib/team-results-contract'
import type {CaptainRecap} from '../../lib/captain-score-check'
import type {CourtDraft} from './team-score-drafts'
import {html} from './html'
import {matchBreakdown,sharedHighlights} from './recap-highlights'

// The result selector is the only way to enter a default.
export function courtValue({outcome,score}:CourtDraft) {
 return outcome!=='played'?outcome:isTeamCourtDefault(score)?'':score
}

export function courtProgress(courts:CourtDraft[]) {
 let won=0,lost=0
 const labels=courts.map(court=>{
  const result=readTeamCourtScore(courtValue(court))
  if(!result)return court.score.trim()?'Finish':'Open'
  if(result.won)won++
  else lost++
  return result.won?'Won':'Lost'
 })
 return {labels,won,lost,remaining:courts.length-won-lost}
}

export function nextOpenCourt(labels:string[],from:number) {
 for(let offset=1;offset<=labels.length;offset++){
  const index=(from+offset)%labels.length
  if(labels[index]==='Open'||labels[index]==='Finish')return index
 }
 return -1
}

export function trackerHtml(courts:CourtDraft[]) {
 const {labels,won,lost,remaining}=courtProgress(courts)
 const progress=remaining?remaining+' to finish':'All scored'
 return `<div class="court-count"><strong>${won}–${lost}</strong><span>${progress}</span></div>
  <div class="court-links">${labels.map((label,i)=>`<button type="button" data-jump-score="${i}" data-state="${label}"
    aria-label="Court ${i+1} · ${label}"><b>${i+1}</b>${label}</button>`).join('')}</div>`
}

const resultHint='View the score in Team → Team results.'

// Keep the original one-line result usable in chat. A full recap adds only
// court scores, so the message remains readable even on previous builds.
export function teamRecapDraft(team:string,recap:CaptainRecap,full:boolean,updated=false){
 const lead=team+' '+(updated?'updated result: ':'')+recap.outcome.toLowerCase()+' '+recap.tally
 const summary=lead+' on courts vs '+recap.opponent+' on '+recap.date+'. '+resultHint
 return [summary,...(full?recap.courts.map(c=>c.label+' · '+c.score):[])].join('\n')
}

export function readTeamRecap(body:string,team:string){
 const prefix=team+' ',suffix='. '+resultHint
 if(!body.startsWith(prefix)||body.length>2400)return
 const [line,...scores]=body.split('\n')
 if(!line.endsWith(suffix)||scores.length>maxTeamResultCourts)return
 const match=/^(updated result: )?(won|lost|tied) (\d{1,2})–(\d{1,2}) on courts vs (.+)$/.exec(line.slice(prefix.length,-suffix.length))
 if(!match)return
 const [,update,outcome,wins,losses,matchLabel]=match
 const won=Number(wins),lost=Number(losses)
 if(!(won+lost)||outcome!==(won>lost?'won':won<lost?'lost':'tied'))return
 const courts:CaptainRecap['courts']=[]
 for(const [i,row] of scores.entries()){
  const label='Court '+(i+1),start=label+' · '
  if(!row.startsWith(start))return
  const score=row.slice(start.length)
  const parsed=readTeamCourtScore(score===teamCourtDefaults['W-DEFAULT']?'W-DEFAULT':score===teamCourtDefaults['L-DEFAULT']?'L-DEFAULT':score)
  if(!parsed||score!==(parsed.defaulted?teamCourtDefaults[parsed.score]:parsed.score))return
  courts.push({label,won:parsed.won,score})
 }
 if(courts.length&&(courts.length!==won+lost||courts.filter(c=>c.won).length!==won))return
 const split=matchLabel.lastIndexOf(' on ')
 const title=team+' vs '+(split>0?matchLabel.slice(0,split):matchLabel)
 const date=split>0?matchLabel.slice(split+4):''
 return {summary:line.slice(0,-resultHint.length).trimEnd(),matchLabel,updated:!!update,title,date,courts,outcome,tally:wins+'–'+losses}
}

function courtList(courts:CaptainRecap['courts']){
 return `<ol>${courts.map(c=>`<li><span>${html(c.label)}</span>
   <b data-win="${c.won}" aria-label="${c.won?'Won':'Lost'}">${c.won?'W':'L'}</b><strong>${html(c.score)}</strong></li>`).join('')}</ol>`
}

function courtDisclosure(courts:CaptainRecap['courts']){
 return `<details class="recap-lines"><summary>Court scores · ${courts.length}</summary>${courtList(courts)}</details>`
}

export function chatRecapHtml(recap:NonNullable<ReturnType<typeof readTeamRecap>>){
 const {courts,outcome,tally,title,date,updated}=recap
 return `<div class="md-recap recap-ticket">
  <div class="recap-score"><small>${html(outcome)}</small> <strong>${html(tally)}</strong></div>
  <div class="recap-fixture chat-message-text">${updated?'<small>Updated score</small>':''}<strong>${html(title)}</strong><span>${html(date)}</span></div>
  ${matchBreakdown(courts)}${sharedHighlights(courts)}
  ${courts.length?courtDisclosure(courts):''}
 </div>`
}

export function recapPreview({title,date,outcome,tally,courts}:CaptainRecap,full:boolean){
 const highlights=full?sharedHighlights(courts):''
 const details=full&&courts.length&&!(highlights&&courts.length===1)
 return `<div class="recap-score"><small>${html(outcome)}</small> <strong>${html(tally)}</strong></div>
  <div class="recap-fixture"><strong>${html(title)}</strong><span>${html(date)}</span></div>
  ${full?matchBreakdown(courts):''}${highlights}${details?(highlights||courts.length>3?courtDisclosure(courts):courtList(courts)):''}`
}
