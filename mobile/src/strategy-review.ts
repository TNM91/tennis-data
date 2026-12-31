import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'

export type StrategyChange={from?:TiqSkillId;area:TiqSkillId;result:'best'|'work'}

// A switch is context for one answer, never a second vote. Preserve only
// known choices that still agree with the scorecard after an edit.
export function strategyChange(raw:unknown,best:unknown,work:unknown):StrategyChange|undefined{
 if(!raw||typeof raw!=='object'||!('area' in raw)||!('result' in raw))return
 const area=tiqSkills.find(s=>s.id===raw.area)?.id
 const from='from' in raw?raw.from:undefined
 const opener=tiqSkills.find(s=>s.id===from)?.id
 const result=raw.result
 if(!area||from!==opener||best===work||(result!=='best'&&result!=='work'))return
 if(area!==(result==='best'?best:work))return
 return {from:opener,area,result}
}
