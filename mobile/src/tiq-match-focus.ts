import {isValidCalendarDate} from '../../lib/calendar-date'
import {matchFocusKey as storageKey,takeawayKey} from './tiq-progress-keys'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'

export type GameFormat='singles'|'doubles'
const takeawaySkills:Record<string,TiqSkillId>={
 'serve-target-ladder':'serve','return-depth-lane':'return','crosscourt-consistency':'rally','doubles-return-first-move':'return'
}
export function takeawaySkill(id:string|null|undefined,format:GameFormat){
 if(!id||!Object.hasOwn(takeawaySkills,id)||id==='doubles-return-first-move'&&format!=='doubles')return
 return takeawaySkills[id]
}
export function readTakeaway(owner:string,id:string){
 try{return localStorage.getItem(takeawayKey(owner,id))}catch{return null}
}
type Selection={day:string;format:GameFormat;skill:TiqSkillId}
export const clearMatchFocus=(owner:string)=>localStorage.removeItem(storageKey(owner))
const validSkill=(id:unknown)=>tiqSkills.find(s=>s.id===id)
function selections(owner:string):Selection[]{
 const raw=JSON.parse(localStorage.getItem(storageKey(owner))??'[]')
 if(!Array.isArray(raw))return []
 return raw.slice(-14).filter(s=>s&&typeof s.day==='string'&&isValidCalendarDate(s.day)&&
  (s.format==='singles'||s.format==='doubles')&&validSkill(s.skill))
  .map(({day,format,skill})=>({day,format,skill}))
}
export function readMatchFocus(owner:string,day:string,format:GameFormat){
 try{return validSkill(selections(owner).find(s=>s.day===day&&s.format===format)?.skill)}
 catch{return undefined}
}
// A day and format provide a prompt, never an inferred scorecard link.
export function saveMatchFocus(owner:string,day:string,format:GameFormat,skill:TiqSkillId|null){
 if(!owner||!isValidCalendarDate(day)||!['singles','doubles'].includes(format)||skill&&!validSkill(skill))return false
 try{
  const rows=selections(owner).filter(s=>s.day!==day||s.format!==format)
  if(skill)rows.push({day,format,skill})
  if(rows.length)localStorage.setItem(storageKey(owner),JSON.stringify(rows.slice(-14)))
  else localStorage.removeItem(storageKey(owner))
  return true
 }catch{return false}
}
