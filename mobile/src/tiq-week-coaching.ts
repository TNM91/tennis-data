import type {DrillPlaybook} from '../../lib/level-up/drill-playbooks'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {shiftCalendarDay} from './calendar-data'
import type {CountedPractice} from './tiq-practice-progress'

// Use the playbook's two-round benchmark on separate days. A retry on
// the same day can't trigger a change of difficulty.
export function weeklyCoaching(skill:TiqSkillId,book:DrillPlaybook,practices:readonly CountedPractice[],today:string){
 const since=shiftCalendarDay(today,-27)
 const recent=practices.filter(p=>p.skill.id===skill&&p.day>=since&&p.day<=today)
  .sort((a,b)=>b.time-a.time)
 const latest=recent[0]
 if(!latest)return {}
 const {version,attempts,counts,clean}=latest.result
 const earlier=recent.find(p=>p.day<latest.day&&p.context===latest.context&&
  p.result.version===version&&p.result.attempts===attempts)
 if(!earlier)return {latest}
 const threshold=skill==='movement'||skill==='rally'?8:7
 const passed=(p:CountedPractice)=>p.result.counts.filter(n=>n!==null&&n>=threshold).length>=2
 const low=[earlier,latest].every(p=>p.result.clean*2<attempts)
 const strong=passed(latest)&&passed(earlier)
 const partnerNeeded=book.players>1||book.versions[1].requiresPartner
 const solo=latest.context==='alone'
 const weak=counts.findIndex((value,i)=>value!==null&&value<threshold&&(earlier.result.counts[i]??threshold)<threshold)
 const history={earlier,latest}
 if(version==='pressure'&&low)return {latest,advice:{...history,kind:'reset' as const,
  title:'Rebuild control',copy:'You made fewer than half your reps in both pressure sessions. Start with a predictable pattern.'}}
 if(version==='control'&&strong&&!(partnerNeeded&&solo))return {latest,advice:{...history,kind:'advance' as const,threshold,
  title:'Try a pressure week',copy:`You hit ${threshold}/10 or better in two rounds on both days. Set a new baseline under pressure.`}}
 if(low)return {latest,advice:{...history,kind:'simplify' as const,
  title:'Simplify the first round',copy:'Start with an easier version. Record a fresh score before raising the target.'}}
 if(strong&&version==='control'&&partnerNeeded&&solo)return {latest,advice:{...history,kind:'hold' as const,needsPartner:true,
  title:'Keep building solo',copy:'You met the round goal twice. The pressure version needs a partner.'}}
 if(weak>=0&&!strong)return {latest,advice:{...history,kind:'hold' as const,round:weak+1,threshold,
  title:`Focus on round ${weak+1}`,copy:`That round was below ${threshold}/10 on both days. Repeat your total with a steadier round ${weak+1}.`}}
 if(earlier.result.clean>clean)return {latest,advice:{...history,kind:'hold' as const,
  title:'Make it repeatable',copy:'Your total dipped. Match your latest score before raising the target.'}}
 return {latest,advice:{...history,kind:'build' as const,title:clean===attempts?'Repeat a perfect session':'Build on your last two sessions',
  copy:clean===attempts?'Hold the same target and setting for all three practices.':'Aim for one more successful rep in the same setting.'}}
}
