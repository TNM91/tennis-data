import type {ScheduleAcknowledgement} from './native-schedule-acknowledgement'
import {lineupRecord} from './native-captain-lineup-contract'
import {nativeTournamentDraw} from './native-tournament-draw'
import {readScheduleChanges,readScheduleSnapshot,sameScheduleDetails,sameScheduleSlot,type ScheduleChange,type ScheduleChanges} from './native-schedule-change-contract'

/** Only this server projection sees private lineage/context data. Never spread raw RPC data into a response. */
export function projectScheduleChanges(value:unknown,current:ScheduleAcknowledgement):ScheduleChanges{
 try{
  const raw=lineupRecord(value)
  if(raw.available!==true||raw.owner!==current.owner||raw.resource!==current.resource||raw.revision!==current.revision||raw.source!==current.source||!Array.isArray(raw.records)||raw.records.length>128||typeof raw.limited!=='boolean')throw Error()
  const contexts=lineupRecord(raw.contexts),cache=new Map<string,string|null>()
  if(Object.keys(contexts).length>256||JSON.stringify(contexts).length>2_000_000)throw Error()
  const match=current.resource.split(':')[1]
  function sides(value:unknown):string|null{
   if(typeof value!=='string'||!/^[a-f0-9]{32}$/.test(value))throw Error()
   if(cache.has(value))return cache.get(value)!
   const context=lineupRecord(contexts[value]),resolved=nativeTournamentDraw({...context,schedule:{}}).matches.find(item=>item.id===match)
   const pair=resolved&&resolved.ready!==false?JSON.stringify([resolved.a,resolved.b]):null
   cache.set(value,pair);return pair
  }
  const expected=current.source==='league'?raw.lineage:JSON.stringify(raw.sides)
  if(typeof expected!=='string'||current.source==='league'&&!/^[a-f0-9]{32}$/.test(expected)||current.source==='tournament'&&(!Array.isArray(raw.sides)||raw.sides.length!==2||raw.sides.some(side=>typeof side!=='string'||!side)))throw Error()
  const entries:ScheduleChange[]=[],anchors=new Map<string,ReturnType<typeof readScheduleSnapshot>>()
  let previous=BigInt('9223372036854775808'),limited=raw.limited,cursor=current.snapshot
  for(const value of raw.records){
   const row=lineupRecord(value)
   if(typeof row.id!=='string'||!/^\d{1,20}$/.test(row.id)||BigInt(row.id)>=previous)throw Error()
   previous=BigInt(row.id)
   const beforeLineage=current.source==='league'?row.beforeLineage:sides(row.beforeContext),afterLineage=current.source==='league'?row.afterLineage:sides(row.afterContext)
   // Stop at reassignment; do not pick up an earlier match that happens to use these names again.
   if(beforeLineage!==expected||afterLineage!==expected)break
   if(row.before===null&&row.after===null)continue // draw/result revision without a schedule move
   const before=readScheduleSnapshot(row.before),after=readScheduleSnapshot(row.after)
   if(!sameScheduleSlot(after,cursor)){if(!entries.length)throw Error();break}
   cursor=before
   if(typeof row.beforeRevision==='string')anchors.set(row.beforeRevision,before)
   if(typeof row.afterRevision==='string')anchors.set(row.afterRevision,after)
   if(sameScheduleDetails(before,after)||sameScheduleSlot(before,after)&&after.status==='completed')continue
   if(entries.length===20){limited=true;break}
   entries.push({id:row.id,changedAt:row.changedAt as string,reason:row.reason as string,before,after})
  }
  const anchor=typeof raw.ackRevision==='string'&&raw.ackRevision!==current.revision?anchors.get(raw.ackRevision):undefined
  const before=anchor??entries[0]?.before
  const comparison=current.snapshot.status!=='completed'&&entries[0]&&before&&!sameScheduleDetails(before,current.snapshot)?{...entries[0],before,after:current.snapshot}:undefined
  const projected={available:true,revision:current.revision,baseline:comparison?anchor?'confirmed':'previous':'none',...(comparison?{comparison}:{}),entries,limited}
  return readScheduleChanges(projected,current.revision,current.snapshot)
 }catch{return {available:false}}
}
