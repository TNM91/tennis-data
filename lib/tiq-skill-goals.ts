import {isValidCalendarDate} from './calendar-date'
import {tiqSkills,type TiqSkillId} from './tiq-assessment-skills'

export type SkillGoal = {skill:TiqSkillId; target:number; days:string[]}
export type SkillBook = Record<string,SkillGoal>
export const skillMonthEnd=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()
function invalid():never{throw Error('Invalid skill goal history.')}
function object(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))invalid()
 return value as Record<string,unknown>
}

// Copies only contain a drill category, day target and completed dates.
// Never accept a medal claim, player identifier or coach notes.
export function readSkillBook(value:unknown):SkillBook{
 const entries=Object.entries(object(value)).sort(([a],[b])=>a.localeCompare(b))
 if(entries.length>120)invalid()
 const book:SkillBook={}
 for(const [month,row] of entries){
  if(!isValidCalendarDate(month+'-01'))invalid()
  const {skill,target,days,...extra}=object(row)
  const match=tiqSkills.find(s=>s.id===skill)
  const end=skillMonthEnd(month)
  if(!match||Object.keys(extra).length||typeof target!=='number'||!Number.isInteger(target)||target<1||target>end||
     !Array.isArray(days)||days.length>end||new Set(days).size!==days.length||
     days.some(d=>typeof d!=='string'||!d.startsWith(month+'-')||!isValidCalendarDate(d)))invalid()
  book[month]={skill:match.id,target,days:[...days].sort()}
 }
 return book
}
