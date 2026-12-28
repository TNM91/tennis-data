import {isValidCalendarDate} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {skillMonthEnd as monthEnd,type SkillGoal as Saved,type SkillBook as Book} from '../../lib/tiq-skill-goals'
import {localCalendarDate} from './calendar-data'
import type {CountedPractice} from './tiq-practice-progress'

type Skill = typeof tiqSkills[number]
export const skillMonthKey=(owner:string)=>'tiq:skill-month:v1:'+owner
const key=skillMonthKey
const dayCount=(n:unknown,max:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=max
export const skillMonthLabel=(month:string)=>new Date(month+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})
export const clearSkillMonths=(owner:string)=>localStorage.removeItem(key(owner))

function readBook(text:string|null,today:string){
 const book:Book={}
 const parsed:unknown=JSON.parse(text??'{}')
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid monthly goals')
 for(const [month,row] of Object.entries(parsed)){
  if(!/^\d{4}-\d\d$/.test(month)||!isValidCalendarDate(month+'-01')||!row||!Array.isArray(row.days))continue
  const skill=tiqSkills.find(s=>s.id===row.skill)
  if(!skill||!dayCount(row.target,monthEnd(month)))continue
  const days=[...new Set<string>(row.days.filter((d:unknown)=>typeof d==='string'&&d.startsWith(month+'-')&&isValidCalendarDate(d)&&d<=today))]
  book[month]={skill:skill.id,target:row.target,days}
 }
 return book
}

export function skillTier(days:number,target:number){
 if(days>=target)return 'Gold'
 if(days>=Math.max(2,Math.ceil(target/2)))return 'Silver'
 return days>0?'Bronze':''
}

// Use the same owner-filtered full rounds as the weekly report. Retain dates
// already counted when they fall outside the training history window.
export function skillMonth(owner:string,practices:readonly CountedPractice[],today=localCalendarDate()){
 const month=today.slice(0,7),end=monthEnd(month)
 let original:string|null,book:Book
 try{
  original=localStorage.getItem(key(owner))
  book=readBook(original,today)
 }catch{return null}
 const saved=book[month]
 const options=tiqSkills.map(skill=>{
  const days=new Set<string>(saved?.skill===skill.id?saved.days:[])
  for(const row of practices){
   if(row.skill.id===skill.id&&row.day.startsWith(month+'-')&&row.day<=today)days.add(row.day)
  }
  const left=end-Number(today.slice(8))+(days.has(today)?0:1)
  const max=days.size+left
  const suggested=days.size+Math.ceil(left/7)
  return {skill,days:[...days].sort(),count:days.size,max,suggested}
 })
 const chosen=options.find(row=>row.skill.id===saved?.skill)
 const goal=chosen&&saved?{...chosen,target:saved.target,tier:skillTier(chosen.count,saved.target)}:undefined
 const past=Object.entries(book).filter(([m,item])=>m<month&&item.days.length)
  .sort(([a],[b])=>b.localeCompare(a)).map(([m,item])=>({month:m,skill:tiqSkills.find(s=>s.id===item.skill)!,
   count:item.days.length,tier:skillTier(item.days.length,item.target)}))
 function write(next:Saved|undefined){
  try{
   // A stale dialog must never replace a newer goal.
   if(localStorage.getItem(key(owner))!==original)return false
   if(next)book[month]=next
   else delete book[month]
   const text=JSON.stringify(book)
   localStorage.setItem(key(owner),text)
   original=text
   return true
  }catch{return false}
 }
 function set(id:Skill['id'],target:number){
  const option=options.find(row=>row.skill.id===id)
  if(!option||goal?.tier==='Gold'||!dayCount(target,option.max)||target<=option.count)return false
  return write({skill:id,target,days:option.days})
 }
 const clear=()=>!!goal&&goal.tier!=='Gold'&&write(undefined)
 let recorded=false
 const record=()=>{
  if(recorded||!goal||!saved||goal.count===saved.days.length)return
  const was=skillTier(saved.days.length,saved.target)
  if(!write({skill:saved.skill,target:saved.target,days:goal.days}))return
  recorded=true
  if(was===goal.tier)return
  return {id:'improvement' as const,tier:goal.tier,name:goal.skill.skill+' · '+skillMonthLabel(month),
   achievement:goal.skill.drill.title+' on '+goal.count+(goal.count===1?' day.':' days.')}
 }
 return {month,today,goal,options,past,set,clear,record}
}
export type SkillMonth=NonNullable<ReturnType<typeof skillMonth>>
