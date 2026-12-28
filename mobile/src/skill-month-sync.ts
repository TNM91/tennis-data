import type {SupabaseClient} from '@supabase/supabase-js'
import type {ProgressCopy} from '../../lib/tiq-private-progress'
import {readSkillBook,type SkillBook,type SkillGoal} from '../../lib/tiq-skill-goals'
import type {CoachSend} from './coach-workspace-data'
import {localCalendarDate} from './calendar-data'
import {skillMonthKey} from './skill-month'
import type {CountedPractice} from './tiq-practice-progress'
import {accountSkillGoals,ProgressChanged} from './tiq-private-sync'

export class SkillCalendarChanged extends Error {}
export type GoalSource='device'|'account'
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
export function previewSkillGoals(owner:string,copy:ProgressCopy<SkillBook>|null,today=localCalendarDate(),practices:readonly CountedPractice[]=[]){
 const key=skillMonthKey(owner),before=localStorage.getItem(key)
 // Read strictly for sync. A corrupt local store must not look like a removal.
 const device=readSkillBook(JSON.parse(before??'{}')),account=copy?.items??{}
 const changes:{month:string;result:SkillGoal;source:GoalSource|'both'}[]=[]
 const conflicts:{month:string;device:SkillGoal;account:SkillGoal}[]=[]
 const merged:SkillBook={}
 const months=[...new Set([...Object.keys(device),...Object.keys(account)])].sort().reverse()
 for(const month of months){
  const here=device[month],there=account[month]
  if(month>today.slice(0,7)||[here,there].some(g=>g?.days.some(day=>day>today)))throw new SkillCalendarChanged()
  if(!here||!there){
   merged[month]=here??there
   if(!here&&month===today.slice(0,7)){
    const days=practices.filter(p=>p.skill.id===there.skill&&p.day.startsWith(month+'-')&&p.day<=today).map(p=>p.day)
    merged[month]={...there,days:[...new Set([...there.days,...days])].sort()}
   }
   changes.push({month,result:merged[month],source:here?'device':'account'})
   continue
  }
  // A changed target for the same drill still preserves every completed day.
  const same=here.skill===there.skill
  const combined=same?[...new Set([...here.days,...there.days])].sort():[]
  if(!same||here.target!==there.target){
   conflicts.push({month,device:same?{...here,days:combined}:here,account:same?{...there,days:combined}:there})
   continue
  }
  merged[month]={...here,days:combined}
  if(!equal(here,there))changes.push({month,result:merged[month],source:'both'})
 }
 function resolve(choices:Map<string,GoalSource>){
  const result={...merged}
  for(const conflict of conflicts){
   const choice=choices.get(conflict.month)
   if(choice!=='device'&&choice!=='account')return null
   result[conflict.month]=conflict[choice]
  }
  return readSkillBook(result)
 }
 return {owner,key,before,today,copy,months,changes,conflicts,resolve}
}
export type SkillPreview=ReturnType<typeof previewSkillGoals>
export async function confirmSkillGoals(client:SupabaseClient,active:()=>boolean,preview:SkillPreview,
 choices:Map<string,GoalSource>|'remove',send?:CoachSend){
 const {owner,key,before,today,copy}=preview
 const current=()=>active()&&localCalendarDate()===today&&localStorage.getItem(key)===before
 if(!current())throw new ProgressChanged()
 if(choices==='remove'){
  if(!copy)throw new ProgressChanged()
  await accountSkillGoals(client,owner,current,{kind:'remove',expected:copy.revision},send)
  return
 }
 const items=preview.resolve(choices)
 if(!items||!Object.keys(items).length)throw new ProgressChanged()
 const save=!equal(copy?.items,items)
 const result=await accountSkillGoals(client,owner,current,save?
  {kind:'save',expected:copy?.revision??null,items}:undefined,send)
 if(!current()||!result||(!save&&result.revision!==copy?.revision)||!equal(result.items,items))throw new ProgressChanged()
 localStorage.setItem(key,JSON.stringify(items))
}
