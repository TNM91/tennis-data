import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {GameFormat} from './tiq-match-focus'
import type {practiceReminder} from './weekly-match-focus'
import {comparisonIntro,comparisonQuestion,matchFocusFields} from './tiq-coach-loop'
import {practiceTarget} from './match-tactics'

type Skill=typeof tiqSkills[number]
type Reminder=NonNullable<ReturnType<typeof practiceReminder>>
export const assignmentQuestion=(skill:Skill,format:GameFormat)=>`Could you assign ${skill.drill.title} for ${format}?`

// Only these opt-in details can leave My Week. Keep notes, names, dates,
// the opponent and match scores out of a request, even for a linked coach.
export function drillRequest(plan:Reminder){
 const {skill,format,revisit}=plan
 const result=plan.step==='play'?plan.result:plan.revisit.last
 const items=[{id:'pattern',label:revisit.reason,text:revisit.reason.replace(/^You flagged your /,'I flagged my ')}]
 if(result){
  const score=result.clean+'/'+result.attempts
  items.push({id:'result',label:'Last drill · '+score,text:'My last drill score was '+score+'.'})
 }
 return {items,draft:(checked:readonly string[])=>[assignmentQuestion(skill,format),
  ...items.filter(item=>checked.includes(item.id)).map(item=>item.text)].join('\n')}
}

// Messages remain editable plain text. Recognize only our exact opening
// line. A message can suggest an editor, never identify the recipient,
// populate private fields or authorize an assignment.
export function requestedDrill(body:string){
 const lines=body.split(/\r?\n/,6)
 const line=lines[0]
 for(const format of ['singles','doubles'] as const){
  const skill=tiqSkills.find(s=>line===assignmentQuestion(s,format))
  if(skill)return {skill,format,followUp:false}
  // A player can also ask for another practice after sharing their
  // comparison. Never derive an assignment target from their message.
  if(lines[1]!==comparisonIntro||lines.at(-1)!==comparisonQuestion||![4,5].includes(lines.length))continue
  const drill=tiqSkills.find(s=>line===s.drill.title+' · '+format)
  if(!drill)continue
  const rows=lines.slice(2,-1)
  if(rows.length===2&&(!rows[0].startsWith('Held up')||!rows[1].startsWith('Needs work')))continue
  if(rows.every(row=>{
   const counts=/^(?:Held up|Needs work) · (?:([0-5]) of ([1-5]) before, )?([0-5]) of ([1-5]) after$/.exec(row)
   return counts&&(!counts[1]||Number(counts[1])<=Number(counts[2]))&&Number(counts[3])<=Number(counts[4])
  }))return {skill:drill,format,followUp:true}
 }
}
export type RequestedDrill=NonNullable<ReturnType<typeof requestedDrill>>

export function requestedDrillFields({skill,format}:RequestedDrill){
 const fields=matchFocusFields(skill.id)!
 return {...fields,title:skill.drill.title+' · '+format,instructions:practiceTarget(skill.id,format,'work')}
}
