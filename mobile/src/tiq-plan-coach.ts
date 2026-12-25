import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {PlanReport} from './tiq-plan-report'

// Build each opt-in line from aggregate fields. The coach never receives a
// report reference, raw practice text or a subscription to later changes.
export function planCoachHighlights(report:PlanReport){
 const items:{id:string;text:string}[]=[]
 const {skill,before,after,changes,rhythm,total,met,scores,records,next}=report
 const focus=changes.find(s=>s.id===skill.id)
 if(focus?.before!==undefined&&focus.after!==undefined){
  items.push({id:'skill',text:`${skill.skill} · Self-rating ${tiqSkillLevels[focus.before]} → ${tiqSkillLevels[focus.after]}`})
 }
 if(before!==null&&after!==null)items.push({id:'tiq',text:`Self-rated TiQ · ${before}/10 → ${after}/10`})
 const weeks=rhythm.filter(w=>w.status!=='future').length
 if(total)items.push({id:'practice',text:`${total} ${total===1?'practice':'practices'} logged · Weekly goal met ${met} of ${weeks} ${weeks===1?'week':'weeks'}`})
 if(scores?.prior&&scores.latest){
  const {clean,attempts}=scores.latest.result
  items.push({id:'drill',text:`${skill.drill.title} · ${scores.prior.result.clean}/${attempts} → ${clean}/${attempts}`})
 }
 for(const row of records){
  const record=(v:typeof row.before)=>v?`${v.wins}W ${v.losses}L`:''
  if(!row.during)continue
  items.push({id:row.format,text:`${row.format==='singles'?'Singles':'Doubles'} · ${row.before?record(row.before)+' before, ':''}${record(row.during)} during the plan`})
 }
 const pace=next.block.sessions/4
 items.push({id:'next',text:`Suggested next drill · ${next.skill.drill.title} · ${pace} ${pace===1?'practice':'practices'} a week`})
 return items
}

export function planCoachDraft(report:PlanReport,checked:readonly string[]){
 const lines=planCoachHighlights(report).filter(row=>checked.includes(row.id)).map(row=>row.text)
 if(!lines.length)return ''
 return [report.early?'My TiQ progress · Early review':'My TiQ progress · Four-week review',...lines,
  'What should I work on next? Could you suggest a practice plan?'].join('\n')
}
