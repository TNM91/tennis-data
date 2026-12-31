import type {MatchPracticeCue} from './tiq-coach-loop'
import type {PracticeProof} from './tiq-practice-impact'
import {html} from './html'

const shortDay=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

// One observable thing to notice, without a second set of tactics.
export function checkpoint({practice,format}:{practice:Pick<PracticeProof['practice'],'skill'>;format:PracticeProof['format']}){
 switch(practice.skill.id){
  case 'serve':return 'Count how many of your first three serves hit your target.'
  case 'return':return format==='doubles'?'Can you get your returns past the net player?':'Can you land your returns past the service line?'
  case 'rally':return 'Can you keep three crosscourt balls in play?'
  case 'net':return 'Can you keep your first volley low?'
  case 'movement':return 'Are you balanced as your opponent strikes the ball?'
  case 'points':return 'Can you stick to your plan at 30–30?'
 }
}

// Carry only what the player picked in their own match reviews. The
// check-in establishes the comparison window, not a change to TiQ.
export function matchCueHtml(cue:MatchPracticeCue){
 return `<div class="match-carry" role="group" aria-label="After practice">
   <small>After practice · ${html(cue.skill.skill)}</small>
   <strong>${html(cue.summary)}</strong>
   <div class="carry-tally"><span><b>${html(cue.before)}</b>Before</span><i aria-hidden="true">→</i><span><b>${html(cue.after)}</b>After</span></div>
   <p>${html(cue.format==='singles'?'Singles':'Doubles')} reviews where you chose “${cue.metric==='held'?'Held up':'Needs work'}” for this skill.</p>
   <div class="carry-check"><b>What to watch</b> ${html(checkpoint({practice:cue,format:cue.format}))}</div>
  </div>`
}

// Never include opponents, scorecard notes or the score in a match preview.
export function practiceProofHtml(proof:PracticeProof,canReview=false,hasCourtCue=false){
 const {practice,day,prior,answer,reviewCard}=proof
 const {skill,result}=practice
 const verdict=answer==='Held up'||answer==='Needs work'||answer==='Mixed'?answer:undefined
 const compare=verdict&&prior&&prior!==verdict
 const pending=canReview&&reviewCard
 const note=pending?'':day?`${shortDay(day)} match · <b>${verdict??'Not rated'}</b>`:hasCourtCue?'':checkpoint(proof)
 return `<div class="prep-history drill-transfer" role="group" aria-label="From practice to match">
  <div class="drill-transfer-name">${html(skill.drill.title)}</div>
  ${compare?`<div>Before practice · <b>${prior}</b></div>`:''}
  <div>${shortDay(practice.day)} drill · <b>${result.clean}/${result.attempts}</b></div>
  ${note?`<div${verdict==='Held up'?' class="drill-held"':''}>${note}</div>`:''}
  ${pending?`<button class="secondary" type="button" data-practice-review>Review ${shortDay(reviewCard.match_date)} match</button>`:''}
 </div>`
}
