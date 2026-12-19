import {monthlyMilestones} from './player-performance'
import {medalHtml} from './practice-awards'
import {localCalendarDate} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import type {loadPersonalMatches} from './personal-match-data'

export function playerMedals(owner:string,now:Date,history:TrainingSession[],log:Awaited<ReturnType<typeof loadPersonalMatches>>){
 const today=localCalendarDate(now),month=today.slice(0,7)
 const dates=history.filter(s=>s.playerUserId===owner&&Date.parse(s.completedAt)<=now.getTime())
  .map(s=>({day:localCalendarDate(new Date(s.completedAt)),seconds:s.elapsedSeconds}))
 const cutoff=[history.length>=80?dates.map(d=>d.day).sort()[0]??today:'',log.more?log.matches.at(-1)?.match_date??today:''].sort()[1]
 const items=monthlyMilestones(dates,log.matches,today,cutoff)
 const key='tiq:monthly-medals:'+owner
 const saved=new Set<string>()
 let available=true
 try{
  const values=JSON.parse(localStorage.getItem(key)??'[]')
  if(Array.isArray(values))for(const value of values)
   if(typeof value==='string'&&/^\d{4}-(0[1-9]|1[012]):(consistency|improvement|performance)$/.test(value))saved.add(value)
 }catch{available=false}
 const before=saved.size
 const medals=items.map(item=>{
  const id=month+':'+item.id
  const unlocked=item.target>0&&item.count>=item.target&&!saved.has(id)
  if(unlocked)saved.add(id)
  return {...item,unlocked,earned:saved.has(id),total:[...saved].filter(v=>v.endsWith(':'+item.id)).length}
 })
 if(available&&saved.size!==before)try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{available=false}
 return {medals,available,limited:cutoff>=month+'-01'}
}

export function medalCelebration(result:ReturnType<typeof playerMedals>){
 const newMedals=result.medals.filter(m=>m.unlocked)
 if(!newMedals.length||!result.available)return ''
 return `<div class="medal-moment" role="status">
  ${medalHtml({id:newMedals[0].id,tier:'Gold'})}
  <div><small>${newMedals.length===1?'Medal unlocked':newMedals.length+' medals unlocked'}</small>
  <strong>${newMedals.map(m=>m.name).join(' · ')}</strong></div>
 </div>`
}

export function personalMedalsHtml(result:ReturnType<typeof playerMedals>,now:Date){
 const {medals,available,limited}=result
 return medalCelebration(result)+'<small>'+now.toLocaleDateString('en-US',{month:'long',year:'numeric'})+' · Private · '+(available?'On this device':'Couldn’t save on this device')+'</small>'+
  medals.map(m=>`<article data-earned="${m.earned}">
   ${medalHtml({id:m.id,tier:m.earned?'Gold':''})}
   <div><b>${m.name}</b><small>${m.earned?'Earned this month':m.target?m.count+' of '+m.target:'No baseline yet'}${m.total>Number(m.earned)?' · '+m.total+'× earned':''}</small></div>
   <p>${m.detail}</p>
   ${!m.earned&&m.target?`<progress value="${m.count}" max="${m.target}" aria-label="${m.name} progress"></progress>`:''}
  </article>`).join('')+(limited?'<small>Only recent results are counted.</small>':'')
}
