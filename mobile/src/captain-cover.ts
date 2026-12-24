import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamResults} from '../../lib/team-results-contract'
import type {CoverPositions} from './team-day-insights'
import {canImportTeamSeason,type TeamMatchRoom} from './team-room-data'
import {linkedPositions} from './season-prep'
import {hubRequest,rosterRequest} from './shared-season'

export type CoverDetails={history?:TeamResults;positions?:CoverPositions}
export type LoadCover=()=>Promise<CoverDetails>

// Scope the cache to one open match. Keep only the confirmed member-to-format
// mapping, never the contact records, and let failed reads be retried.
export function captainCoverLoader(client:SupabaseClient,owner:string,room:TeamMatchRoom,active:()=>boolean,
 loadHistory:()=>Promise<TeamResults>):LoadCover{
 let positions:Promise<CoverPositions>|undefined
 const readPositions=async()=>{
  const {desk}=await hubRequest(client,owner,active,room,{kind:'desk'})
  if(!desk||!active())throw Error()
  if(!desk.contacts.some(c=>c.memberId))return new Map()
  const roster=await rosterRequest(client,owner,active,room,{kind:'list'})
  return linkedPositions(desk,roster.contacts)
 }
 return async()=>{
  if(!active())return {}
  const details:CoverDetails={}
  const history=loadHistory().then(value=>{details.history=value}).catch(()=>{})
  const roles=canImportTeamSeason(room)?
   (positions??=readPositions().catch(error=>{positions=undefined;throw error}))
    .then(value=>{details.positions=value}).catch(()=>{}):undefined
  // A slow optional lookup must neither block cover nor reshuffle a picker
  // after the captain has started selecting a player.
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
   await Promise.race([Promise.all([history,roles]),new Promise<void>(resolve=>{timer=setTimeout(resolve,1800)})])
   return active()?{...details}:{}
  }finally{clearTimeout(timer)}
 }
}
