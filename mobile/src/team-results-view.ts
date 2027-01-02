import {Share as RecapShare} from '@capacitor/share'
import {scorePairs,scoreText} from './team-score-sets'
import {seasonPanel,seasonStats,weeklyRecap} from './team-season'
import {bindPracticeImpact} from './practice-impact-view'
import {openAttendance} from './practice-attendance-view'
import {pairPreview,performancePanel,suggestPair,teamPracticeFocus,unavailablePair,type PairPlan} from './season-performance'
import {completeSeason} from './season-history'
import {opponentHistory} from './season-matchup'
import {teamMatchRepliesRequest} from './team-match-replies-data'
import {recordInsights} from './team-day-insights'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {teamLeagueLabel} from '../../lib/private-team-contract'
import {formatCalendarDay} from '../../lib/calendar-date'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {isTeamCourtDefault,maxTeamResultCourts,readTeamCourtScore,readTeamCourtTally,readTeamResults,readTeamResultChange,readTeamResultPlayers,
 teamCourtDefaults,teamCourtScorecard,teamResultOutcome,teamResultScorecardKey,type TeamRecord,type TeamResultChange,type TeamResultEntry,
 type TeamResultPlayer,type TeamResultScore,type TeamResults} from '../../lib/team-results-contract'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import {localCalendarDate} from './calendar-data'
import {html} from './match-details'
import {plannedLineupHtml} from './team-match-lineup'
import {loadSavedTeamScores,teamScoreDiffers,type CalendarScorecardSeed,type TeamScore} from './personal-match-data'
import type {CourtDraft,ScoreDraft,TeamScoreDraftSession,CourtNames} from './team-score-drafts'
import {openCaptainShare} from './captain-match-share'
import {captainStandouts} from './recap-highlights'
import {bindCaptainFollowUp,captainFollowUp,type CaptainPraise} from './captain-follow-up'
import {courtRecapHtml} from './court-recap'
import {courtValue,courtProgress,nextOpenCourt,trackerHtml,readTeamRecap,teamRecapDraft} from './courtside-score'
import {recapData} from '../../lib/captain-score-check'
import {openCourtNames} from './captain-court-names'
import {courtDraft,recordedCourts,comparisonHtml,reconcileScoreDraft,bindScorePicks} from './team-score-comparison'
import {teamNextMatchHtml} from './team-next-match-view'
import {loadTeamRoom,teamNextMatchRequest,TeamNextMatchError,type NativeTeamRoom,type TeamMatchRoom} from './team-room-data'
import websiteUi from '../generated/website-ui.json'

const resultLabels={wins:'Won',losses:'Lost',ties:'Tied'} as const
const courtOutcomeLabels={played:'Played',...teamCourtDefaults} as const
const resultFilters={all:'All matches',mine:'Your courts'} as const
const openInLab='Open in My Lab'
const duplicatePlayerMessage='Choose each teammate only once.'
type ResultFilter = keyof typeof resultFilters
export type TeamResultsPosition = { filter:ResultFilter; fixtureId:string }
export type TeamResultQuestion = {court:number;score:string;message?:string}
export type TeamResultQuestionReply = {id:string;name:string;body:string;senderUserId:string}
export type TeamResultsEntryPoint = {position:TeamResultsPosition}|{chatMatch:string;question?:TeamResultQuestion}|{scheduledMatch:string;correctionRevision?:string;previewRecap?:boolean}
export function readTeamResultQuestion(court:unknown,score:unknown,message?:unknown):TeamResultQuestion|undefined{
 const result=readTeamCourtScore(score)
 if(typeof court!=='number'||!Number.isInteger(court)||court<1||court>maxTeamResultCourts||!result||result.defaulted)return
 return {court,score:result.score,...(typeof message==='string'&&message.length<=2400?{message}:{})}
}


function myPlayedCourt(score:TeamResultScore|null){
 if(!score?.myCourt)return
 const number=score.myCourt
 const court=readTeamCourtScore(score.courtScores?.[number-1])
 if(!court||court.defaulted)return
 return {number,score:court.score,outcome:court.won?'Won':'Lost'} as const
}

function myCourtScorecard(roomId:string,entry:TeamResultEntry):CalendarScorecardSeed|undefined{
 const {match,score}=entry
 const number=score?.myCourt
 if(!number||match.date>localCalendarDate())return
 const court=readTeamCourtScore(score.courtScores?.[number-1])
 if(court&&!court.defaulted)return teamCourtScorecard(roomId,entry,number,court,score.courtPlayers?.[number-1]?.length??0)
}
const resultChatMatchLabel=(match:ReviewedNextMatch)=>`${match.opponent} on ${formatCalendarDay(match.date)}`
export function sharedTeamResult(body:string,teamName:string):{summary:string;matchLabel:string;question?:TeamResultQuestion;recap?:ReturnType<typeof readTeamRecap>}|undefined{
 const prefix=`${teamName} `
 if(!body.startsWith(prefix))return
 const question=/^captain: please review Court ([1-9]\d?) vs (.+)\. Posted score: (.+) \(team first\)\.(?:\s|$)/.exec(body.slice(prefix.length))
 const requested=question&&readTeamResultQuestion(Number(question[1]),question[3],body)
 if(question&&requested)return {summary:body,matchLabel:question[2],question:requested}
 const recap=readTeamRecap(body,teamName)
 if(recap)return {summary:recap.summary,matchLabel:recap.matchLabel,recap}
}
const courtTally=(courts:CourtDraft[])=>readTeamCourtTally(courts.map(courtValue))

function courtTallyText(courts:CourtDraft[]){
 const {won,lost,remaining}=courtProgress(courts)
 return remaining?`${won}–${lost} so far · ${remaining} ${remaining===1?'court':'courts'} left`:`Team tally ${won}–${lost}`
}

function courtScoreList(courts:string[]|undefined,players:TeamResultPlayer[][]|undefined){
 if(!courts?.length)return ''
 return `<details class="team-result-court-list">
  <summary>Court scores (${courts.length})</summary>
  <ol>${courts.map((score,index)=>{
   const court=readTeamCourtScore(score)
   if(!court)return ''
   const label=court.defaulted?teamCourtDefaults[court.score]:court.won?'Won':'Lost'
   const names=players?.[index].map(player=>player.name).join(' & ')
   return `<li><strong>Court ${index+1} · ${label}</strong>${court.defaulted?'':`<span>${html(court.score)}</span>`}
    ${names?`<p class="team-result-player-names">${html(names)}</p>`:''}</li>`
  }).join('')}</ol>
 </details>`
}

function courtScoreFields(index:number,score:string,bySet:boolean){
 const court='Court '+(index+1),pairs=bySet?scorePairs(score):null
 if(!pairs)return `<label>${court} score<input type="text" enterkeyhint="next" data-court-score="${index}" maxlength="64" required value="${html(score)}"></label>`
 return `<div class="team-result-set-grid" role="group" aria-label="${court} set scores">
  <span aria-hidden="true"></span><span class="team-result-set-side" aria-hidden="true">Us</span><span class="team-result-set-side" aria-hidden="true">Them</span>
  ${pairs.map((pair,set)=>`<span aria-hidden="true">Set ${set+1}</span>${pair.map((value,side)=>
   `<input type="text" inputmode="numeric" enterkeyhint="next" autocomplete="off" maxlength="2"
    aria-label="${court} set ${set+1}, ${side===0?'your team':'opponent'}" data-court-set="${index}:${set}:${side}" value="${value}">`).join('')}`).join('')}
 </div>`
}

function jumpLabel(labels:string[],index:number){
 const next=nextOpenCourt(labels,index)
 return next<0?'Review tally':next===index?'All courts':'Go to court '+(next+1)
}

function courtFields(courts:CourtDraft[],roster:TeamResultPlayer[],showPlayers:boolean,assigningPlayers:boolean,bySet:boolean,notes:CourtNames[]){
 const {labels}=courtProgress(courts)
 const nameCounts=new Map<string,number>()
 const names=new Map(roster.map(({id,name})=>[id,name]))
 for(const player of roster){const key=player.name.toLowerCase();nameCounts.set(key,(nameCounts.get(key)??0)+1)}
 return courts.map(({score,outcome,players},index)=>`<div>
  ${notes[index]?.team||notes[index]?.opponent?`<button type="button" class="secondary captain-note" data-edit-names data-name-court="${index}">
   <small>Private · Edit court ${index+1} names</small>${html(notes[index].team||'Our side')} vs ${html(notes[index].opponent||'Opponents')}</button>`:
   assigningPlayers?'':`<button type="button" class="secondary" data-edit-names data-name-court="${index}" aria-label="Add names for court ${index+1}">+ Add names</button>`}
  ${assigningPlayers?`<p class="team-result-locked-score"><strong>Court ${index+1}</strong> · ${outcome==='played'?html(score):teamCourtDefaults[outcome]}</p>`:`
  <label>Court ${index+1} result<select data-court-outcome="${index}">${Object.entries(courtOutcomeLabels).map(([value,label])=>
   `<option value="${value}" ${outcome===value?'selected':''}>${label}</option>`).join('')}</select></label>
  ${outcome==='played'?courtScoreFields(index,score,bySet):''}`}
  ${outcome==='played'&&showPlayers?`<div class="team-result-player-fields">${[0,1].map(seat=>`
   <label>Court ${index+1} player ${seat+1}<select data-result-player="${index}:${seat}"><option value="">No player selected</option>
    ${roster.map(player=>`<option value="${html(player.id!)}" ${players[seat]===player.id?'selected':''}>${html(player.name)}${nameCounts.get(player.name.toLowerCase())!>1?' ('+html(player.id!.slice(-4).toUpperCase())+')':''}</option>`).join('')}
   </select></label>`).join('')}</div>`:outcome==='played'?`<p class="team-result-player-names">${html(players.map(id=>names.get(id)).filter(Boolean).join(' & ')||'No players assigned')}</p>`:''}
  ${!assigningPlayers&&courts.length>1?`<div class="court-actions">
   <button type="button" class="secondary" data-next-score="${index}">${jumpLabel(labels,index)}</button>
   <button type="button" class="secondary" data-remove-result-court="${index}" aria-label="Remove court ${index+1}">Remove</button></div>`:''}
 </div>`).join('')
}

function paintPlayerCoverage(form:HTMLFormElement,courts:CourtDraft[]){
 const played=courts.filter(court=>court.outcome==='played')
 const assigned=played.filter(court=>court.players.some(Boolean)).length
 const seen=new Set<string>(),duplicates=new Set<string>()
 for(const court of played)for(const id of court.players){
  if(!id)continue
  if(seen.has(id))duplicates.add(id)
  seen.add(id)
 }
 const coverage=form.querySelector<HTMLElement>('#result-player-coverage')!
 const text=duplicates.size?duplicatePlayerMessage:played.length?`Players assigned on ${assigned} of ${played.length} played ${played.length===1?'court':'courts'}.`:''
 if(coverage.textContent!==text)coverage.textContent=text
 coverage.classList.toggle('has-duplicate-players',Boolean(duplicates.size))
 for(const select of form.querySelectorAll<HTMLSelectElement>('[data-result-player]')){
  const duplicate=duplicates.has(select.value)
  select.setCustomValidity(duplicate?duplicatePlayerMessage:'')
  if(duplicate){
   select.setAttribute('aria-invalid','true')
   select.setAttribute('aria-describedby',coverage.id)
  }else{
   select.removeAttribute('aria-invalid')
   select.removeAttribute('aria-describedby')
  }
 }
}

function teamRecordHtml(record:TeamRecord|undefined){
 if(!record||record.wins+record.losses+record.ties===0)return ''
 return `<section class="team-record" aria-labelledby="team-record-title">
  <h3 id="team-record-title">Team record</h3>
  <dl><div><dt>Wins</dt><dd>${record.wins}</dd></div><div><dt>Losses</dt><dd>${record.losses}</dd></div>
   <div><dt>Ties</dt><dd>${record.ties}</dd></div></dl>
 </section>`
}

const unassignedResultCourts=(score:TeamResultScore|null)=>score?.courtScores?.filter((value,index)=>
 !isTeamCourtDefault(value)&&!score.courtPlayers?.[index].length).length??0

function personalCourtHtml(entry:TeamResultEntry,court:NonNullable<ReturnType<typeof myPlayedCourt>>){
 const names=entry.score?.courtPlayers?.[court.number-1]?.map(player=>player.name).join(' & ')
 return `<div class="team-result-personal-court" role="group" aria-labelledby="personal-court-${entry.fixtureId}">
  <p class="team-result-own-score"><strong id="personal-court-${entry.fixtureId}">Your court</strong><span id="personal-outcome-${entry.fixtureId}">Court ${court.number} · ${court.outcome}</span></p>
  <p class="team-result-personal-score" id="personal-score-${entry.fixtureId}"><strong>${html(court.score)}</strong><span>Team’s score first</span></p>
  ${names?`<p class="team-result-player-names">${html(names)}</p>`:''}
  ${courtRecapHtml(court.score,court.outcome)}
 </div>`
}

function finalCourtHtml(team:string,entry:TeamResultEntry,score:TeamResultScore,canReview:boolean){
 const {match}=entry
 const court=myPlayedCourt(score)
 const outcome=teamResultOutcome(score)
 const date=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(match.date+'T12:00:00Z'))
 const fallback=score.myCourt&&!court?'This court was decided by default.':!score.courtScores?.length?
  'Only the team total is posted. Your captain can add court scores and players.':
  'If you played, ask your captain to confirm your court.'
 return `<section class="md-season md-final-score" aria-label="Final team score">
  <div class="md-art"><img src="./brand/tennis/pennants-v2.webp" alt="">
   <small>${outcome==='wins'?'Team win':outcome==='ties'?'Team tie':'Team loss'}<time datetime="${match.date}">${html(date)}</time></small>
  </div>
  <div data-winner="${outcome==='wins'}">${html(team)}<strong>${score.won}</strong></div>
  <div data-winner="${outcome==='losses'}">${html(match.opponent)}<strong>${score.lost}</strong></div>
 </section>
 ${court?personalCourtHtml(entry,court):'<p>'+fallback+'</p>'}
 ${canReview?'<button type="button" data-open-scorecard>Open my scorecard</button><p class="md-recap-note">Review your score in My Lab and plan your next practice.</p>':''}
 ${courtScoreList(score.courtScores,score.courtPlayers)}`
}

// Match Day can finish while a player is watching. Stay in the same sheet,
// without opening chat, marking messages read or loading captain drafts.
export function mountFinalCourtRecap(host:HTMLElement,client:SupabaseClient,owner:string,room:TeamMatchRoom,fixture:string,
 current:()=>boolean,openScorecard:(seed:CalendarScorecardSeed)=>void){
 const active=()=>current()&&host.isConnected
 let busy=false
 async function refresh(previous?:TeamResultEntry){
  if(!active()||busy)return
  busy=true
  status.textContent=previous?'Checking your court…':'Loading match recap…'
  retry.hidden=true
  body.replaceChildren()
  try{
   const response=await requestTeamResultResponse(client,owner,room,active,'team-results')
   if(!active())return
   const entry=readTeamResults(response.results).entries.find(item=>item.fixtureId===fixture)
   if(!entry?.score){
    status.textContent='This result isn’t available yet. Check again after your captain posts it.'
    retry.hidden=false
    return
   }
   const {score}=entry
   const seed=myCourtScorecard(room.id,entry)
   const unchanged=previous?.score?.revision===score.revision&&previous.score.myCourt===score.myCourt&&
    previous.match.date===entry.match.date&&previous.match.opponent===entry.match.opponent
   status.textContent=previous&&!unchanged?'Your court result changed. Review the latest score before continuing.':''
   body.innerHTML=finalCourtHtml(room.teamName,entry,score,Boolean(seed))
   body.querySelector('[data-open-scorecard]')?.addEventListener('click',()=>void refresh(entry))
   if(unchanged&&seed&&active()&&!document.hidden)openScorecard(seed)
  }catch(cause){
   if(!active())return
   status.textContent=cause instanceof TeamNextMatchError?cause.message:'Couldn’t load the match recap.'
   retry.hidden=false
  }finally{
   busy=false
   if(active()&&status.textContent)status.focus()
  }
 }
 host.className='team-day md-final-recap'
 host.innerHTML='<p role="status" tabindex="-1"></p><div data-recap-body></div><button type="button" class="secondary" data-retry-recap hidden>Try again</button>'
 const status=host.querySelector<HTMLElement>('[role=status]')!
 const body=host.querySelector<HTMLElement>('[data-recap-body]')!
 const retry=host.querySelector<HTMLButtonElement>('[data-retry-recap]')!
 retry.onclick=()=>void refresh()
 void refresh()
 return ()=>void refresh()
}

function teamResultsListHtml(owner:string,data:TeamResults,filter:ResultFilter,busy:boolean,canOpenPersonal:boolean,getDraft:(entry:TeamResultEntry)=>ScoreDraft|undefined,canAskCaptain:boolean,hasNotes:(entry:TeamResultEntry)=>boolean,free:boolean){
 const rows=data.entries.map((entry,index)=>({entry,index,court:myPlayedCourt(entry.score),draft:data.canEdit?getDraft(entry):undefined}))
 const mine=filter==='mine'
 const visible=mine?rows.filter(row=>row.court):rows
 const hasResults=rows.some(({entry})=>entry.score)
 const canFilter=mine||hasResults
 const today=canOpenPersonal?localCalendarDate():''
 const captainView=!mine&&data.canEdit
 const unfinished=captainView?visible.filter(({entry,draft})=>draft||!entry.score)
  .sort((a,b)=>Number(Boolean(b.draft))-Number(Boolean(a.draft))):[]
 const history=captainView?visible.filter(({entry,draft})=>entry.score&&!draft):visible
 const renderRow=({entry,index,court,draft}:typeof rows[number])=>{
  const {match,score,fixtureId}=entry
  const compare=draft&&draft.expected!==(score?.revision??null)
  const canLog=canOpenPersonal&&court&&match.date<=today
  const unassigned=data.canEdit&&!mine?unassignedResultCourts(score):0
  return `<li class="team-invite-preview" data-result-fixture="${fixtureId}" tabindex="-1">${teamNextMatchHtml(match)}
   ${score?`<p class="team-result-tally">Team · <strong>${score.won}–${score.lost}</strong> · ${resultLabels[teamResultOutcome(score)]}</p>`:'<p class="team-result-pending">Score pending</p>'}
   ${score&&score.won>score.lost?'<p class="md-milestone">'+(score.lost===0&&score.won>1?'Clean sweep':'Team victory')+'</p>':''}
   ${court?personalCourtHtml(entry,court):''}
   ${mine?'':courtScoreList(score?.courtScores,score?.courtPlayers)}
   ${unassigned?`<p class="team-result-assignment-note">${unassigned} played ${unassigned===1?'court needs':'courts need'} players</p>`:''}
   ${!busy&&(data.canEdit||canLog||canAskCaptain&&court)?`<div class="team-result-actions">
    ${canLog?`<button type="button" class="secondary" data-log-court="${fixtureId}" aria-describedby="personal-court-${fixtureId} personal-outcome-${fixtureId} personal-score-${fixtureId}"><span>${openInLab}</span><span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${canAskCaptain&&court&&!data.canEdit?`<button type="button" class="secondary" data-question-result="${index}" aria-describedby="personal-court-${fixtureId} personal-outcome-${fixtureId} personal-score-${fixtureId}">Ask captain to review<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${unassigned&&!draft?`<button type="button" class="secondary" data-result-edit="${index}" data-result-assign>Add players<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${data.canEdit?`<button type="button" ${score&&!draft?'class="secondary" ':''}data-result-edit="${index}">${compare?'Compare scores':draft?(draft.assigningPlayers?'Resume player assignments':'Resume score draft'):score?'Correct score':'Enter score'}<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${data.canEdit&&score?`<button type="button" class="secondary" data-result-draft="${index}">Draft result in chat<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${data.canEdit&&score?`<button type="button" class="secondary" data-result-share="${index}">Share recap<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
    ${data.canEdit&&hasNotes(entry)?`<button type="button" class="secondary" data-result-names="${index}">Courtside names<span class="sr-only"> vs ${html(match.opponent)}</span></button>`:''}
   </div>`:''}</li>`
 }
 return `${canFilter?`<div class="team-result-filters" role="group" aria-label="Results view">
  ${Object.entries(resultFilters).map(([key,label])=>`<button type="button" class="secondary" data-result-filter="${key}"
   aria-pressed="${filter===key}" ${busy?'disabled':''}>${label}</button>`).join('')}
 </div>`:''}
 ${unfinished.length?`<div class="team-result-queue">
  <h3 id="team-scores-to-finish">Scores to finish</h3>
  <ul class="team-result-list" role="list" aria-labelledby="team-scores-to-finish">${unfinished.map(renderRow).join('')}</ul>
 </div>`:''}
 ${mine?recordInsights(data,owner):teamRecordHtml(data.record)+(free?'':seasonPanel(data))}
 ${history.length?`<ul class="team-result-list" role="list" aria-label="${mine?'Your recent courts':'Recent team matches'}">${history.map(renderRow).join('')}</ul>`:''}
 ${visible.length?'':mine?`<p>No confirmed courts for you in these matches.</p>${hasResults?'<p>Ask your captain to add your name to the court you played.</p>':''}`:'<div class="md-empty"><strong>No team results yet.</strong><p>'+(free?'Post a team score to start your record.':data.canEdit?'Post a team score to start tracking form. Add players to see doubles records and rotation.':'Your team’s record will appear when a captain posts a result.')+'</p></div>'}
 ${data.more?`<p>${mine?'Showing your courts from the 20 most recent matches.':'Showing the 20 most recent matches.'}</p>`:''}`
}

export function captainHistoryLoader(client:SupabaseClient,owner:string,room:Pick<NativeTeamRoom,'id'|'teamName'|'leagueName'|'flight'>,active:()=>boolean,full=false){
 let read:Promise<TeamResults>|undefined
 return ()=>read??=requestTeamResultResponse(client,owner,room,active,'team-results').then(response=>{
  const results=readTeamResults(response.results)
  if(!active()||!results.canEdit||response.captainPlan==='free')throw Error('Captain history unavailable')
  return full?loadFullSeason(client,owner,room,active,results):results
 }).catch(error=>{read=undefined;throw error})
}

export function loadFullSeason(client:SupabaseClient,owner:string,room:Pick<NativeTeamRoom,'id'|'teamName'|'leagueName'|'flight'>,active:()=>boolean,recent:TeamResults){
 return completeSeason(recent,async after=>(await requestTeamResultResponse(client,owner,room,active,'season-history',undefined,after)).results)
}

export async function requestTeamResultResponse(client:SupabaseClient,owner:string,room:Pick<NativeTeamRoom,"id"|"teamName"|"leagueName"|"flight">,active:()=>boolean,
 operation:'team-results'|'result-roster'|'score-checks'|'season-history',change?:TeamResultChange,after?:string){
 const {data,error}=await client.auth.getSession()
 if(error||data.session?.user.id!==owner||!active())throw new TeamNextMatchError('Your team access could not be confirmed.')
 const {teamName,leagueName,flight}=room
 const headers={Authorization:'Bearer '+data.session.access_token}
 const options={responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:15000}
 const query=new URLSearchParams({op:operation,team:teamName,league:leagueName,flight})
 if(after&&operation==='season-history')query.set('after',after)
 const unavailable=()=>new TeamNextMatchError(change?'The score could not be confirmed. Retry the same score.':
  operation==='result-roster'?'Couldn’t load the team roster. Try again.':'Couldn’t load team results. Try again.',Boolean(change))
 let response
 try{
  response=change
   ?await CapacitorHttp.post({...options,url:firstPartyTeamRooms,headers:{...headers,'Content-Type':'application/json'},
    data:{action:'save_team_result',teamName,leagueName,flight,roomId:room.id,...change}})
   :await CapacitorHttp.get({...options,url:firstPartyTeamRooms+'?'+query,headers})
 }catch{throw unavailable()}
 if(!active())throw unavailable()
 if(response.status===409)throw new TeamNextMatchError('The match, score, or team roster changed. Reload the team results.',false,409)
 if(response.status===403||response.status===401)throw new TeamNextMatchError('Your team access could not be confirmed.',false,403)
 if(response.status===400&&change)throw new TeamNextMatchError('Check the court results and team tally.',false,400)
 const result=response.data
 if(response.status!==200||result?.ok!==true||result.roomId!==room.id||!matchesTeamReleaseScope(result,owner))throw unavailable()
 if(change&&(result.fixtureId!==change.fixtureId||result.score?.revision!==change.revision||
    result.score.won!==change.won||result.score.lost!==change.lost||
    change.courtScores!==undefined&&JSON.stringify(result.score.courtScores)!==JSON.stringify(change.courtScores)||
    change.courtPlayerIds!==undefined&&JSON.stringify(result.score.courtPlayerIds)!==JSON.stringify(change.courtPlayerIds)))throw unavailable()
 return result
}

export function openTeamResults(client:SupabaseClient,owner:string,room:NativeTeamRoom,current:()=>boolean,drafts:TeamScoreDraftSession,
 onClose:(message?:string,kind?:'score-question',reply?:TeamResultQuestionReply,praise?:CaptainPraise)=>void,canDraft:()=>boolean,onScheduleNext:(previous:ReviewedNextMatch)=>void,
 openPersonal?:(seed:CalendarScorecardSeed,position:TeamResultsPosition)=>void,entry?:TeamResultsEntryPoint,canDraftQuestion?:()=>boolean,
 readQuestionReply?:(active:()=>boolean)=>Promise<TeamResultQuestionReply|undefined>,openPair?:(plan:PairPlan)=>void,
 openPractice?:(trigger:HTMLButtonElement,focus:string)=>{isOpen:()=>boolean;back:()=>void;dispose:()=>void}|undefined){
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog team-next-match-dialog team-results-sheet'
 dialog.setAttribute('aria-label','Team results')
 document.body.append(dialog)
 let disposed=false,busy=false,notice=''
 const position=entry&&'position' in entry?entry.position:undefined
 const fromChat=Boolean(entry&&'chatMatch' in entry)
 let chatMatch=entry&&'chatMatch' in entry?entry.chatMatch:undefined
 const question=entry&&'chatMatch' in entry?readTeamResultQuestion(entry.question?.court,entry.question?.score,entry.question?.message):undefined
 let chatFixture:string|undefined,chatViewChosen=false,questionMessageExpanded=false,preferredCourt:number|undefined
 let scheduledMatch=entry&&'scheduledMatch' in entry?entry.scheduledMatch:undefined
 let filter:ResultFilter=position?.filter??'all'
 let returnFixture=position?.fixtureId
 let data:TeamResults|null=null,edit:TeamResultEntry|null=null,pending:TeamResultChange|null=null
 let won='',lost=''
 let courts:CourtDraft[]|null=null,pausedCourts:CourtDraft[]|null=null
 // A review is transient. Only an explicit confirmation may create a retryable write.
 let totalsReview:TeamResultChange|null=null
 let roster:TeamResultPlayer[]|null=null,showPlayers=false,loadingPlayers=false,confirmedPlayers=false
 let assigningPlayers=false,scoreBySet=false
 let restoredPlayers:TeamResultPlayer[]=[],dirty=false
 let plannedLineupExpanded=false
 let postedResult:{fixtureId:string;revision:string;scheduleNext:boolean;updated?:boolean}|null=null
 let savedScores:ReadonlyMap<string,TeamScore|null>|undefined
 const active=()=>!disposed&&current()
 const draftKey=(entry:TeamResultEntry)=>teamResultScorecardKey(room.id,entry.fixtureId)
 const hasNotes=(entry:TeamResultEntry)=>drafts.names(draftKey(entry)).length>0
 const savedDraft=(entry:TeamResultEntry)=>drafts.owner===owner?drafts.get(draftKey(entry)):undefined
 const currentDraft=(entry:TeamResultEntry)=>{
  const draft=savedDraft(entry)
  return draft?.expected===(entry.score?.revision??null)?draft:undefined
 }
 let captainSheet:Pick<ReturnType<typeof openCaptainShare>,'close'|'dispose'>|undefined
 let practiceSheet:ReturnType<NonNullable<typeof openPractice>>
 const dispose=()=>{if(!disposed){practiceSheet?.dispose();captainSheet?.dispose();remember();void drafts.flush();disposed=true;dialog.remove()}}
 const close=()=>{
  if(practiceSheet?.isOpen()){practiceSheet.back();return}
  if(captainSheet){captainSheet.close();return}
  if(!disposed&&!busy){dispose();onClose()}
 }
 const focus=(target='h2',scroll=false)=>{
  const field=dialog.querySelector<HTMLElement>(target)
  field?.focus({preventScroll:true})
  if(scroll)field?.scrollIntoView({block:'nearest'})
 }
 const focusCourt=(index:number,scroll=false)=>{
  focus(courts?.[index]?.outcome==='played'
   ?`[data-court-score="${index}"],[data-court-set="${index}:0:0"]`
   :`[data-court-outcome="${index}"]`,scroll)
 }
 const editResult=(index:number,assignPlayers=false,preferPlan=false,courtIndex?:number)=>{
  if(!active()||busy||edit||!data?.canEdit||drafts.owner!==owner)return
  const target=data.entries[index]
  if(!target)return
  const saved=savedDraft(target)
  if(saved&&saved.expected!==(target.score?.revision??null)){compareScores(target,saved);return}
  edit=target
  postedResult=null
  preferredCourt=courtIndex
  plannedLineupExpanded=false
  const draft=currentDraft(edit)
  assigningPlayers=draft?.assigningPlayers??assignPlayers
  scoreBySet=draft?.scoreBySet??false
  showPlayers=false
  confirmedPlayers=draft?.confirmedPlayers??false
  restoredPlayers=draft?.players??[]
  dirty=Boolean(draft)
  pending=draft?.pending??null
  won=draft?.won??(edit.score?String(edit.score.won):'')
  lost=draft?.lost??(edit.score?String(edit.score.lost):'')
  notice=pending?(assigningPlayers?'Couldn’t confirm the player assignments. Retry the same update.':'Couldn’t confirm your score was posted. Retry the same score.'):''
  courts=draft?structuredClone(draft.courts):recordedCourts(edit)??
   (preferPlan&&!edit.score?edit.plannedLineup?.courts.map(({players})=>courtDraft('',[],players))??null:null)
  if(draft&&draft.lineupVersion!==edit.plannedLineup?.version){
   for(const court of courts??[])delete court.plannedPlayers
   if(!pending&&!assigningPlayers)notice='Court plan changed. Your score draft is kept; check who played before posting.'
  }
  if(courts&&!courts.length)courts=null
  totalsReview=null
  pausedCourts=draft?.totalsOnly?courts:null
  if(pausedCourts)courts=null
  if(draft&&courtIndex!==undefined&&!pending&&!assigningPlayers){
   if(!courts)notice='Your saved draft uses totals only. Review it before posting.'
   else if(courtIndex>=courts.length)notice='Your saved draft has fewer courts. Review it before posting.'
  }
  render()
  if(pending||notice)focus('[role="status"]',preferPlan||Boolean(question))
  else if(assigningPlayers)void confirmPlayers()
  else if(courts)focusCourt(courtIndex??0,preferPlan||Boolean(question))
  else focus('[name="won"]',preferPlan||Boolean(question))
 }
 let free=room.captainPlan==='free'
 const loadResults=async()=>{
  const response=await requestTeamResultResponse(client,owner,room,active,'team-results')
  if(response.captainPlan==='free'||response.captainPlan==='pro')free=response.captainPlan==='free'
  return readTeamResults(response.results)
 }
 const availablePlayers=()=>[...new Map([...(edit?.score?.courtPlayers?.flat()??[]),...restoredPlayers,...(roster??[])]
  .filter(player=>player.id).map(player=>[player.id,player])).values()]
 function remember(){
  if(!edit||!dirty)return
  const details=courts??pausedCourts
  const selected=new Set(details?.flatMap(court=>court.players))
  drafts.set(draftKey(edit),{expected:edit.score?.revision??null,lineupVersion:edit.plannedLineup?.version,won,lost,
   courts:details&&structuredClone(details),...(pausedCourts?{totalsOnly:true}:{}),
   assigningPlayers,confirmedPlayers,players:availablePlayers().filter(player=>selected.has(player.id!)),pending,
   ...(scoreBySet?{scoreBySet:true}:{})})
 }
 const changed=()=>{dirty=true;remember()}
 const paintScorecardLabels=()=>{
  for(const button of dialog.querySelectorAll<HTMLButtonElement>('[data-log-court]')){
   const entry=data?.entries.find(item=>item.fixtureId===button.dataset.logCourt)
   if(!entry)continue
   const court=myPlayedCourt(entry.score)
   const saved=savedScores?.get(teamResultScorecardKey(room.id,entry.fixtureId))
   button.firstElementChild!.textContent=saved===null?'View court scorecard in My Lab':
    saved&&court?(teamScoreDiffers(saved,court)?'Review team score in My Lab':'View saved scorecard in My Lab'):openInLab
  }
 }
 const refreshSavedScores=async()=>{
  const entries=data?.entries
  if(!openPersonal||!entries)return
  const today=localCalendarDate()
  const keys=entries.filter(entry=>entry.match.date<=today&&myPlayedCourt(entry.score))
   .map(entry=>teamResultScorecardKey(room.id,entry.fixtureId))
  if(!keys.length)return
  const currentEntries=()=>active()&&data?.entries===entries
  try{
   const saved=await loadSavedTeamScores(client,owner,keys,currentEntries)
   if(currentEntries()){savedScores=saved;paintScorecardLabels()}
  }catch{
   // Opening My Lab still checks the individual scorecard before offering a new entry.
  }
 }
 const load=async()=>{
  if(busy||!active())return
  busy=true;notice='Loading team results…';edit=null;pending=null;data=null;postedResult=null;roster=null;savedScores=undefined;render()
  try{
   data=await loadResults()
   if(data.canEdit)await drafts.load()
   if(!active())return
   notice=''
   const chatMatches=chatMatch?data.entries.filter(({match,score})=>score&&resultChatMatchLabel(match)===chatMatch):[]
   const requestedFixture=chatFixture??(chatMatches.length===1?chatMatches[0].fixtureId:scheduledMatch)
   let changed=false,posted=''
   if(data.canEdit&&drafts.owner===owner)for(const entry of data.entries){
    const key=draftKey(entry),draft=drafts.get(key)
    if(!draft||currentDraft(entry))continue
    if(draft.pending&&draft.pending.revision===entry.score?.revision){
     drafts.delete(key)
     if(!postedResult||entry.fixtureId===requestedFixture){
      posted=draft.assigningPlayers?'Player assignments saved.':'Your score was posted for the team.'
      postedResult={fixtureId:entry.fixtureId,revision:entry.score.revision,
       scheduleNext:draft.expected===null&&Boolean(room.canScheduleMatch),updated:draft.expected!==null}
     }
    }
    else changed=true
   }
   if(changed){postedResult=null;notice='A result changed. Compare scores to review your saved draft.'}
   else if(posted)notice=fromChat&&postedResult?.fixtureId!==requestedFixture?'An earlier update to another match was confirmed.':posted
   if(changed||posted)void drafts.flush()
   void refreshSavedScores()
  }
  catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t load team results. Try again.'}
  finally{if(active()){
   busy=false
   const scheduledIndex=scheduledMatch?data?.entries.findIndex(row=>row.fixtureId===scheduledMatch)??-1:-1
   const scheduled=data?.entries[scheduledIndex]
   const correction=scheduledMatch&&entry&&'scheduledMatch' in entry?entry.correctionRevision:undefined
   if(scheduledMatch&&data&&!scheduled)notice='This match isn’t in the loaded results. Choose a match below.'
   if(correction&&scheduled){
    if(!data?.canEdit)notice='Captain access is required to correct a score.'
    else if(scheduled.score?.revision!==correction)notice='This score has changed. Review the latest result before editing.'
   }
   const matches=chatMatch&&data?.entries.filter(({match,score})=>score&&resultChatMatchLabel(match)===chatMatch)
   if(chatMatch&&data){
    if(matches&&matches.length===1)chatFixture=matches[0].fixtureId
    else notice=matches?.length?'Several matches fit this message. Choose one below.':'This result isn’t listed. Review the matches below.'
   }
   const shared=chatFixture&&data?.entries.find(row=>row.fixtureId===chatFixture)
   if(chatFixture&&data&&!shared)notice=question?'The match from this question isn’t in the loaded results. Review the matches below.':'The shared match isn’t in the loaded results. Review the matches below.'
   if(!question&&shared&&data){
    if(data.canEdit){if(!chatViewChosen)filter='all'}
    else if(myPlayedCourt(shared.score)){if(!chatViewChosen)filter='mine'}
    else{
     filter='all'
     if(!notice)notice=!shared.score?'This match no longer has a posted score. Review the matches below.':
      shared.score.courtScores?.length?'Your court isn’t confirmed in this result. Ask your captain to check who played.':
       'This result has team totals only. Your captain can add court scores and who played.'
    }
   }
   render()
   const target=returnFixture&&dialog.querySelector<HTMLButtonElement>(`[data-log-court="${returnFixture}"]`)
   const row=shared&&dialog.querySelector<HTMLElement>(`[data-result-fixture="${shared.fixtureId}"]`)
   const scheduledRow=scheduled&&dialog.querySelector<HTMLElement>(`[data-result-fixture="${scheduled.fixtureId}"]`)
   const sharedScores=!question&&row&&row.querySelector<HTMLDetailsElement>('.team-result-court-list')
   if(sharedScores)sharedScores.open=true
   if(scheduled&&data?.canEdit&&!notice&&(correction||!scheduled.score||currentDraft(scheduled)))editResult(scheduledIndex,false,true)
   else if(scheduledMatch&&notice)focus('[role="status"]')
   else if(scheduledRow){
    const scores=scheduledRow.querySelector<HTMLDetailsElement>('.team-result-court-list')
    if(scores)scores.open=true
    scheduledRow.focus();scheduledRow.scrollIntoView({block:'nearest'})
   }
   else if(target)target.focus()
   else if(fromChat&&notice)focus('[role="status"]',true)
   else if(question&&chatFixture)focus('[data-question-heading]',true)
   else if(row){
    row.focus();row.scrollIntoView({block:'nearest'})
   }
   else focus(notice?'[role="status"]':'h2')
   const preview=scheduledMatch&&entry&&'scheduledMatch' in entry&&entry.previewRecap
   if(data){returnFixture=undefined;chatMatch=undefined;scheduledMatch=undefined}
   if(preview&&scheduled?.score&&data?.canEdit&&!notice&&!correction)void draftResult(scheduled,false,true)
  }}
 }
 const confirmPlayers=async()=>{
  if(!active()||busy||loadingPlayers||!edit||!courts)return
  const entry=edit
  loadingPlayers=true;notice='Loading your team roster…';render()
  try{
   roster??=readTeamResultPlayers((await requestTeamResultResponse(client,owner,room,active,'result-roster')).players,true)
   if(!active()||edit!==entry||!courts)return
   if(!confirmedPlayers&&!entry.score?.courtPlayers){
    const eligible=new Set(roster.map(player=>player.id))
    for(const court of courts)if(court.outcome==='played'&&court.plannedPlayers)court.players=court.plannedPlayers.filter(id=>eligible.has(id))
   }
   showPlayers=confirmedPlayers=true;changed();notice=''
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t load the team roster. Try again.'}
  finally{if(active()){
   loadingPlayers=false;render()
   const missing=assigningPlayers?(courts?.findIndex(court=>court.outcome==='played'&&!court.players.some(Boolean))??-1):-1
   const preferred=preferredCourt!==undefined&&courts?.[preferredCourt]?.outcome==='played'?preferredCourt:missing
   const target=notice?'[role="status"]':preferred>=0?`[data-result-player="${preferred}:0"]`:'[data-result-player]'
   if(assigningPlayers)dialog.querySelector<HTMLElement>(target)?.focus()
   else focus(target)
  }}
 }
 function compareScores(match:TeamResultEntry,draft:ScoreDraft,message=''){
  if(!active()||busy||edit||!data?.canEdit||!data.entries.includes(match)||savedDraft(match)!==draft)return
  postedResult=null
  const key=draftKey(match)
  dialog.innerHTML=comparisonHtml(match,draft,message)+'<button type="button" class="secondary" data-result-close>Close</button>'
  const panel=dialog.querySelector<HTMLElement>('.score-compare')!
  const status=panel.querySelector<HTMLElement>('[role="status"]')!
  const valid=()=>active()&&panel.isConnected&&data?.canEdit&&savedDraft(match)===draft
  const back=(text='')=>{
   notice=text;render()
   const index=data?.entries.findIndex(row=>row.fixtureId===match.fixtureId)
   focus(text?'[role="status"]':`[data-result-edit="${index}"]:not([data-result-assign])`,true)
  }
  panel.querySelector<HTMLButtonElement>('[data-back]')!.onclick=()=>{if(valid())back()}
  dialog.querySelector<HTMLButtonElement>('[data-result-close]')!.onclick=close
  dialog.scrollTop=0
  focus('#score-compare-title')
  let checking=false
  bindScorePicks(panel,match,draft,async picks=>{
   if(!valid()||checking)return
   checking=true
   const buttons=Array.from(panel.querySelectorAll<HTMLButtonElement>('button:enabled:not([data-back])'))
   buttons.forEach(button=>{button.disabled=true})
   status.textContent='Checking the latest result…'
   let latest:TeamResults
   try{latest=await loadResults()}
   catch(cause){
    if(!valid())return
    if(cause instanceof TeamNextMatchError&&cause.status===403){
     data=null;back('Captain access is required to edit a score.');return
    }
    checking=false
    buttons.forEach(button=>{button.disabled=false})
    status.textContent='Couldn’t check the result. Your draft is kept. Try again.'
    status.focus()
    return
   }
   if(!valid())return
   data=latest;roster=null
   const index=latest.entries.findIndex(row=>row.fixtureId===match.fixtureId)
   const fresh=latest.entries[index]
   if(!latest.canEdit){back('Captain access is required to edit a score.');return}
   if(!fresh){back('The match is no longer listed. Your draft is kept.');return}
   if(fresh.score?.revision!==match.score?.revision){
    if(currentDraft(fresh)){back('The result changed again. Review your saved draft.');return}
    compareScores(fresh,draft,'The result changed again. Check the new score before choosing.');return
   }
   if(!picks){
    drafts.delete(key);void drafts.flush();back('Draft discarded. The team result is unchanged.');return
   }
   const updated=reconcileScoreDraft(fresh,draft,picks)
   if(!updated){compareScores(fresh,draft,'Choose the scores or players to keep.');return}
   drafts.set(key,updated);void drafts.flush()
   editResult(index)
  })
 }
 const save=async(change:TeamResultChange)=>{
  if(!active()||busy||loadingPlayers||!edit||!data?.canEdit)return
  let conflict:TeamResultEntry|undefined
  busy=dirty=true;pending=change;remember();notice=assigningPlayers?'Saving player assignments…':'Posting the team score…';render()
  try{
   await drafts.flush()
   if(!active())return
   await requestTeamResultResponse(client,owner,room,active,'team-results',change)
   if(!active())return
   if(data.record){
    if(edit.score)data.record[teamResultOutcome(edit.score)]--
    data.record[teamResultOutcome(change)]++
   }
   const players=new Map(availablePlayers().map(player=>[player.id,player]))
   const courtPlayers=change.courtPlayerIds?.map(ids=>ids.flatMap(id=>{
    const player=players.get(id)
    return player?[player]:[]
   }))
   const myCourt=(change.courtPlayerIds?.findIndex(ids=>ids.includes(owner))??-1)+1
   data.entries=data.entries.map(entry=>entry.fixtureId===change.fixtureId
    ?{...entry,score:{revision:change.revision,won:change.won,lost:change.lost,
     ...(change.courtScores===undefined?{}:{courtScores:change.courtScores}),...(courtPlayers?.some(players=>players.length)?{courtPlayers}:{}),
     ...(myCourt?{myCourt}:{})}}:entry)
   postedResult={fixtureId:change.fixtureId,revision:change.revision,scheduleNext:!edit.score&&Boolean(room.canScheduleMatch),updated:Boolean(edit.score)}
   drafts.delete(draftKey(edit))
   void drafts.flush()
   pending=null;edit=null;notice=assigningPlayers?'Player assignments saved.':'Result posted for your team.'
   void refreshSavedScores()
  }catch(cause){
   if(!active())return
   notice=cause instanceof TeamNextMatchError?cause.message:'The score could not be confirmed. Retry the same score.'
   if(assigningPlayers&&cause instanceof TeamNextMatchError&&cause.uncertain)notice='Couldn’t confirm the player assignments. Retry the same update.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){
    pending=null
    remember()
    if(cause.status!==400){edit=null;data=null}
    if(cause.status===409){
     try{
      const latest=await loadResults()
      if(!active())return
      data=latest;roster=null
      const match=latest.entries.find(row=>row.fixtureId===change.fixtureId)
      if(!latest.canEdit)notice='Captain access is required to edit a score.'
      else if(match&&(match.score?.revision??null)!==change.expected)conflict=match
      else notice='The match or roster changed. Check the latest details before trying again.'
     }catch{notice='Couldn’t check the latest result. Your draft is kept. Reload results to try again.'}
    }
   }
  }finally{if(active()){
   busy=false
   const draft=conflict&&savedDraft(conflict)
   if(conflict&&draft)compareScores(conflict,draft)
   else{
    render()
    if(postedResult)dialog.scrollTop=0
    focus('[role="status"]')
   }
  }}
 }
 const reviewPostedResult=async(assignPlayers=false)=>{
  if(!active()||busy||!postedResult)return
  const posted=postedResult
  busy=true;notice='Checking the posted result…';render()
  let editing=false,target='[role="status"]'
  try{
   data=await loadResults()
   if(!active())return
   const index=data.entries.findIndex(entry=>entry.fixtureId===posted.fixtureId)
   const entry=data.entries[index]
   if(!entry?.score||entry.score.revision!==posted.revision){
    postedResult=null;notice='The score changed. Review the latest result before making changes.';return
   }
   if(assignPlayers&&!data.canEdit){postedResult=null;notice='Captain access is required to confirm who played.';return}
   notice='';filter='all'
   if(assignPlayers&&unassignedResultCourts(entry.score)){
    roster=null;busy=false;editResult(index,true);editing=true
   }else target=`[data-result-fixture="${posted.fixtureId}"]`
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the posted result. Try again.'}
  finally{if(active()&&!editing){
   busy=false;render()
   const scores=dialog.querySelector<HTMLDetailsElement>(`${target} .team-result-court-list`)
   if(scores)scores.open=true
   focus(target,true)
  }}
 }
 const reviewQuestionCourt=async(assignPlayers=false)=>{
  if(!active()||busy||pending||!data?.canEdit||!question||!chatFixture)return
  const before=data.entries.find(entry=>entry.fixtureId===chatFixture)
  if(!before?.score)return
  busy=true;notice='Checking the current court score…';render()
  let editing=false
  try{
   data=await loadResults()
   if(!active())return
   if(!data.canEdit){notice='Captain access is required to correct a score.';return}
   const index=data.entries.findIndex(entry=>entry.fixtureId===chatFixture),result=data.entries[index]
   if(!result?.score||result.score.revision!==before.score.revision){notice='The score changed. Review the latest result before editing this court.';return}
   if(!readTeamCourtScore(result.score.courtScores?.[question.court-1])){notice='This court is no longer available to edit. Review the team result below.';return}
   roster=null;busy=false;editResult(index,assignPlayers,false,question.court-1);editing=true
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the current court score. Try again.'}
  finally{if(active()&&!editing){busy=false;render();focus('[role="status"]',true)}}
 }
 const replyToQuestion=async()=>{
  if(!active()||busy||pending||edit||!data?.canEdit||!chatFixture||!readQuestionReply)return
  const draftNotice='Finish your current chat draft before replying to this question.'
  if(!canDraft()){notice=draftNotice;render();focus('[role="status"]',true);return}
  busy=true;notice='Checking the question before replying…';render()
  try{
   const [latest,reply]=await Promise.all([loadResults(),readQuestionReply(active)])
   if(!active())return
   data=latest
   if(!latest.canEdit){notice='Captain access is required to reply from this result.';return}
   if(!latest.entries.some(entry=>entry.fixtureId===chatFixture)){
    notice='This match isn’t in the loaded results. Reply from the conversation.';return
   }
   if(!reply){notice='This question changed. Close the results and reopen it from chat.';return}
   if(!canDraft()){notice=draftNotice;return}
   dispose();onClose(undefined,undefined,reply)
  }catch{notice='Couldn’t open this reply. Try again or reply from the conversation.'}
  finally{if(active()){busy=false;render();focus('[role="status"]',true)}}
 }
 const draftResult=async(entry:TeamResultEntry,updated=false,share=false)=>{
  if(!active()||busy||pending||!data?.canEdit||!entry.score)return
  const draftNotice='Finish your current chat draft before drafting a result.'
  if(!share&&!canDraft()){notice=draftNotice;render();focus('[role="status"]');return}
  busy=true;notice='Checking the latest score…';render()
  try{
   const latest=await loadResults()
   if(!active())return
   data=latest
   if(!latest.canEdit){notice=share?'Captain access is required to share a recap.':'Captain access is required to draft a team result.';return}
   const result=latest.entries.find(item=>item.fixtureId===entry.fixtureId)
   if(!result?.score||result.score.revision!==entry.score.revision){
    notice=share?'The score changed. Review the latest result before sharing.':'The score changed. Review the latest result before drafting.'
    return
   }
   const recap=recapData(room.teamName,result)
   const revision=result.score.revision
   const corrected=updated||Boolean(postedResult?.updated&&postedResult.fixtureId===result.fixtureId&&postedResult.revision===revision)
   const draft=(full:boolean)=>{
    if(!canDraft())return draftNotice
    const message=teamRecapDraft(room.teamName,recap,full,corrected)
    if(message.length>2400)return 'Choose Summary to fit this result in one team message.'
    dispose()
    onClose(message)
    return ''
   }
   if(share){
    notice=''
    const follow=!room.chatRoom&&(!fromChat||chatFixture===result.fixtureId)&&captainFollowUp(result.score,room,owner,!!openPractice&&!free)
    captainSheet=openCaptainShare(client,owner,active,'result',recap,()=>{
     captainSheet=undefined
     focus(postedResult?'[data-posted-result-share]':`[data-result-share="${latest.entries.indexOf(result)}"]`)
    },{roomId:room.id,teamName:room.teamName,leagueName:room.leagueName,flight:room.flight,fixtureId:result.fixtureId,revision},{
     draft:room.chatReady?draft:undefined,
     chatName:room.chatRoom?.name,
     followUp:follow?{label:follow.label,open:()=>{
      captainSheet=undefined
      if(!active()||busy||data!==latest)return
      if(postedResult?.fixtureId!==result.fixtureId||postedResult.revision!==revision)
       postedResult={fixtureId:result.fixtureId,revision,scheduleNext:false,updated:corrected}
      render()
      const panel=dialog.querySelector<HTMLDetailsElement>('.captain-follow-up')
      if(panel){
       panel.open=true
       panel.querySelector('summary')?.focus({preventScroll:true})
       panel.scrollIntoView({block:'start'})
      }
     }}:undefined,
     record:latest.record,
     corrected,
     verify:async()=>{
      const check=await loadResults()
      if(!check.canEdit)return 'Captain access is required to share a recap.'
      const row=check.entries.find(item=>item.fixtureId===result.fixtureId)
      if(check.record?.wins!==latest.record?.wins||check.record?.losses!==latest.record?.losses||check.record?.ties!==latest.record?.ties)
       return 'Team record changed. Reload team results before sharing.'
      return row?.score?.revision===revision&&row.match.opponent===result.match.opponent&&row.match.date===result.match.date
       ?'':'The score changed. Reload team results before sharing.'
     },
    })
    return
   }
   notice=draft(false)
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the latest score. Reload the results.'
  }finally{if(active()){busy=false;render();if(!captainSheet)focus('[role="status"]')}}
 }
 const logMyCourt=async(entry:TeamResultEntry)=>{
  if(!active()||busy||!openPersonal||!myCourtScorecard(room.id,entry))return
  let seed:CalendarScorecardSeed|undefined
  busy=true;postedResult=null;notice='Checking your court result…';render()
  try{
   const latest=await loadResults()
   if(!active())return
   data=latest
   const result=latest.entries.find(item=>item.fixtureId===entry.fixtureId)
   if(!result?.score||result.score.revision!==entry.score?.revision||result.score.myCourt!==entry.score?.myCourt){
    notice='Your court result changed. Review the latest score before opening it.';void refreshSavedScores();return
   }
   seed=myCourtScorecard(room.id,result)
   notice=seed?'':'This court result is unavailable to log.'
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check your court result. Reload the results.'}
  finally{if(active()){busy=false;if(!seed){render();focus('[role="status"]')}}}
  if(seed&&active()){dispose();onClose();openPersonal(seed,{filter,fixtureId:entry.fixtureId})}
 }
 const draftScoreQuestion=async(entry:TeamResultEntry)=>{
  if(!active()||busy||pending||!data||data.canEdit||!myPlayedCourt(entry.score)||!canDraftQuestion)return
  const draftNotice='Finish your current chat draft before asking your captain.'
  if(!canDraftQuestion()){notice=draftNotice;render();focus('[role="status"]');return}
  busy=true;notice='Checking your court result…';render()
  try{
   data=await loadResults()
   if(!active())return
   const result=data.entries.find(item=>item.fixtureId===entry.fixtureId)
   const court=myPlayedCourt(result?.score??null)
   if(data.canEdit){notice='Your team access changed. Review the latest result.';return}
   if(!result?.score||!court||result.score.revision!==entry.score?.revision||result.score.myCourt!==entry.score?.myCourt){
    notice='Your court result changed. Review the latest score before asking your captain.';void refreshSavedScores();return
   }
   if(!canDraftQuestion()){notice=draftNotice;return}
   const message=`${room.teamName} captain: please review Court ${court.number} vs ${resultChatMatchLabel(result.match)}. Posted score: ${court.score} (team first).`
   dispose();onClose(message,'score-question')
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check your court result. Try again.'}
  finally{if(active()){busy=false;render();focus('[role="status"]')}}
 }
 const render=()=>{
  if(!active())return
  const hasPlayedCourt=courts?.some(court=>court.outcome==='played')
  const progress=pausedCourts&&courtProgress(pausedCourts)
  const clearsDetails=!courts&&Boolean(edit?.score?.courtScores?.length||
   pausedCourts?.some(court=>court.score.trim()||court.outcome!=='played'||court.players.some(Boolean)))
  const posted=postedResult&&data?.entries.find(entry=>entry.fixtureId===postedResult!.fixtureId&&entry.score?.revision===postedResult!.revision)
  const wrapUp=posted?.score&&data?.canEdit&&!edit&&!pending&&(!fromChat||posted.fixtureId===chatFixture)?posted:undefined
  const questioned=chatFixture&&data?.entries.find(entry=>entry.fixtureId===chatFixture)
  const questionDraft=question&&questioned&&data?.canEdit&&savedDraft(questioned)
  const currentCourt=question&&questioned&&readTeamCourtScore(questioned.score?.courtScores?.[question.court-1])
  const questionMessage=question?.message?`<details class="team-result-court-list" data-question-message ${questionMessageExpanded?'open':''}><summary>Message details</summary><p class="chat-message-text">${html(question.message)}</p></details>`:''
  const unassigned=wrapUp?unassignedResultCourts(wrapUp.score):0
  const follow=wrapUp?.score&&!room.chatRoom?captainFollowUp(wrapUp.score,room,owner,!!openPractice&&!free):undefined
  const status=`<p role="status" tabindex="-1" data-invite-feedback ${busy&&!data?'class="md-loading"':''}>${html(notice)}</p>`
  const chatStatus=fromChat&&!question&&!wrapUp&&!edit&&!pending&&Boolean(notice)
  dialog.innerHTML=`<header class="team-invite-heading team-results-heading"><span class="team-results-symbol" aria-hidden="true">${websiteUi.icons.tournaments}</span><div><span class="team-results-eyebrow">MATCH DAY</span><h2 tabindex="-1">Team results</h2></div></header>
   <div class="team-results-context"><strong>${html(room.teamName)}</strong><span>${html(teamLeagueLabel(room))}${room.flight?' · '+html(room.flight):''}</span></div>
   ${chatStatus?status:''}
   ${question&&questioned&&!wrapUp?`<section class="team-result-completion" aria-labelledby="question-court-title">
    <h3 id="question-court-title" data-question-heading tabindex="-1">Question about Court ${question.court}</h3>
    <p>Score in the message · <strong>${html(question.score)}</strong></p>
    <p>Current posted score · <strong>${currentCourt?currentCourt.defaulted?teamCourtDefaults[currentCourt.score]:html(currentCourt.score):'No court score posted'}</strong></p>
    ${currentCourt&&currentCourt.score!==question.score?'<p>The current score differs from the message.</p>':''}
    ${questionMessage}
    ${!edit&&!pending?`<div class="team-result-actions">
     ${data?.canEdit&&currentCourt?`<button type="button" class="secondary" data-question-correct ${busy?'disabled':''}>${questionDraft?(currentDraft(questioned)?'Resume saved draft':'Compare scores'):`Edit Court ${question.court}`}</button>`:''}
     ${data?.canEdit&&currentCourt&&!currentCourt.defaulted&&!questionDraft?`<button type="button" class="secondary" data-question-players ${busy?'disabled':''}>Edit who played</button>`:''}
     ${data?.canEdit&&readQuestionReply?`<button type="button" class="secondary" data-question-reply ${busy?'disabled':''}>Reply in chat</button>`:''}
     <button type="button" class="secondary" data-question-result-view ${busy?'disabled':''}>Review team result</button>
    </div>`:''}
   </section>`:''}
   ${wrapUp?`<section class="team-result-completion" aria-labelledby="posted-result-title">
    ${status}<h3 id="posted-result-title">Match wrap-up</h3>
    <p><strong>${wrapUp.score!.won}–${wrapUp.score!.lost} on courts</strong> · ${html(resultChatMatchLabel(wrapUp.match))}</p>
    ${!busy&&follow?follow.markup:''}
    ${captainStandouts(room.teamName,wrapUp)}
    ${unassigned?`<p>${unassigned} played ${unassigned===1?'court needs':'courts need'} players.</p>`:''}
    <div class="team-result-actions">
     <button type="button" class="secondary" data-posted-result-review ${busy?'disabled':''}>Review score</button>
     ${unassigned?`<button type="button" class="secondary" data-posted-result-players ${busy?'disabled':''}>Confirm who played</button>`:''}
     <button type="button" class="secondary" data-posted-result-draft ${busy?'disabled':''}>${postedResult?.updated?'Draft updated result in chat':'Draft result in chat'}</button>
     <button type="button" class="secondary" data-posted-result-share ${busy?'disabled':''}>Share recap</button>
     ${chatFixture===wrapUp.fixtureId&&readQuestionReply?`<button type="button" class="secondary" data-question-reply ${busy?'disabled':''}>Reply in chat</button>`:''}
     ${postedResult?.scheduleNext?`<button type="button" class="secondary" data-schedule-next-match ${busy?'disabled':''}>Schedule next match</button>`:''}
    </div>${chatFixture===wrapUp.fixtureId?questionMessage:''}</section>`:''}
   ${!pending&&edit?`<div class="team-invite-preview">${teamNextMatchHtml(edit.match)}
    ${edit.plannedLineup?plannedLineupHtml(edit.plannedLineup,plannedLineupExpanded):''}</div>`:''}
   ${!pending&&edit&&totalsReview?`<section class="team-result-completion" aria-labelledby="review-totals-title">
     <h3 id="review-totals-title" tabindex="-1">Post ${totalsReview.won}–${totalsReview.lost} as totals only?</h3>
     <p>${edit.score?.courtScores?.length?'This replaces the posted court scores and player assignments with the team tally.':'This discards your individual court scores and player assignments.'} Private name notes stay on this device.</p>
     <div class="team-result-actions">
      <button type="button" class="secondary" data-keep-scores>Keep editing</button>
      <button type="button" data-confirm-totals>Post totals only</button>
     </div>
    </section>`:!pending&&edit?`<form data-result-form>
     <button type="button" class="secondary" data-edit-names ${busy||loadingPlayers?'disabled':''}>Courtside names</button>
     ${courts?`${assigningPlayers?'':`<div class="team-result-filters" role="group" aria-label="Score entry">
      <button type="button" class="secondary" data-score-entry="text" aria-pressed="${!scoreBySet}">Type score</button>
      <button type="button" class="secondary" data-score-entry="sets" aria-pressed="${scoreBySet}">By set</button>
     </div><p>${scoreBySet?'Use Set 3 for a deciding set or match tiebreak.':'Enter your team’s score first in each set. Use completed best-of-three scores like 6-4, 4-6, 10-8.'}</p>`}
      ${hasPlayedCourt?`<p>Assign players so they can find their scores under Your courts.${showPlayers?' Leave player 2 empty for singles.':''}</p>
       ${showPlayers?'':`<button type="button" class="secondary" data-result-players ${loadingPlayers?'disabled':''}>${confirmedPlayers||edit.score?.courtPlayers?'Edit who played':'Confirm who played'}</button>`}`:''}
      ${assigningPlayers?'':`<section class="courtside-tracker" tabindex="-1" aria-label="Running tally">
       <small>Running tally</small><div data-score-tracker>${trackerHtml(courts)}</div></section>`}
      <div class="team-result-court-fields">${courtFields(courts,availablePlayers(),showPlayers,assigningPlayers,scoreBySet,drafts.names(draftKey(edit)))}</div>
      <p data-court-tally tabindex="-1" aria-live="polite">${courtTallyText(courts)}</p>
      <p id="result-player-coverage" aria-live="polite"></p>
      ${assigningPlayers?'':`${courts.length<maxTeamResultCourts?'<button type="button" class="secondary" data-add-result-court>Add another court</button>':''}
      <button type="button" class="secondary" data-result-totals-only>Use totals only</button>`}`:
      `<p>Enter the final court tally from your team’s perspective.</p>
     <label>Courts won<input name="won" type="number" min="0" max="99" step="1" required value="${html(won)}"></label>
     <label>Courts lost<input name="lost" type="number" min="0" max="99" step="1" required value="${html(lost)}"></label>
     ${clearsDetails?'<p>Posting totals clears individual scores and player assignments.</p>':''}
     ${progress?`<button type="button" class="secondary captain-note" data-result-court-mode><small>${progress.won}–${progress.lost} · ${progress.remaining?progress.remaining+' to finish':'All scored'}</small>Resume court scores</button>`:
      '<button type="button" class="secondary" data-result-court-mode>Add court scores</button>'}`}
     <button type="submit" ${loadingPlayers||assigningPlayers&&!showPlayers?'disabled':''}>${assigningPlayers?'Save player assignments':clearsDetails?'Review totals':'Post team score'}</button><button type="button" class="secondary" data-result-cancel>Discard changes</button>
    </form>`:!pending&&data?teamResultsListHtml(owner,data,filter,busy,Boolean(openPersonal),savedDraft,Boolean(canDraftQuestion),hasNotes,free):''}
   ${wrapUp||chatStatus?'':status}
   ${!busy&&pending?`<button type="button" data-result-retry>${assigningPlayers?'Retry player assignments':'Retry same score'}</button>`:''}
   ${!busy&&!edit?'<button type="button" class="secondary" data-result-load>Reload results</button>':''}
   <button type="button" class="secondary" data-result-close ${busy?'disabled':''}>Close</button>`
  dialog.querySelector<HTMLButtonElement>('[data-result-close]')!.onclick=close
  const panel=dialog.querySelector<HTMLDetailsElement>('.captain-follow-up')
  if(panel&&follow&&wrapUp?.score)bindCaptainFollowUp(panel,follow,async(button,praise)=>{
   const current=()=>active()&&panel.isConnected&&!busy&&!captainSheet&&!practiceSheet?.isOpen()
   if(!current())return
   if(praise&&!canDraft())return 'Finish your current chat draft before starting a shout-out.'
   const [latest,team]=await Promise.all([loadResults(),praise?.draft.mentions.length?
    loadTeamRoom(client,owner,current,room):undefined])
   if(!current())return
   const row=latest.entries.find(e=>e.fixtureId===wrapUp.fixtureId)
   if(!latest.canEdit||!row?.score||row.score.revision!==wrapUp.score?.revision){
    data=latest;postedResult=null
    notice=latest.canEdit?'The score changed. Review the latest result.':'Captain access is required for team follow-up.'
    render();focus('[role="status"]',true);return
   }
   if(praise){
    const verified=team?team.room:room
    if(!verified||verified.id!==room.id||!canDraft())return 'Reopen your team to check chat access.'
    const choice=captainFollowUp(row.score,verified,owner,false)?.choices.find(c=>c.number===praise.court)
    const expected=praise.draft.mentions.length?choice?.tagged:{message:choice?.message,mentions:[]}
    if(expected?.message!==praise.draft.message||JSON.stringify(expected.mentions)!==JSON.stringify(praise.draft.mentions))
     return 'The court or team changed. Reopen team results.'
    dispose();onClose(undefined,undefined,undefined,praise.draft)
   }else{
    const focus=follow.pick&&!free&&teamPracticeFocus(follow.pick.key)
    if(!focus||!openPractice)return 'Practice planning is unavailable for this team.'
    button.disabled=false
    practiceSheet=openPractice(button,focus)
    if(!practiceSheet)return 'Reopen your team to check practice access.'
   }
  })
  const bindPerformance=(sample:TeamResults)=>{
   const breakdown=dialog.querySelector<HTMLDetailsElement>('.season-performance')
   if(!breakdown||!sample.canEdit)return
   const selected=data
   const valid=()=>active()&&breakdown.isConnected&&!busy&&!!data?.canEdit&&selected===data
   const planPractice=(trigger:HTMLButtonElement,focus:string)=>{
    if(valid()&&openPractice&&!practiceSheet?.isOpen())practiceSheet=openPractice(trigger,focus)
   }
   const impact=breakdown.querySelector<HTMLElement>('.season-impact')
   if(impact&&openPractice)bindPracticeImpact(impact,client,owner,room,sample,valid,(session,current,done)=>{
    if(current()&&!practiceSheet?.isOpen())practiceSheet=openAttendance(client,owner,room,session,current,done)
   },planPractice)
   const practice=breakdown.querySelector<HTMLButtonElement>('[data-practice-plan]')
   const plan=teamPracticeFocus(practice?.dataset.practicePlan??'')
   if(practice&&plan&&openPractice){
    practice.hidden=false
    practice.onclick=()=>planPractice(practice,plan)
   }
   const tabs=breakdown.querySelectorAll<HTMLButtonElement>('[data-performance-tab]')
   tabs.forEach(tab=>{tab.onclick=()=>{
    for(const other of tabs)other.setAttribute('aria-pressed',String(tab===other))
    for(const panel of breakdown.querySelectorAll<HTMLElement>('[data-performance-panel]'))
     panel.hidden=panel.dataset.performancePanel!==tab.dataset.performanceTab
   }})
   const picker=breakdown.querySelector<HTMLSelectElement>('[data-season-player]')
   // Replacing the breakdown invalidates any in-flight availability check for the old selection.
   const show=(results:TeamResults)=>{
    const key=breakdown.querySelector<HTMLElement>('[data-performance-tab][aria-pressed=true]')?.dataset.performanceTab
    breakdown.outerHTML=performancePanel(results,seasonStats(results),picker?.value)
    bindPerformance(results)
    const next=dialog.querySelector<HTMLDetailsElement>('.season-performance')
    if(!next)return
    next.open=true
    if(key)next.querySelector<HTMLButtonElement>(`[data-performance-tab="${key}"]`)?.click()
    const nextPicker=next.querySelector<HTMLSelectElement>('[data-season-player]')
    if(nextPicker)nextPicker.focus({preventScroll:true})
    else next.querySelector('summary')?.focus()
   }
   if(picker)picker.onchange=()=>{if(valid())show(sample)}
   const more=breakdown.querySelector<HTMLButtonElement>('[data-full-season]')
   if(more)more.onclick=async()=>{
    if(!valid()||more.disabled)return
    more.disabled=true
    more.textContent='Loading earlier results…'
    try{
     const all=await loadFullSeason(client,owner,room,valid,sample)
     if(!valid())return
     show(all)
    }catch{
     if(valid()){
      more.disabled=false
      more.textContent='Retry full season'
      breakdown.querySelector<HTMLElement>('[data-history-error]')!.textContent='Couldn’t verify every scorecard. Showing recent results.'
     }
    }
   }
   const check=breakdown.querySelector<HTMLButtonElement>('[data-check-pair]')
   if(check&&(!room.canScheduleMatch||!openPair))check.closest('.sp-pick')?.remove()
   else if(check&&openPair){
    const panel=breakdown.querySelector<HTMLElement>('[data-suggested-pair]')!
    check.disabled=busy
    check.onclick=async()=>{
     if(!valid()||check.disabled||!data)return
     check.disabled=true
     panel.textContent='Checking the schedule and replies…'
     try{
      const next=await teamNextMatchRequest(client,owner,valid,room)
      if(!valid())return
      if(!next.nextMatch||!next.revision){panel.textContent='Schedule your next match to see available pairs.';return}
      const replies=await teamMatchRepliesRequest(client,owner,valid,room,next.revision)
      if(!valid())return
      if(!replies.lineupRoster){panel.textContent='Captain access is required to check this lineup.';return}
      const stats=seasonStats(sample)
      const plan=suggestPair(stats.pairs,next.revision,replies,opponentHistory(next.nextMatch,stats)?.together,picker?.value)
      if(!plan){
       panel.textContent=unavailablePair(replies,picker?.value)
       return
      }
      panel.innerHTML=pairPreview(plan,replies,next.nextMatch.opponent,next.nextMatch.date)
      const button=panel.querySelector<HTMLButtonElement>('[data-try-pair]')!
      button.onclick=()=>{
       if(!valid()||!button.isConnected)return
       dispose();onClose();openPair(plan)
      }
     }catch{
      if(valid())panel.textContent='Couldn’t verify the lineup. Check the next match again.'
     }finally{if(valid()){
      check.disabled=false
      check.textContent=panel.querySelector('[data-try-pair]')?'Recheck':'Check again'
     }}
    }
   }
  }
  if(data?.canEdit)bindPerformance(data)
  const recap=dialog.querySelector<HTMLButtonElement>('[data-week-recap]')
  if(recap)recap.onclick=async()=>{
   if(!active()||busy||!data||!recap.isConnected)return
   const text=weeklyRecap(data,room.teamName)
   if(!text)return
   recap.disabled=true
   try{await RecapShare.share({title:'Team recap',text})}
   catch{if(active()&&recap.isConnected)dialog.querySelector('[data-recap-status]')!.textContent='Recap not shared.'}
   finally{recap.disabled=false}
  }
  const plannedLineup=dialog.querySelector<HTMLDetailsElement>('[data-planned-lineup]')
  if(plannedLineup)plannedLineup.ontoggle=()=>{if(plannedLineup.isConnected)plannedLineupExpanded=plannedLineup.open}
  const message=dialog.querySelector<HTMLDetailsElement>('[data-question-message]')
  if(message)message.ontoggle=()=>{if(message.isConnected)questionMessageExpanded=message.open}
  dialog.querySelector('[data-question-correct]')?.addEventListener('click',()=>{void reviewQuestionCourt()})
  dialog.querySelector('[data-question-players]')?.addEventListener('click',()=>{void reviewQuestionCourt(true)})
  dialog.querySelector('[data-question-reply]')?.addEventListener('click',()=>{void replyToQuestion()})
  dialog.querySelector('[data-question-result-view]')?.addEventListener('click',()=>{
   if(!active()||busy||!chatFixture)return
   const row=dialog.querySelector<HTMLElement>(`[data-result-fixture="${chatFixture}"]`)
   const scores=row?.querySelector<HTMLDetailsElement>('.team-result-court-list')
   if(scores)scores.open=true
   row?.focus();row?.scrollIntoView({block:'nearest'})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-score-entry]').forEach(button=>{button.onclick=()=>{
   const bySet=button.dataset.scoreEntry==='sets'
   if(bySet===scoreBySet)return
   scoreBySet=bySet
   remember()
   render();focus(`[data-score-entry="${bySet?'sets':'text'}"]`)
  }})
  dialog.querySelector('[data-schedule-next-match]')?.addEventListener('click',()=>{
   if(!active()||busy||!wrapUp||!postedResult?.scheduleNext)return
   dispose();onScheduleNext(wrapUp.match)
  })
  dialog.querySelector('[data-posted-result-review]')?.addEventListener('click',()=>{void reviewPostedResult()})
  dialog.querySelector('[data-posted-result-players]')?.addEventListener('click',()=>{void reviewPostedResult(true)})
  dialog.querySelector('[data-posted-result-draft]')?.addEventListener('click',()=>{if(wrapUp)void draftResult(wrapUp,Boolean(postedResult?.updated))})
  dialog.querySelector('[data-posted-result-share]')?.addEventListener('click',()=>{if(wrapUp)void draftResult(wrapUp,false,true)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-result-share]').forEach(button=>{button.onclick=()=>{
   const entry=data?.entries[Number(button.dataset.resultShare)]
   if(entry)void draftResult(entry,false,true)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-edit-names],[data-result-names]').forEach(button=>{button.onclick=()=>{
   const row=button.dataset.resultNames
   const entry=row===undefined?edit:data?.entries[Number(row)]
   if(!active()||busy||loadingPlayers||captainSheet||!entry||!data?.canEdit||drafts.owner!==owner)return
   const single=button.dataset.nameCourt===undefined?undefined:Number(button.dataset.nameCourt)
   const count=(entry===edit?(courts??pausedCourts)?.length:entry.score?.courtScores?.length)||entry.plannedLineup?.courts.length||1
   captainSheet=openCourtNames(drafts,draftKey(entry),entry.match.opponent+' · '+formatCalendarDay(entry.match.date),
    count,active,()=>{
     captainSheet=undefined
     if(active()){
      render()
      if(single!==undefined){
       if(assigningPlayers)focus(`[data-result-player="${single}:0"]`,true)
       else focusCourt(single,true)
      }else focus(row===undefined?'[data-edit-names]':hasNotes(entry)?`[data-result-names="${row}"]`:`[data-result-edit="${row}"]`)
     }
    },single)
  }})
  dialog.querySelector('[data-result-load]')?.addEventListener('click',()=>{void load()})
  dialog.querySelector('[data-result-retry]')?.addEventListener('click',()=>{if(pending)void save(pending)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-result-filter]').forEach(button=>{button.onclick=()=>{
   const next=button.dataset.resultFilter
   if(busy||(next!=='all'&&next!=='mine')||next===filter)return
   filter=next;chatViewChosen=true;notice='';render()
   const selected=dialog.querySelector<HTMLButtonElement>(`[data-result-filter="${next}"]`)
   if(selected)selected.focus({preventScroll:true})
   else focus()
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-log-court]').forEach(button=>{button.onclick=()=>{
   const entry=data?.entries.find(item=>item.fixtureId===button.dataset.logCourt)
   if(entry)void logMyCourt(entry)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-question-result]').forEach(button=>{button.onclick=()=>{
   const entry=data?.entries[Number(button.dataset.questionResult)]
   if(entry)void draftScoreQuestion(entry)
  }})
  paintScorecardLabels()
  dialog.querySelector('[data-result-cancel]')?.addEventListener('click',()=>{
   if(!edit)return
   const index=data?.entries.indexOf(edit)
   drafts.delete(draftKey(edit))
   void drafts.flush()
   edit=null;notice='';render()
   const selector=`[data-result-edit="${index}"]`
   focus(selector+(assigningPlayers?'[data-result-assign]':':not([data-result-assign])'))
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-result-edit]').forEach(button=>{button.onclick=()=>{
   if(button.isConnected)editResult(Number(button.dataset.resultEdit),button.hasAttribute('data-result-assign'))
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-result-draft]').forEach(button=>{button.onclick=()=>{
   const entry=data?.entries[Number(button.dataset.resultDraft)]
   if(entry)void draftResult(entry)
  }})
  const form=dialog.querySelector<HTMLFormElement>('[data-result-form]')
  if(form&&courts)paintPlayerCoverage(form,courts)
  dialog.querySelector('[data-result-players]')?.addEventListener('click',()=>{void confirmPlayers()})
  const reviewed=totalsReview
  dialog.querySelector('[data-keep-scores]')?.addEventListener('click',()=>{
   if(!active()||!reviewed||reviewed!==totalsReview)return
   totalsReview=null;render();focus('[name="won"]',true)
  })
  dialog.querySelector('[data-confirm-totals]')?.addEventListener('click',()=>{
   if(!reviewed||reviewed!==totalsReview||!active()||busy||!edit||!data?.canEdit||courts||reviewed.fixtureId!==edit.fixtureId)return
   totalsReview=null
   void save(reviewed)
  })
  dialog.querySelector('[data-result-court-mode]')?.addEventListener('click',()=>{
   if(!active()||!form?.isConnected||!edit||busy||courts)return
   const fields=new FormData(form)
   won=String(fields.get('won')??'');lost=String(fields.get('lost')??'')
   courts=pausedCourts??(edit.score?.courtScores?.length?recordedCourts(edit)!:edit.plannedLineup?.courts.map(({players})=>courtDraft('',[],players))??
    Array.from({length:Math.max(1,drafts.names(draftKey(edit)).length)},()=>courtDraft()))
   const resume=pausedCourts?nextOpenCourt(courtProgress(courts).labels,-1):0
   pausedCourts=null
   changed()
   notice='';render();focusCourt(Math.max(0,resume),true)
  })
  dialog.querySelector('[data-result-totals-only]')?.addEventListener('click',()=>{
   if(!active()||!form?.isConnected||!edit||busy||!courts)return
   const tally=courtTally(courts)
   if(tally){won=String(tally.won);lost=String(tally.lost)}
   pausedCourts=courts;courts=null;showPlayers=false;changed();notice='';render();focus('[name="won"]',true)
  })
  dialog.querySelector('[data-add-result-court]')?.addEventListener('click',()=>{
   if(!courts||courts.length>=maxTeamResultCourts)return
   courts.push(courtDraft());changed();notice='';render();focusCourt(courts.length-1,true)
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-remove-result-court]').forEach(button=>{button.onclick=()=>{
   if(!active()||!edit||!courts||courts.length<2||busy||captainSheet)return
   const index=Number(button.dataset.removeResultCourt)
   if(index< courts.length-1&&drafts.names(draftKey(edit)).slice(index,courts.length).some(note=>note.team||note.opponent)&&
    !window.confirm(`Remove court ${index+1}? Later scores move up one court. Private names stay with their original court numbers. Check the names before posting.`))return
   courts.splice(index,1);changed();notice='';render();focusCourt(Math.min(index,courts.length-1),true)
  }})
  dialog.querySelectorAll<HTMLSelectElement>('[data-court-outcome]').forEach(select=>{select.onchange=()=>{
   if(!courts)return
   const index=Number(select.dataset.courtOutcome)
   courts[index].outcome=isTeamCourtDefault(select.value)?select.value:'played'
   changed()
   notice='';render();focus(`[data-court-outcome="${index}"]`)
  }})
  dialog.querySelectorAll<HTMLSelectElement>('[data-result-player]').forEach(select=>{select.onchange=()=>{
   if(!form||!courts)return
   const [index,seat]=select.dataset.resultPlayer!.split(':').map(Number)
   courts[index].players[seat]=select.value
   changed()
   paintPlayerCoverage(form,courts)
  }})
  const tracker=form?.querySelector('[data-score-tracker]')
  tracker?.addEventListener('click',event=>{
   const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-jump-score]'):null
   if(button)focusCourt(Number(button.dataset.jumpScore),true)
  })
  const advance=(index:number)=>{
   if(!courts)return
   const next=nextOpenCourt(courtProgress(courts).labels,index)
   if(next<0)focus('[data-court-tally]',true)
   else if(next===index)focus('.courtside-tracker',true)
   else focusCourt(next,true)
  }
  const steps=dialog.querySelectorAll<HTMLButtonElement>('[data-next-score]')
  steps.forEach(button=>{button.onclick=()=>advance(Number(button.dataset.nextScore))})
  form?.addEventListener('keydown',event=>{
   const input=event.target
   if(event.key!=='Enter'||event.isComposing||!(input instanceof HTMLInputElement)||!courts||
    !input.matches('[data-court-score],[data-court-set]'))return
   event.preventDefault()
   const index=Number(input.dataset.courtScore??input.dataset.courtSet!.split(':')[0])
   if(input.dataset.courtSet&&!readTeamCourtScore(courtValue(courts[index]))){
    const cells=Array.from(form.querySelectorAll<HTMLInputElement>(`[data-court-set^="${index}:"]`))
    const next=cells[cells.indexOf(input)+1]
    if(next){next.focus();return}
   }
   advance(index)
  })
  const updateCourtScore=(index:number,value:string)=>{
   if(!courts)return
   courts[index].score=value
   changed()
   const tally=dialog.querySelector('[data-court-tally]')!
   const text=courtTallyText(courts)
   if(tally.textContent!==text)tally.textContent=text
   if(tracker){
    const {labels}=courtProgress(courts)
    if(tracker.querySelector<HTMLButtonElement>(`[data-jump-score="${index}"]`)?.dataset.state!==labels[index]){
     tracker.innerHTML=trackerHtml(courts)
     steps.forEach((button,i)=>{button.textContent=jumpLabel(labels,i)})
    }
   }
  }
  dialog.querySelectorAll<HTMLInputElement>('[data-court-score]').forEach(input=>{
   input.oninput=()=>updateCourtScore(Number(input.dataset.courtScore),input.value)
  })
  dialog.querySelectorAll<HTMLInputElement>('[data-court-set]').forEach(input=>{input.oninput=()=>{
   if(!courts)return
   const [index,set,side]=input.dataset.courtSet!.split(':').map(Number)
   const pairs=scorePairs(courts[index].score)
   if(!pairs)return
   const value=input.value.replace(/[^0-9]/g,'').slice(0,2)
   if(input.value!==value)input.value=value
   pairs[set][side]=value
   updateCourtScore(index,scoreText(pairs))
  }})
  form?.querySelectorAll<HTMLInputElement>('input[name="won"],input[name="lost"]').forEach(input=>{input.oninput=()=>{
   if(input.name==='won')won=input.value
   else lost=input.value
   changed()
  }})
  form?.addEventListener('submit',event=>{
   event.preventDefault()
   if(!active()||!form.isConnected||!edit||busy||loadingPlayers||assigningPlayers&&!showPlayers)return
   let tally:{won:number;lost:number;courtScores?:string[]}|null
   if(assigningPlayers&&edit.score){
    const {won,lost,courtScores}=edit.score
    tally={won,lost,courtScores}
   }else if(courts)tally=courtTally(courts)
   else{
    const fields=new FormData(event.currentTarget as HTMLFormElement)
    won=String(fields.get('won')??'');lost=String(fields.get('lost')??'')
    tally=won&&lost?{won:Number(won),lost:Number(lost),...(edit.score?.courtScores?.length?{courtScores:[]}: {})}:null
   }
   const courtPlayerIds=courts&&(confirmedPlayers||edit.score?.courtPlayers)?courts.map(court=>
    court.outcome==='played'?court.players.filter(Boolean):[]):undefined
   if(assigningPlayers&&courtPlayerIds?.every((ids,index)=>
    JSON.stringify(ids)===JSON.stringify(edit?.score?.courtPlayers?.[index].map(player=>player.id)??[]))){
    dialog.querySelector('[role="status"]')!.textContent='Update a player assignment before saving.'
    focus('[role="status"]')
    return
   }
   const change=tally&&readTeamResultChange({fixtureId:edit.fixtureId,revision:crypto.randomUUID(),
    expected:edit.score?.revision??null,...tally,...(courtPlayerIds?{courtPlayerIds}:{})})
   if(change&&clearsDetails){
    totalsReview=change;notice='';render();focus('#review-totals-title',true);return
   }
   if(change){void save(change);return}
   dialog.querySelector('[role="status"]')!.textContent=tally&&courtPlayerIds?duplicatePlayerMessage:
    courts?'Enter a completed best-of-three score or choose a default for each court.':'Enter the final number of courts won and lost.'
   focus('[role="status"]')
  })
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
 void load()
 dialog.showModal()
 focus()
 return {isOpen:()=>!disposed,close,dispose}
}
