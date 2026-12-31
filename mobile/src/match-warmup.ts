import type {tiqSkills,TiqSkillId} from '../../lib/tiq-assessment-skills'
import {plays} from './match-tactics'
import type {GameFormat} from './tiq-match-focus'

type Skill=typeof tiqSkills[number]
type PickedSkill={value:Skill;days:number}
export type WarmupMatch={label:string;record?:{wins:number;losses:number};keep?:PickedSkill;adjust?:PickedSkill;cue?:string;
 lastChange?:{id:TiqSkillId;helped:boolean;cue?:string}}
type Input={format:GameFormat;skill:Skill;warm:string;first:string;follow?:{label:string;cue:string};reset:string;rival?:WarmupMatch}

const rehearsal:Record<TiqSkillId,Record<GameFormat,string>>={
 serve:{singles:'Hit one first serve and one second serve to each box. Recover for the first ball.',
  doubles:'Call wide, body or T with your partner. Rehearse the serve and the cover if they cross.'},
 return:{singles:'Pick a deep middle target. Split on contact and block a return from each side.',
  doubles:'From your return side, block two low crosscourt. Call who covers the middle.'},
 rally:{singles:'Trade three deep crosscourt balls. Step in when the reply lands short.',
  doubles:'Rally crosscourt past the net player. Move together behind a deep ball.'},
 movement:{singles:'Recover after a wide ball. Split as your opponent makes contact.',
  doubles:'Shift with your partner on a wide ball. Split together before the next shot.'},
 net:{singles:'Follow a deep approach to the net. Split, then aim your first volley deep.',
  doubles:'Call the middle ball with your partner. Close in and volley through the gap.'},
 points:{singles:'Picture 30–30. Name your safest serve and the target for your next shot.',
  doubles:'At 30–30, call a serve target and a stay or poach. Rehearse the coverage.'}
}

// The last step and first point always honor the player's current plan.
// The opponent can inform the middle step without changing that selection.
export function matchWarmup({format,skill,warm,first,follow,reset,rival}:Input){
 const pair=format==='doubles',adjust=rival?.adjust
 const focus=adjust?.value??skill
 const cue=adjust?rival?.cue??plays[focus.id].warm:warm
 const evidence=adjust?adjust.days===1?'From a matchup review':'From '+adjust.days+' match days':'Your match focus'
 return {
  format,opponent:rival?.label,first,reset,
  // Pass only court-ready cues. The timer and the card share the same
  // selection without keeping a scorecard, review, or account reference.
  focus:skill.id,record:rival?.record,lastChange:rival?.lastChange,
  strength:rival?.keep?{name:rival.keep.value.skill,days:rival.keep.days}:undefined,
  adjustment:adjust?{id:adjust.value.id,days:adjust.days,cue:rival?.cue}:undefined,
  follow:follow??(pair?{label:'With your partner',cue:plays[skill.id].pair}:{label:'Next ball',cue:plays[skill.id].next}),
  steps:[
   {title:'Find your rhythm',label:pair?'With your partner':'Easy pace',
    cue:pair?'Trade easy crosscourt balls. Call “mine” or “yours” on the middle ball.':
     'Start inside the service boxes. Rally gently, then move back together.'},
   {title:'Tune up · '+focus.skill,label:evidence,cue},
   {title:'Rehearse · '+skill.skill,label:'First game',cue:rehearsal[skill.id][format]}
  ]
 }
}
export type MatchWarmup=ReturnType<typeof matchWarmup>
export type WarmupMinutes=2|5
export function warmupPhase(minutes:WarmupMinutes,elapsed:number){
 const ends=minutes===5?[60,180,300]:[30,90,120]
 const seconds=Math.max(0,Math.floor(elapsed))
 const index=ends.findIndex(end=>seconds<end)
 return index<0?{index:3,remaining:0,end:ends[2]}:
  {index,remaining:ends[index]-seconds,end:ends[index]}
}
