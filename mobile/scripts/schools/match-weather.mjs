import {venues} from './schedule-change.mjs'

// A weather break suspends the same dual. Keep its revision, scores and roster.
export function resumePlan(state,venue,count){
 if(!state.paused||!venues.includes(venue)||!Number.isInteger(count)||count<1||count>12)return null
 const locks=new Map(state.locks),waiting=new Set()
 const active=state.lines.filter(l=>l.result==='Pending'&&(locks.has(l.key)||state.waiting?.has(l.key)))
 const used=new Set()
 for(const line of active){
  const court=locks.get(line.key)
  if(court&&court<=count)used.add(court)
  else locks.delete(line.key)
 }
 for(const line of active){
  if(locks.has(line.key))continue
  let court=1
  while(used.has(court))court++
  if(court>count)waiting.add(line.key)
  else{locks.set(line.key,court);used.add(court)}
 }
 return {venue,count,locks,waiting}
}

export function setWeather(state,venue,count){
 if(!state.lines.some(l=>l.result==='Pending'))return false
 if(!state.paused){state.paused=true;return true}
 const next=resumePlan(state,venue,count)
 if(!next)return false
 state.locks.clear()
 next.locks.forEach((court,key)=>state.locks.set(key,court))
 state.spots.clear()
 Object.assign(state,{paused:false,count,venue,waiting:next.waiting})
 return true
}
export function resumeWaiting(state){
 for(const key of state.waiting??[]){
  const spot=state.spots.get(key)
  if(spot?.wave===0){
   state.locks.set(key,spot.court)
   state.waiting.delete(key)
   spot.active=true
  }
 }
}
