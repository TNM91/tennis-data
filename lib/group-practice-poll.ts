import { hitOption } from './chat-hit-contract'
import { listedHittingClub } from './hitting-clubs'
import { teamChatMessageId } from './team-chat-cursor'

type Target = { room:string; id:string }
export type PracticePollAction = Target & (
  | { action:'poll_create'; clubId:string; capacity:number; starts:string[] }
  | { action:'poll_vote'; starts:string[] }
  | { action:'poll_post'; choice:string }
  | { action:'poll_cancel' }
)
export type PracticePoll = {
  id:string; court:string; capacity:number; replies:number; voted:boolean
  options:{startsAt:string; count:number; mine:boolean}[]
}

function validCapacity(value:unknown):value is number {
  return typeof value==='number' && Number.isInteger(value) && value>=2 && value<=32
}

export function parsePracticePollAction(row:Record<string,unknown>):PracticePollAction|null {
  const {action,id,room,starts,capacity,clubId}=row
  if(action!=='poll_create'&&action!=='poll_vote'&&action!=='poll_post'&&action!=='poll_cancel')return null
  if(!teamChatMessageId(room)||!teamChatMessageId(id))throw Error('Reopen the group poll.')
  const target={room:room.toLowerCase(),id:id.toLowerCase()}
  const size=Object.keys(row).length
  if(action==='poll_cancel'&&size===3)return {action,...target}
  if(action==='poll_post'&&size===4)return {action,...target,choice:hitOption(row.choice).startsAt}
  if(Array.isArray(starts)&&starts.length<=3){
    const times=starts.map(t=>hitOption(t).startsAt).sort()
    if(new Set(times).size!==times.length)throw Error('Choose different start times.')
    if(action==='poll_vote'&&size===4)return {action,...target,starts:times}
    const club=listedHittingClub(clubId)
    if(action==='poll_create'&&size===6&&times.length>=2&&club&&validCapacity(capacity))
      return {action,...target,starts:times,clubId:club.id,capacity}
  }
  throw Error('Review the practice poll.')
}

export function readPracticePoll(value:unknown):PracticePoll|null {
  if(value===null)return null
  const invalid=()=>Error('Refresh the group to see the latest poll.')
  if(!value||typeof value!=='object')throw invalid()
  const {id,court,capacity,replies,voted,options}=value as Record<string,unknown>
  if(!teamChatMessageId(id)||typeof court!=='string'||!court.trim()||court.length>120||!validCapacity(capacity)||
     typeof replies!=='number'||!Number.isSafeInteger(replies)||replies<0||typeof voted!=='boolean'||(voted&&!replies)||
     !Array.isArray(options)||options.length<1||options.length>3)throw invalid()
  let previous=''
  const times=options.map(slot=>{
    const startsAt=hitOption(slot?.startsAt).startsAt
    const {count,mine}=slot
    if(startsAt<=previous||!Number.isSafeInteger(count)||count<0||count>replies||
      typeof mine!=='boolean'||(mine&&(!voted||!count)))throw invalid()
    previous=startsAt
    return {startsAt,count,mine}
  })
  return {id,court,capacity,replies,voted,options:times}
}
