import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {alternatives,plays} from './match-tactics'
import type {MatchWarmup} from './match-warmup'

export const planSkills:Record<TiqSkillId,string>={
 serve:'Serve',return:'Return',rally:'Rallies',movement:'Footwork',net:'Net play',points:'Big points'
}
const checkpoints:Record<TiqSkillId,string>={
 serve:'Did the return leave you time to set up your next shot?',
 return:'Did the server have to hit the next ball from behind the baseline?',
 rally:'Did you get a shorter reply before changing direction?',
 movement:'Were you balanced when the other player made contact?',
 net:'Did you get your first volley deep enough to close in?',
 points:'Did you stick to your target when the score got tight?'
}

// Choosing an adjustment is temporary. Only a cue for the selected skill
// from this matchup can take precedence over the format-specific alternative.
export function changeover(plan:MatchWarmup,id:TiqSkillId=plan.lastChange?.id??plan.adjustment?.id??plan.focus){
 const change=plan.lastChange?.id===id?plan.lastChange:undefined
 const match=plan.adjustment?.id===id?plan.adjustment:undefined
 const pair=plan.format==='doubles'
 return {
  id,
  source:change?(change.helped?'Helped last time':'Work on this again'):match?(match.days>1?'From '+match.days+' match days':'From a matchup review'):id===plan.focus?'Your match focus':'Try this change',
  cue:change?(change.cue??(change.helped?plays[id][plan.format]:alternatives[id][plan.format])):match?.cue??alternatives[id][plan.format],
  check:pair?plays[id].pair:checkpoints[id]
 }
}
