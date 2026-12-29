import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {readScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {listedHittingClub} from '../../lib/hitting-clubs'
import {partnerSkill,type PartnerSession} from '../../lib/partner-practice'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import type {PracticeSession} from '../../lib/practice-completion-contract'
import {decodeDrillCounts} from './drill-progress'
import type {GoalChoice} from './practice-goal'
import {pressurePrefix} from './tiq-development'
import {nextPractice} from './partner-practice-again'
import {timeLabel} from './partner-practice-card'
import {myPartnerDrill} from './weekly-practice-invite'
import {practiceCourtLocation} from './practice-court'
import {html} from './html'

export type PartnerContext={
 session:PartnerSession
 playerId?:string
 onInvited:()=>void
}

// Public instructions only. The draft never inherits a player's notes, result,
// original target, or a free-form court location from the last practice.
const patterns={
 'crosscourt-consistency':{
  control:'Stay on one diagonal. Rally at a steady pace and recover after each ball.',
  pressure:'Stay crosscourt. Take turns varying the depth while your partner holds the diagonal.',
  game:'Start each point with a crosscourt plan. Change direction only on a short ball.'
 },
 'return-depth-lane':{
  control:'Feed a controlled second serve. Return deep through the middle, then recover. Switch after ten returns.',
  pressure:'Vary the serve pace. Keep the same deep return lane and switch roles after ten returns.',
  game:'Call a deep return lane before the serve. Recover for the next ball and switch roles.'
 },
 'volley-ready-split':{
  control:'Feed to one side. Split at contact and keep the first volley compact. Switch after ten feeds.',
  pressure:'Mix forehand and backhand feeds. Split at contact, then volley to the open court. Switch roles.',
  game:'Plan the approach and first volley before each point. Switch who attacks the net.'
 },
 '30-30-pressure-game':{
  control:'Start at 30–30. Take turns serving and call your first two shots before each point.',
  pressure:'Start behind in the game. Call a safe first-ball target and reset after each point.',
  game:'Play the first two balls crosscourt. Return deep, then recover before the next shot.'
 },
 'split-step-rhythm':{
  control:'Feed at a steady pace. Split as the feeder makes contact and volley back. Switch after ten feeds.',
  pressure:'Take turns calling left or right at contact. Split, move and recover before the next cue.',
  game:'Mix feeds to either side. Time the split and keep the first volley compact. Switch roles.'
 }
}
type Pattern=keyof typeof patterns

export function partnerNextDrill(session:PartnerSession,item:PlayerCalendarItem,saved:PracticeSession,goal?:GoalChoice){
 const record=item.practiceCompletion
 if(myPartnerDrill(session,item)!=='completed'||record?.state!=='completed'||record.sessionId!==saved.id||
    record.completedAt!==saved.completedAt||saved.cardId!==session.cardId||!Object.hasOwn(patterns,saved.cardId))return
 const id=saved.cardId as Pattern
 const card=LEVEL_UP_CARDS.find(c=>c.id===id)
 if(!card?.playbook)return
 const counts=decodeDrillCounts(card,saved.note)
 const threshold=id==='split-step-rhythm'?8:7
 const steady=counts?.counts.filter(n=>n!==null&&n>=threshold).length??0
 const full=counts&&counts.recorded===counts.rounds
 const hold=goal==='retry'||goal==='close'
 const ready=!hold&&full&&steady>=2
 const game=ready&&counts.version==='pressure'
 const pattern=patterns[id]
 // Move to a two-player exercise even when the original control version is solo.
 const nextId=game?(id==='30-30-pressure-game'?'return-depth-lane':id==='split-step-rhythm'?'volley-ready-split':'30-30-pressure-game')
  :!ready&&id==='split-step-rhythm'?'volley-ready-split':id
 const drill=LEVEL_UP_CARDS.find(c=>c.id===nextId)
 if(!drill)return
 const cue=game?pattern.game:ready?pattern.pressure:pattern.control
 const pressure=!!ready&&!game
 const focus=readScorecardPractice({cardId:nextId,target:(pressure?pressurePrefix:'')+cue})
 const mode=game?'Change the pattern':pressure?'Add pressure':hold?'Revisit your goal':!full?'Build a baseline':'Build control'
 const why=hold?'You wanted another try at your goal. Keep the feed predictable.':
  !counts?'Count each round separately so you can compare your next session.':
  !full?'You logged '+counts.recorded+' of '+counts.rounds+' rounds. Try the full drill before adding pressure.':
  ready?'You hit '+threshold+'/10 or better in '+steady+' rounds'+(game?' under pressure.':'.'):
  'Aim for '+threshold+'/10 in two rounds before adding pressure.'
 return {title:partnerSkill(nextId).drill.title,minutes:drill.durationMinutes,mode,why,cue,focus}
}
export type PartnerPick=NonNullable<ReturnType<typeof partnerNextDrill>>

export function partnerNextSeed(session:PartnerSession,now=new Date()){
 const {date,time,club}=nextPractice(session,now)
 const venue=listedHittingClub(club)
 return {date,time,location:venue?practiceCourtLocation(venue):''}
}

export function partnerNextHtml(pick:PartnerPick,booked:PlayerCalendarItem|undefined,sent:boolean,canInvite:boolean){
 return `<section class="partner-next" aria-label="Your next partner drill">
  <div class="partner-next-heading"><small>Next together</small><span>${pick.minutes} min</span></div>
  <h3>${html(pick.title)}</h3>
  ${booked?`<p>${html(new Date(booked.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}))} · ${html(timeLabel(booked.time))}</p>
    <p role="status">${sent?'Invitation sent. Check your chat for a reply.':'Saved privately to your calendar.'}</p>
    ${!sent&&canInvite?'<button type="button" data-next-invite aria-haspopup="dialog">Review partner invite</button>':''}`:
    `<p><strong>${html(pick.mode)}</strong> · ${html(pick.why)}</p>
    <p class="partner-next-cue">${html(pick.cue)}</p>
    <button type="button" data-next-plan aria-haspopup="dialog">Plan next practice</button>
    <p>${canInvite?'Save privately, then choose whether to invite your partner.':'Save privately to your calendar.'}</p>`}
 </section>`
}
