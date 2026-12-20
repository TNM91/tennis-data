export const goalChoices={met:'Met it',close:'Close',retry:'Not yet'} as const
export type GoalChoice=keyof typeof goalChoices
const valid=(value:unknown):value is GoalChoice=>value==='met'||value==='close'||value==='retry'
const key=(owner:string)=>'tiq:practice-goals:'+owner

export function practiceGoals(owner:string){
 const saved=new Map<string,GoalChoice>()
 try{
  const items=JSON.parse(localStorage.getItem(key(owner))||'[]')
  if(Array.isArray(items))for(const pair of items.slice(-80)){
   if(Array.isArray(pair)&&typeof pair[0]==='string'&&valid(pair[1]))saved.set(pair[0],pair[1])
  }
 }catch{/* Device storage is optional. */}
 return saved
}
export function recordPracticeGoal(owner:string,id:string,choice:string){
 if(!valid(choice))return false
 const saved=practiceGoals(owner)
 const clear=saved.get(id)===choice
 saved.delete(id)
 if(!clear)saved.set(id,choice)
 try{localStorage.setItem(key(owner),JSON.stringify([...saved].slice(-80)));return true}
 catch{return false}
}

export function goalCheckHtml(choice?:GoalChoice){
 return `<div class="goal-check">
  <b>Did you meet your target?</b>
  <div role="group" aria-label="Personal target">
   ${Object.entries(goalChoices).map(([key,label])=>`<button type="button" data-goal-check="${key}" aria-pressed="${choice===key}">${label}</button>`).join('')}
  </div>
  <small role="status">${choice?'Saved on this device. Tap again to clear.':'Private to this device'}</small>
 </div>`
}
