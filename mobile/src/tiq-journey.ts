import type {FormatRating,RatingStep} from '../../lib/tiq-performance'

// Each step is the rounded score after one result. Work in hundredths so
// crossing a half-point line is consistent with what the player can see.
const units=(value:number)=>Math.round(value*100)
const next=(value:number)=>Math.floor(value/50)*50+50
const before=(step:RatingStep)=>units(step.after)-units(step.change)

export function consistentJourney(r:FormatRating,asOf:string){
 return r.history.every((step,i)=>{
  const start=before(step),older=r.history[i+1]
  return step.day<=asOf&&step.court>=1&&step.court<=30&&start>=100&&start<=1000&&
   (i>0||r.value===step.after)&&
   (!older||(older.day<=step.day&&units(older.after)===start))&&
   (step.won?step.change>=0:step.change<=0)
 })
}

export function progressJourney(r:FormatRating){
 if(!r.history.length)return
 // Preserve the API's ordering even for multiple courts on the same date.
 const history=r.history.slice().reverse()
 const current=units(history[history.length-1].after)
 const start=before(history[0])
 const values=history.map(step=>units(step.after))
 const hi=Math.max(...values),lo=Math.min(...values)
 const span=Math.max(100,hi-lo+40)
 const floor=Math.max(100,Math.min(1000-span,Math.floor((hi+lo-span)/2)))
 const largest=Math.max(...history.map(s=>units(s.change)))
 const steps=history.map((step,index)=>{
  const mark=next(before(step))
  return {...step,index,before:before(step)/100,
   crossed:values[index]>=mark?Math.floor(values[index]/50)/2:null,
   bestGain:history.length>1&&largest>0&&units(step.change)===largest,
   x:history.length===1?50:100*index/(history.length-1),y:100*(floor+span-values[index])/span}
 })
 return {steps,net:(current-start)/100,opening:start/100,high:hi/100,
  target:current<1000?next(current)/100:null,ceiling:(floor+span)/100,floor:floor/100}
}
export type Journey=NonNullable<ReturnType<typeof progressJourney>>
