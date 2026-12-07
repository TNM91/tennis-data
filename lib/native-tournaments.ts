import type {SupabaseClient} from '@supabase/supabase-js'
import {tournamentInput,type TournamentSnapshot,type TournamentSummary,type TournamentDetail,type TournamentStanding,type TournamentMatch} from './native-tournaments-contract'
import {normalizeTournamentEventDetails,isTournamentEventRegistrationClosed} from './tournament-event-presentation'
import {getTournamentDrawFormatDefinition} from './competition-format-registry'
import {buildTournamentPreview,buildTournamentGroupChampionship,buildRoundRobinStandings} from './tournament-draw'
import {isUsableNativeTournament,nativeTournamentDrawColumns,nativeTournamentSummaryColumns,publishedNativeTournamentId,readTournamentApprovals,tournamentRevisionDigest} from './native-tournament-approvals'
import {includeOwnedSandboxWorkspace,isOwnedSandboxWorkspace} from './native-sandbox-workspaces'
import {readTestflightTournament,testflightTournamentId} from './testflight-tournament'
import {nativeTournamentAlertRehearsalSelection,nativeTournamentRehearsalEventId,readNativeTournamentAlertRehearsal} from './native-tournament-alert-rehearsal'
import type {TiqTournamentRecord,TiqTournamentMatchResult,TiqTournamentMatchSchedule,TiqTournamentMatchPreview,TiqTournamentStanding} from './tiq-tournament-registry'
type Row=Record<string,unknown>
const text=(v:unknown)=>typeof v==='string'?v.trim():''
const signal=()=>AbortSignal.timeout(12000)
const list=(r:{data:unknown;error:unknown},limit:number)=>{if(r.error||!Array.isArray(r.data)||r.data.length>limit)throw Error('Tournaments unavailable');return r.data as Row[]}
function published(r:Row, demoId = '', owner = ''):TournamentSummary{
 if((r.is_public!==true&&r.id!==demoId&&!isUsableNativeTournament(r,owner))||!['open','scheduled','completed'].includes(text(r.status))||!/^[a-zA-Z0-9_-]{1,80}$/.test(text(r.id))||!text(r.name)||text(r.name).length>500||!['players','teams'].includes(text(r.entrant_type))||typeof r.is_event!=='boolean'||!text(r.updated_at))throw Error('Tournament unavailable')
 const details=normalizeTournamentEventDetails(r.event_details),format=text(r.format)
 return {id:text(r.id),parentId:text(r.event_id),isEvent:r.is_event,name:text(r.name),format,formatLabel:getTournamentDrawFormatDefinition(format).id===format?getTournamentDrawFormatDefinition(format).label:'Format to be confirmed',entrantType:r.entrant_type as 'players'|'teams',status:r.status as TournamentSummary['status'],date:text(r.starts_on),location:text(r.location_label).slice(0,500),updatedAt:text(r.updated_at),details,
  registrationClosed:(r.status==='scheduled'&&isUsableNativeTournament(r,owner))||isTournamentEventRegistrationClosed({status:r.status as TiqTournamentRecord['status'],startsOn:text(r.starts_on),eventDetails:details}),
  ...(isOwnedSandboxWorkspace(r,owner)?{testMode:true as const}:{})}
}
function mapStanding(s:TiqTournamentStanding,group=''):TournamentStanding{return {name:s.entrant,group,played:s.played,wins:s.wins,losses:s.losses,gamesWon:s.gamesWon,gamesLost:s.gamesLost,gameDiff:s.gameDiff,winPct:s.winPct}}
export function nativeTournamentDraw(r:Row):Pick<TournamentDetail,'entrants'|'drawNotice'|'matches'|'standings'>{
 const unavailable=(drawNotice:string)=>({entrants:0,drawNotice,matches:[],standings:[]})
 if(!['single_elimination','round_robin','group_playoffs'].includes(text(r.format)))return unavailable('Draw details for this format are not available in the app yet.')
 if(!Array.isArray(r.entrants)||r.entrants.length>64||r.entrants.some(v=>typeof v!=='string'||!v.trim()||v.length>256))return unavailable('This draw exceeds the app’s current display limit. No partial standings are shown.')
 const entrants=r.entrants.map(v=>text(v));if(new Set(entrants).size!==entrants.length||entrants.includes('Bye'))throw Error('Ambiguous tournament entrants')
 const record=(v:unknown):Row=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length>500||JSON.stringify(v).length>250000)throw Error('Incomplete tournament draw');return v as Row}
 let raw:Row,saved:Row;try{raw=record(r.results);saved=record(r.schedule)}catch{return unavailable('This draw cannot be shown completely. Refresh for the latest published details.')}
 const schedule:Record<string,TiqTournamentMatchSchedule>={},results:Record<string,TiqTournamentMatchResult>={}
 for(const [id,v] of Object.entries(saved)){const s=v as Row;if(!s||typeof s!=='object'||Array.isArray(s))continue
  const date=text(s.date),time=text(s.time),court=text(s.court)
  if(id.length>120||court.length>160||date&&!/^\d{4}-\d{2}-\d{2}$/.test(date)||time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))continue
  schedule[id]={date,time,court,updatedAt:''}
 }
 const format=r.format as TiqTournamentRecord['format']
 // Resolve only winners of the current known sides. Old side-bound results cannot advance a changed draw.
 for(let pass=0;pass<8;pass++){
  let added=0;const matches=buildTournamentPreview({format,entrants,results,schedule})
  for(const m of matches){const v=raw[m.id] as Row|undefined;if(results[m.id]||!v||typeof v!=='object'||m.ready===false||!entrants.includes(m.sideA)||!entrants.includes(m.sideB))continue
   const winner=text(v.winner),score=text(v.score)
   if(format==='group_playoffs'&&(v.sideA!==m.sideA||v.sideB!==m.sideB))continue
   if(![m.sideA,m.sideB].includes(winner)||score.length>500||(v.sideA!==undefined||v.sideB!==undefined)&&(v.sideA!==m.sideA||v.sideB!==m.sideB))continue
   const outcome=v.outcome==='walkover'||v.outcome==='retirement'?v.outcome:undefined
   results[m.id]={winner,score,updatedAt:'',sideA:m.sideA,sideB:m.sideB,...(outcome?{outcome}:{})};added++
  }
  if(!added)break
 }
 const source={format,entrants,results,schedule},matches=buildTournamentPreview(source).filter(m=>m.sideA!=='Bye'&&m.sideB!=='Bye')
 if(matches.length>500)return unavailable('This draw exceeds the app’s current display limit. No partial standings are shown.')
 const match=(m:TiqTournamentMatchPreview):TournamentMatch=>({id:m.id,label:m.label,round:m.round,a:m.sideA,b:m.sideB,winner:m.result?.winner||'',score:m.result?.score||'',date:m.schedule?.date||'',time:m.schedule?.time||'',court:m.schedule?.court||'',
  ...(m.ready===false?{ready:false as const}:{}),...(m.result?.outcome?{outcome:m.result.outcome}:{})})
 const standings=format==='round_robin'?buildRoundRobinStandings(source).map(s=>mapStanding(s)):format==='group_playoffs'?buildTournamentGroupChampionship(source).groups.flatMap(g=>g.standings.map(s=>mapStanding(s,g.name))):[]
 return {entrants:entrants.length,drawNotice:'',matches:matches.map(match),standings}
}
/** Caller JWT/RLS only. No entry contacts, private desk state, service role or production writes. */
export async function loadFirstPartyNativeTournaments(db: SupabaseClient, owner: string, input: ReturnType<typeof tournamentInput>) {
  if (nativeTournamentRehearsalEventId(input.selected)) {
    const walkthrough = await readNativeTournamentAlertRehearsal(db, input.selected, input.division, 'walkthrough')
    if (walkthrough) {
      if (walkthrough.viewer !== owner) throw Error('Tournament rehearsal unavailable')
      return rehearsalSnapshot(walkthrough, owner, input, true)
    }
    if (nativeTournamentAlertRehearsalSelection(input.selected, input.division)) {
      const data = await readNativeTournamentAlertRehearsal(db, input.selected, input.division, 'draw')
      return rehearsalSnapshot(data, owner, input, false)
    }
  }
  const approvals = readTournamentApprovals(process.env.TIQ_FIRST_PARTY_TOURNAMENT_APPROVALS)
  return loadNativeTournaments(db, owner, input.query, input.selected, input.division, approvals, true)
}

function rehearsalSnapshot(data: Awaited<ReturnType<typeof readNativeTournamentAlertRehearsal>>,
  owner: string, input: ReturnType<typeof tournamentInput>, walkthrough: boolean): TournamentSnapshot {
  if (!data || data.root?.id !== input.selected || data.root?.is_public !== false || data.root?.is_event !== true ||
      data.root?.event_id !== null || (input.division && data.division?.id !== input.division) || data.division?.is_public !== false ||
      data.division?.is_event !== false || data.division?.event_id !== input.selected) throw Error('Tournament rehearsal unavailable')
  const root = published(data.root, input.selected), division = published(data.division, data.division.id)
  const active = input.division ? division : null
  const draw = active && active.status !== 'open' ? nativeTournamentDraw(data.division) :
    {entrants:0, matches:[], standings:[], drawNotice:active ? 'The organizer will publish the draw after reviewing entries.' : ''}
  return {owner, checkedAt:new Date().toISOString(), ...input, tournaments:[root], more:false,
    detail:{root, divisions:[division], moreDivisions:false, active, ...draw, entryAvailable:walkthrough && !!active}}
}

export async function loadNativeTournaments(db:SupabaseClient,owner:string,query='',selected='',division='',approvals?:ReturnType<typeof readTournamentApprovals>,nativePublication=false):Promise<TournamentSnapshot>{
 const input=tournamentInput(query,selected,division);if(!owner)throw Error('Account required')
 const base:TournamentSnapshot={owner,checkedAt:new Date().toISOString(),...input,tournaments:[],more:false,detail:null}
 const approvedIds = approvals && [...approvals.keys()]
 const demoId = approvals ? testflightTournamentId(owner) : ''
 if (approvals && [selected, division].some(id => id && id !== demoId && !approvals.has(id) &&
     !(nativePublication && publishedNativeTournamentId(id)))) throw Error('Tournament unavailable')

 const isApproved = (row: Row, full = false) => {
  if (!approvals) return true
  if (nativePublication && isUsableNativeTournament(row,owner)) return true
  const approval = approvals.get(text(row.id))
  return !!approval && tournamentRevisionDigest(row) === approval.summary &&
    (!full || tournamentRevisionDigest(row, true) === approval.draw)
 }
 const publicQuery = (full = false, native = false) => {
  const request = db.from('tiq_tournaments').select((full ? nativeTournamentDrawColumns : nativeTournamentSummaryColumns)+',native_purchase_environment,created_by_user_id')
    .neq('status', 'draft')
  if(native)includeOwnedSandboxWorkspace(request,owner);else request.eq('is_public',true)
  if (native) return request.like('id', 'tiq-native-%')
  return approvedIds ? request.in('id', approvedIds) : request
 }
 // Read the whole bounded approval set before truncating so stale revisions cannot hide approved events.
 const listLimit = approvedIds?.length ?? 21
 const approvedList = (result: Parameters<typeof list>[0]) =>
  list(result, listLimit).filter(row => isApproved(row))
 const getDemo = (full = false) => readTestflightTournament(db, owner, full ? nativeTournamentDrawColumns : nativeTournamentSummaryColumns, signal())
 const get=async(id:string,full=false)=>{
  if (id === demoId) {
   const row = await getDemo(full)
   if (!row) throw Error('Tournament unavailable')
   published(row,demoId,owner)
   return row
  }
  const result=await publicQuery(full,nativePublication&&publishedNativeTournamentId(id)).eq('id',id).abortSignal(signal()).maybeSingle()
  const row=result.data as unknown as Row|null
  if(result.error||!row||row.id!==id||!isApproved(row,full))throw Error('Tournament unavailable')
  published(row,'',owner)
  return row
 }
 if(!selected){
  const search = (native = false) => {
   let q=publicQuery(false,native).is('event_id',null)
   if(input.query)q=q.ilike('name','%'+input.query.replace(/[\\%_]/g,'\\$&')+'%')
   return q.order('updated_at',{ascending:false}).order('id').limit(native?21:listLimit).abortSignal(signal()).then(result=>
     native?list(result,21).filter(row=>isUsableNativeTournament(row,owner)):approvedList(result))
  }
  const [reviewed, demo, native] = await Promise.all([
   approvedIds?.length === 0 ? [] as Row[] : search(),
   demoId ? getDemo() : null,
   nativePublication ? search(true) : [],
  ])
  const records = [...new Map([...reviewed, ...native].map(row=>[text(row.id),row])).values()].sort((a,b)=>
    text(b.updated_at).localeCompare(text(a.updated_at)) || text(a.id).localeCompare(text(b.id)))
  if (demo && text(demo.name).toLowerCase().includes(input.query.toLowerCase())) records.unshift(demo)
  const tournaments=records.slice(0,20).map(row=>published(row,demoId,owner))
  if(tournaments.some(t=>t.parentId)||new Set(tournaments.map(t=>t.id)).size!==tournaments.length)throw Error('Ambiguous tournament list')
  return {...base,tournaments,more:records.length>20}
 }
 const rootRow=await get(selected),root=published(rootRow,demoId,owner);if(root.parentId||division&&!root.isEvent)throw Error('Choose a public event')
 const nativeRoot=nativePublication&&publishedNativeTournamentId(root.id)
 const childRows=root.isEvent?await publicQuery(false,nativeRoot).eq('event_id',selected).eq('is_event',false)
   .order('name').order('id').limit(nativeRoot?21:listLimit).abortSignal(signal()):null
 const children=childRows?(nativeRoot?list(childRows,21).filter(row=>isUsableNativeTournament(row,owner)):approvedList(childRows)):[]
 const divisions=children.slice(0,20).map(row=>published(row,'',owner));if(divisions.some(d=>d.parentId!==selected||d.isEvent)||new Set(divisions.map(d=>d.id)).size!==divisions.length)throw Error('Event divisions changed')
 const id=root.isEvent?division:selected,activeRow=id?await get(id,true):null,active=activeRow?published(activeRow,demoId,owner):null
 if(active&&(active.isEvent||active.parentId!==(root.isEvent?selected:'')))throw Error('Division moved to another event')
 const emptyDraw={entrants:0,drawNotice:'',matches:[],standings:[]}
 const details=activeRow ? isUsableNativeTournament(activeRow,owner)&&active?.status==='open'
  ? {...emptyDraw,drawNotice:'The organizer will publish the draw after reviewing entries.'}
  : nativeTournamentDraw(activeRow) : emptyDraw
 if(activeRow&&JSON.stringify(activeRow)!==JSON.stringify(await get(id,true)))throw Error('Draw changed. Refresh.')
 if(JSON.stringify(rootRow)!==JSON.stringify(await get(selected)))throw Error('Event visibility changed. Refresh.')
 return {...base,tournaments:[root],detail:{root,divisions,moreDivisions:children.length>20,active,...details}}
}
