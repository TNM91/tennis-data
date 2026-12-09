import {createHash} from 'node:crypto'
import type {SupabaseClient} from '@supabase/supabase-js'
import {entryLeague} from './native-league-entry-contract'
import {assessPlayerEligibility,buildPlayerEligibilityRequirement} from './player-eligibility'
import {decisionDraft,type DecisionEntry,type DecisionReview} from './native-league-decisions-contract'
import {accountClient} from './mobile-account-auth'
import {publicLeague} from './native-competitions'
import {readReviewedRevisions,reviewedRevisionDigest} from './first-party-revisions'
import {nativeLeagueColumns} from './native-league-season'
import {isUsableNativeLeague,nativeLeaguePublicationId,publishedLeagueRegistrationOpen} from './native-league-publication'
import {nativeLeagueEntryRehearsalId,readNativeLeagueEntryRehearsal} from './native-league-entry-rehearsal'
import {includeOwnedSandboxWorkspace} from './native-sandbox-workspaces'
import {readLeagueEntryReadiness,type LeagueEntryReadiness} from './native-league-entry-readiness-contract'
type Row=Record<string,unknown>
const text=(v:unknown)=>typeof v==='string'?v.trim():''
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const timeout=()=>AbortSignal.timeout(12000)
const leagueFields='id,created_by_user_id,league_name,league_format,season_status,flight,notes,updated_at'
const common='id,league_id,entry_status,created_by_user_id,updated_at'
const playerFields='player_name,eligibility_rating,eligibility_rating_source,eligibility_age_division,eligibility_age_division_source,eligibility_mixed_pair_role,eligibility_mixed_pair_role_source,eligibility_status,eligibility_review_note,player_action_required,player_request_note'
async function owned(db:SupabaseClient,owner:string,id:string,firstParty:boolean,signal=timeout()){
 entryLeague(id)
 const approval=firstParty?readReviewedRevisions(process.env.TIQ_FIRST_PARTY_LEAGUE_APPROVALS,'detail').get(id):undefined
 if(!owner||firstParty&&!approval&&!nativeLeaguePublicationId(id))throw Error('League ownership unavailable')
 if(firstParty&&nativeLeagueEntryRehearsalId(id)){
  const rehearsal=await readNativeLeagueEntryRehearsal(db,owner,id)
  if(!rehearsal||rehearsal.created_by_user_id!==owner)throw Error('League ownership unavailable')
  return rehearsal
 }
 const query=db.from('tiq_leagues').select(firstParty?nativeLeagueColumns+',is_public,native_purchase_environment':leagueFields).eq('id',id).eq('created_by_user_id',owner)
 if(firstParty){if(nativeLeaguePublicationId(id))includeOwnedSandboxWorkspace(query,owner);else query.eq('is_public',true);query.eq('season_status','active')}
 const {data,error}=await query.abortSignal(signal).maybeSingle()
 const league=data as Row|null
 if(error||!league||league.id!==id||league.created_by_user_id!==owner||!['team','individual'].includes(text(league.league_format)))throw Error('League ownership unavailable')
 if(firstParty&&!isUsableNativeLeague(league,owner)&&(!approval||approval.summary!==reviewedRevisionDigest(publicLeague(league))))throw Error('League ownership unavailable')
 return league
}
const table=(l:Row)=>l.league_format==='team'?'tiq_team_league_entries':'tiq_player_league_entries'
const decisionOpen=(league:Row,firstParty:boolean)=>firstParty&&nativeLeaguePublicationId(league.id)
 ?publishedLeagueRegistrationOpen(league):['draft','active'].includes(text(league.season_status))
const fields=(l:Row)=>common+','+(l.league_format==='team'?'team_name':playerFields)
function reviewableEntries(db:SupabaseClient,league:Row,firstParty:boolean){
 const query=db.from(table(league)).select(fields(league)).eq('league_id',league.id).eq('entry_status','pending')
 if(!firstParty)return query
 query.not('created_by_user_id','is',null)
 if(league.league_format==='team'){
  return query.or('team_entity_id.is.null,team_entity_id.eq.""').eq('source_league_name','').eq('source_flight','')
 }
 return query.or('player_id.is.null,player_id.eq.""').is('club_membership_id',null)
  .in('eligibility_rating_source',['unknown','self']).in('eligibility_age_division_source',['unknown','self'])
  .in('eligibility_mixed_pair_role_source',['unknown','self'])
}
function project(l:Row,e:Row,owner:string):DecisionEntry{
 const team=l.league_format==='team',rating=e.eligibility_rating===null||e.eligibility_rating===undefined?null:e.eligibility_rating
 if(e.league_id!==l.id||!text(e.id)||!Number.isFinite(Date.parse(text(e.updated_at)))||!['pending','active','rejected','removed'].includes(text(e.entry_status))||rating!==null&&(typeof rating!=='number'||!Number.isFinite(rating)||rating<1||rating>7))throw Error('Entry context unavailable')
 const assessment=assessPlayerEligibility(buildPlayerEligibilityRequirement(text(l.league_name),text(l.flight),text(l.notes)),{rating:rating as number|null,ratingSource:text(e.eligibility_rating_source),ageDivisions:[text(e.eligibility_age_division)],ageDivisionSource:text(e.eligibility_age_division_source),mixedPairRole:text(e.eligibility_mixed_pair_role),mixedPairRoleSource:text(e.eligibility_mixed_pair_role_source)})
 return {id:text(e.id),name:text(e[team?'team_name':'player_name']),status:e.entry_status as DecisionEntry['status'],review:hash({owner,league:l,entry:e}),updatedAt:text(e.updated_at),eligibility:team?'needs_confirmation':assessment.status,detail:team?'Confirm the team and its division before approval. This request does not establish captain status.':assessment.detail,rating:rating as number|null,ratingSource:text(e.eligibility_rating_source)||'unknown',age:text(e.eligibility_age_division),ageSource:text(e.eligibility_age_division_source)||'unknown',division:text(e.eligibility_mixed_pair_role)||'unknown',divisionSource:text(e.eligibility_mixed_pair_role_source)||'unknown',actionRequired:e.player_action_required===true,requestNote:text(e.player_request_note)}
}
/** Exact season creator and caller RLS. Read saved submission evidence, never upgrade self-attestations to verified. */
export async function loadNativeLeagueDecisions(db:SupabaseClient,owner:string,id:string,firstParty=false):Promise<DecisionReview>{
 const l=await owned(db,owner,id,firstParty),r=await reviewableEntries(db,l,firstParty).order('updated_at').order('id').limit(101).abortSignal(timeout())
 const data=r.data as unknown as Row[]|null
 if(r.error||!Array.isArray(data)||data.length>101||data.some(e=>e.league_id!==id||e.entry_status!=='pending'))throw Error('Requests unavailable')
 const latest=await owned(db,owner,id,firstParty);if(JSON.stringify(latest)!==JSON.stringify(l))throw Error('League changed')
 const entries=data.slice(0,100).map(e=>project(l,e,owner));if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('Ambiguous requests')
 return {owner,leagueId:id,leagueName:text(l.league_name),format:l.league_format as DecisionReview['format'],checkedAt:new Date().toISOString(),open:decisionOpen(l,firstParty),entries,more:data.length>100}
}
/** Owner-only, bounded first-party entries. A submitter is a fallback contact, never proof of captain status. */
export async function loadNativeLeagueEntryReadiness(db:SupabaseClient,owner:string,id:string):Promise<LeagueEntryReadiness>{
 const signal=AbortSignal.timeout(8000)
 const league=await owned(db,owner,id,true,signal),team=league.league_format==='team',reviewedLeague=JSON.stringify(league)
 const active=db.from(table(league)).select(common+','+(team?'team_name,team_entity_id,source_league_name,source_flight':'player_name,player_id,club_membership_id,eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source'))
  .eq('league_id',id).eq('entry_status','active')
 if(team)active.or('team_entity_id.is.null,team_entity_id.eq.""').eq('source_league_name','').eq('source_flight','')
 else active.or('player_id.is.null,player_id.eq.""').is('club_membership_id',null).in('eligibility_rating_source',['unknown','self'])
  .in('eligibility_age_division_source',['unknown','self']).in('eligibility_mixed_pair_role_source',['unknown','self'])
 const [pendingResult,activeResult]=await Promise.all([
  reviewableEntries(db,league,true).order('updated_at').order('id').limit(101).abortSignal(signal),
  active.order(team?'team_name':'player_name').order('id').limit(101).abortSignal(signal),
 ])
 const checked=(result:{data:unknown;error:unknown},max:number)=>{
  if(result.error||!Array.isArray(result.data)||result.data.length>max)throw Error('Entry readiness unavailable')
  return result.data as Row[]
 }
 const pending=checked(pendingResult,101),entries=checked(activeResult,101)
 if(pending.some(e=>e.league_id!==id||e.entry_status!=='pending')||entries.some(e=>e.league_id!==id||e.entry_status!=='active')||
  new Set(entries.map(e=>e.id)).size!==entries.length||new Set(pending.map(e=>e.id)).size!==pending.length)throw Error('League entries changed')
 const visible=entries.slice(0,100),key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)throw Error('Entry contacts unavailable')
 const service=accountClient(key)
 const links=team&&visible.length?checked(await service.from('team_profile_links')
  .select('source_record_id,profile_user_id,team_name,league_name,flight,source_type,status,archived_at,team_roles')
  .in('source_record_id',visible.map(e=>text(e.id))).eq('source_type','tiq_entry').eq('league_name',text(league.league_name)).eq('flight',text(league.flight))
  .eq('status','accepted').is('archived_at',null).overlaps('team_roles',['captain','co_captain']).limit(501).abortSignal(signal),500):[]
 const ids=[...new Set([...visible.map(e=>text(e.created_by_user_id)),...links.map(l=>text(l.profile_user_id))].filter(Boolean))]
 // Bound URL size as well as row count; one large IN list can exceed proxy limits.
 const batches=Array.from({length:Math.ceil(ids.length/100)},(_,index)=>ids.slice(index*100,index*100+100))
 const accounts=await Promise.all(batches.map(async batch=>{
  const [profiles,deletions]=await Promise.all([
   service.from('profiles').select('id').in('id',batch).limit(batch.length).abortSignal(signal),
   service.from('account_deletion_requests').select('account_id,status').in('account_id',batch).neq('status','completed').limit(batch.length+1).abortSignal(signal),
  ])
  return {people:checked(profiles,batch.length),removed:checked(deletions,batch.length)}
 }))
 const people=accounts.flatMap(a=>a.people),removed=accounts.flatMap(a=>a.removed)
 if(people.some(p=>!ids.includes(text(p.id)))||removed.some(p=>!ids.includes(text(p.account_id))||p.status==='completed'))throw Error('Entry contacts changed')
 const live=new Set(people.map(p=>text(p.id)).filter(id=>!removed.some(p=>p.account_id===id)))
 if(links.some(l=>!visible.some(e=>e.id===l.source_record_id)||l.source_type!=='tiq_entry'||l.status!=='accepted'||l.archived_at!==null||
  l.league_name!==league.league_name||l.flight!==league.flight||!Array.isArray(l.team_roles)||!l.team_roles.some(role=>role==='captain'||role==='co_captain')))throw Error('Captain links changed')
 const contacts=visible.map(e=>{
  const captain=links.some(l=>l.source_record_id===e.id&&l.team_name===e.team_name&&live.has(text(l.profile_user_id)))
  const entrant=live.has(text(e.created_by_user_id))
  return {id:e.id,name:text(e[team?'team_name':'player_name']),link:captain?'captain':entrant?'entrant':'missing',self:entrant&&e.created_by_user_id===owner}
 })
 if(JSON.stringify(await owned(db,owner,id,true,signal))!==reviewedLeague)throw Error('League changed while checking entries')
 return readLeagueEntryReadiness({format:league.league_format,checkedAt:new Date().toISOString(),pending:Math.min(pending.length,100),morePending:pending.length>100,contacts,moreContacts:entries.length>100},team?'team':'individual')
}
const fail=(status:number,message:string)=>({ok:false as const,status,message})
export async function decideNativeLeagueEntry(db:SupabaseClient,owner:string,body:unknown,firstParty=false){
 let input:ReturnType<typeof decisionDraft>;try{input=decisionDraft(body)}catch{return fail(400,'Check your entry decision.')}
 const l=await owned(db,owner,input.leagueId,firstParty)
 const r=await reviewableEntries(db,l,firstParty).eq('id',input.entryId).abortSignal(timeout()).maybeSingle()
 if(r.error)throw Error('Request unavailable');if(!r.data)return fail(409,'This entry changed. Refresh requests before deciding.')
 const source=r.data as unknown as Row,entry=project(l,source,owner)
 if(entry.status!=='pending'||entry.review!==input.review)return fail(409,'This entry changed. Refresh requests before deciding.')
 if(!decisionOpen(l,firstParty))return fail(409,'This season is closed for entry decisions.')
 if(input.decision==='information'&&(l.league_format!=='individual'||!input.note))return fail(400,'Tell the player what information is missing.')
 if(input.decision==='active'&&(!input.confirmed||entry.eligibility==='ineligible'||entry.actionRequired||entry.eligibility==='needs_confirmation'&&!input.note))return fail(400,'Review and confirm eligibility before approval. Resolve missing information first.')
 const latest=await owned(db,owner,input.leagueId,firstParty);if(JSON.stringify(latest)!==JSON.stringify(l))return fail(409,'League details changed. Refresh requests before deciding.')
 const now=new Date().toISOString(),payload:Row={updated_by_user_id:owner,...(input.decision==='information'?{player_action_required:true,player_request_note:input.note,eligibility_status:'needs_confirmation',eligibility_review_note:input.note}:{entry_status:input.decision,...(l.league_format==='individual'?{player_action_required:false,player_request_note:'',eligibility_status:input.decision==='active'?'verified':entry.eligibility,eligibility_review_note:input.note||entry.detail,eligibility_reviewed_at:now,eligibility_reviewed_by:owner}:{})})}
 // Compare the exact persisted timestamp in the UPDATE itself: a concurrent reply/decision returns no row.
 const saved=firstParty?await saveFirstPartyDecision(owner,l,source,input,payload):
  await db.from(table(l)).update(payload).eq('id',input.entryId).eq('league_id',input.leagueId).eq('entry_status','pending').eq('updated_at',source.updated_at).select(fields(l)).abortSignal(timeout()).maybeSingle()
 if(saved.error)throw Error('Decision outcome unavailable');if(!saved.data)return fail(409,'This entry changed. Refresh requests before deciding.')
 const receipt=project(l,saved.data as unknown as Row,owner)
 if(receipt.id!==entry.id||input.decision==='information'&&(!receipt.actionRequired||receipt.requestNote!==input.note)||input.decision!=='information'&&receipt.status!==input.decision)throw Error('Decision outcome unavailable')
 // App-published league notices are written with the receipt. Keep the
 // existing website notification for older leagues.
 const native=firstParty&&nativeLeaguePublicationId(l.id)
 let notified=native&&(saved.data as unknown as Row).notified===true
 const recipient=text(source.created_by_user_id)
 if(!native&&recipient&&recipient!==owner){try{const n=await db.from('internal_notifications').insert({recipient_profile_id:recipient,actor_user_id:owner,notification_type:'system',title:input.decision==='active'?'League entry approved':input.decision==='information'?'League entry needs information':'League entry update',body:input.decision==='information'?text(l.league_name)+': '+input.note:entry.name+', your request for '+text(l.league_name)+(input.decision==='active'?' was approved.':' was not approved.'),href:'/compete#my-entries'}).abortSignal(timeout());notified=!n.error}catch{/* Saved receipt remains authoritative. */}}
 return {ok:true as const,status:200,owner,leagueId:input.leagueId,receipt,notified}
}

async function saveFirstPartyDecision(owner:string,league:Row,source:Row,input:ReturnType<typeof decisionDraft>,payload:Row){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)throw Error('League decision unavailable')
 return accountClient(key).rpc('native_first_party_league_decision',{
  p_actor:owner,p_league:input.leagueId,p_format:league.league_format,p_league_version:league.updated_at,
  p_entry:input.entryId,p_entry_version:source.updated_at,p_decision:input.decision,
  p_note:payload.player_request_note||payload.eligibility_review_note||'',p_eligibility:payload.eligibility_status||'',
 }).abortSignal(timeout()).retry(false)
}
