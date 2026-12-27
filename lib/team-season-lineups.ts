import {fixtureId,readReviewedNextMatch,type ReviewedNextMatch} from './team-fixtures-contract'
import {maxTeamLineupCourts,type MatchLineupCourt} from './team-match-lineup-contract'

export const seasonLineupsHeader='X-TenAceIQ-Season-Lineups'
export type ShareSeasonLineup={id:string;match:ReviewedNextMatch;courts:MatchLineupCourt[]}&(
 {kind:'sync-lineup';expected:string|null}|{kind:'approve-lineup';expected:string}
)
export type SharedSeasonLineup={
 id:string;version:string;author:string;courts:MatchLineupCourt[];approvedBy?:string;mayApprove?:boolean
}

// Drafts can have open spots. Duplicate picks and interleaved formats aren't valid.
export function validSeasonCourts(value:unknown):value is MatchLineupCourt[]{
 if(!Array.isArray(value)||!value.length||value.length>maxTeamLineupCourts)return false
 const used=new Set<string>()
 let doubles=false
 for(const court of value){
  if(!court||Object.keys(court).length!==2||!Array.isArray(court.players))return false
  if(court.format==='doubles')doubles=true
  else if(court.format!=='singles'||doubles)return false
  if(court.players.length!==(court.format==='singles'?1:2))return false
  for(const id of court.players){
   if(id==='')continue
   if(!fixtureId(id)||used.has(id))return false
   used.add(id)
  }
 }
 return true
}

export function readSeasonShare(raw:Record<string,unknown>):ShareSeasonLineup|null{
 const {id,expected,courts}=raw
 const match=readReviewedNextMatch(raw.match)
 if(Object.keys(raw).length!==5||!fixtureId(id)||!match||
   expected!==null&&!fixtureId(expected)||!validSeasonCourts(courts)||!courts.some(c=>c.players.some(Boolean)))return null
 if(raw.kind==='approve-lineup'&&expected&&courts.every(c=>c.players.every(Boolean)))
  return {kind:'approve-lineup',id,match,expected,courts}
 return raw.kind==='sync-lineup'?{kind:'sync-lineup',id,match,expected,courts}:null
}

export function readSharedLineups(raw:unknown,dates:Set<string>,members:Set<string>):SharedSeasonLineup[]{
 const error=Error('Could not verify shared lineups.')
 if(!Array.isArray(raw)||raw.length>52)throw error
 const seen=new Set<string>()
 return raw.map(row=>{
  if(!row||!fixtureId(row.id)||!dates.has(row.id)||seen.has(row.id)||!fixtureId(row.version)||
    !fixtureId(row.author)||!validSeasonCourts(row.courts))throw error
  seen.add(row.id)
  const courts=row.courts.map(({format,players}:MatchLineupCourt)=>({format,players:players.map(id=>members.has(id)?id:'')}))
  if(row.approvedBy!=null&&(!fixtureId(row.approvedBy)||row.approvedBy===row.author))throw error
  const complete=courts.every((court:MatchLineupCourt)=>court.players.every(Boolean))
  const approvedBy=complete&&members.has(row.approvedBy)?row.approvedBy:undefined
  return {id:row.id,version:row.version,author:row.author,courts,approvedBy,mayApprove:complete&&!approvedBy&&row.mayApprove===true}
 })
}
