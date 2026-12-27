import {getNativeAuthStorage} from '../../lib/native-auth-storage'
import {fixtureId} from '../../lib/team-fixtures-contract'
import type {MatchDay} from '../../lib/team-match-day'
import {maxTeamLineupCourts,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {teamReplyLabels,type TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {courtLabels,lineupNames} from './team-match-lineup'
import {availableLineupReserves} from './team-lineup-publication'

export type Backups=Map<string,string>

// Only remember starter/reserve IDs. The open editor always owns the actual courts.
export function backupStore(owner:string,room:string,revision:string,storage=getNativeAuthStorage()??localStorage){
 const key='tiq:match-backups:v1:'+owner+':'+room
 let snapshot:string|null|undefined
 async function load():Promise<Backups>{
  snapshot=await storage.getItem(key)
  if(!snapshot)return new Map()
  let data
  try{data=JSON.parse(snapshot)}catch{return new Map()}
  if(data?.revision!==revision||!Array.isArray(data.pairs)||data.pairs.length>maxTeamLineupCourts*2)return new Map()
  const used=new Set<string>(),picks:Backups=new Map()
  for(const pair of data.pairs){
   if(!Array.isArray(pair)||pair.length!==2||!pair.every(fixtureId))return new Map()
   for(const id of pair){
    if(used.has(id))return new Map()
    used.add(id)
   }
   picks.set(pair[0],pair[1])
  }
  return picks
 }
 async function save(picks:Backups,current:()=>boolean){
  if(snapshot===undefined||await storage.getItem(key)!==snapshot||!current())return false
  const value=picks.size?JSON.stringify({revision,pairs:[...picks]}):null
  if(value)await storage.setItem(key,value)
  else await storage.removeItem(key)
  snapshot=value
  return true
 }
 return {load,save}
}

// A full republication resets Match Day. Live substitutions have a separate
// acceptance flow that carries forward court scores and other pending requests.
export function matchDayLineupGuard(day:MatchDay){
 if(day.progress.some(c=>c.phase==='playing'||c.phase==='finished'))
  return 'Play has started. Use Match Day for substitutions to keep live scores and court progress.'
 if(day.requests.some(r=>r.pending))return 'Finish the pending substitution in Match Day before changing the lineup.'
 return ''
}

export type WithdrawalSwap={version:string;player:string;reserve:string;stamp:string;withdrawal?:{sharedStamp:string|null}}

// A withdrawal alert identifies a starter, not an invitation to the reserve.
// Check the same open request on entry and again before saving the swap.
export function canReviewWithdrawal(day:MatchDay){
 return day.captain&&!day.draft&&!matchDayLineupGuard(day)&&!day.invitations?.length
}

export function withdrawalDraft(swap:WithdrawalSwap,replies:TeamMatchReplies,day:MatchDay,backups:Backups){
 const {version,player,reserve,stamp}=swap
 const published=replies.sharedLineup,saved=replies.savedLineup
 if(!canReviewWithdrawal(day)||!replies.lineupRoster||published?.version!==version||saved?.version!==version||
    !day.requests.some(r=>r.player===player&&r.stamp===stamp&&!r.pending&&!r.offered)||
    !day.reserves.some(p=>p.id===reserve)||backups.get(player)!==reserve||
    !replies.lineupRoster.some(p=>p.id===player&&p.choice==='out'))return
 const context=backupContext(saved.courts,replies,day)
 if(availableBackups(context,backups).get(player)!==reserve)return
 return applyBackups(saved.courts,context,backups,new Set([player]))
}

export function backupContext(courts:MatchLineupCourt[],replies:TeamMatchReplies,day?:MatchDay){
 const roster=replies.lineupRoster
 if(!roster||replies.sharedLineup&&!day?.captain)throw Error('Captain access required')
 const names=lineupNames(roster),labels=courtLabels(courts)
 const answers=new Map(roster.map(p=>[p.id,p.choice]))
 const assigned=courts.flatMap(c=>c.players).filter(Boolean)
 const duplicate=new Set(assigned).size!==assigned.length
 const held=new Set(day?.invitations?.map(i=>i.reserve))
 const needsChange=new Set(replies.lineupReplies?.filter(r=>r.choice==='needs_change').map(r=>r.profileId))
 const withdrawn=new Set(day?.requests.map(r=>r.player))
 const blocked=(day&&matchDayLineupGuard(day))||
  (day?.invitations?.some(i=>!i.reserve)?'Review open substitute invitations in Match Day before choosing backups.':
   duplicate?'Choose each starter only once in your lineup.':
   !assigned.length?'Pick your starters in the lineup first.':'')
 const bench=availableLineupReserves(courts,roster)
  .filter(p=>!held.has(p.id)&&!withdrawn.has(p.id)&&!needsChange.has(p.id))
  .map(p=>({id:p.id,name:names.get(p.id)!}))
 const rows=courts.flatMap(({players},index)=>players.flatMap((id,slot)=>{
  if(!id)return []
  const choice=answers.get(id)
  const status=choice===undefined?'Off roster':withdrawn.has(id)?'Withdrew':
   choice==='out'?'Out':needsChange.has(id)?'Needs a change':choice?teamReplyLabels[choice]:'Awaiting'
  return [{id,index,slot,label:labels[index],name:names.get(id)??'Former teammate',status,
   urgent:withdrawn.has(id)||choice==='out'||needsChange.has(id),locked:choice===undefined}]
 }))
 rows.sort((a,b)=>Number(b.urgent)-Number(a.urgent))
 return {blocked,bench,rows,lines:courts.map(c=>c.players.map(id=>id?names.get(id)??'Former teammate':'Open spot'))}
}
export type BackupContext=ReturnType<typeof backupContext>

export function availableBackups(context:BackupContext,picks:Backups){
 const remaining=new Set(context.bench.map(p=>p.id))
 const ready:Backups=new Map()
 if(!context.blocked)for(const row of context.rows){
  const pick=picks.get(row.id)
  if(!row.locked&&pick&&remaining.delete(pick))ready.set(row.id,pick)
 }
 return ready
}

export function applyBackups(courts:MatchLineupCourt[],context:BackupContext,picks:Backups,selected:Set<string>){
 const ready=availableBackups(context,picks)
 if(!selected.size||[...selected].some(id=>!ready.has(id)))throw Error('Check your backups again.')
 const next=structuredClone(courts)
 for(const {id,index,slot} of context.rows){
  if(!selected.has(id))continue
  if(next[index].players[slot]!==id)throw Error('The starter changed.')
  next[index].players[slot]=ready.get(id)!
 }
 return next
}
