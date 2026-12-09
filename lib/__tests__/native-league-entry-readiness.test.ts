import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadNativeLeagueEntryReadiness} from '../native-league-decisions'
import {readLeagueEntryReadiness,missingLeagueEntryContacts} from '../native-league-entry-readiness-contract'
import {readCompetitionSnapshot} from '../native-competitions-contract'
import {competitionSnapshot,competitionDetail,competitionOwner} from '../../tests/fixtures/competitions-data'
import {leagueEntryContactsHtml,leagueContactSetupText} from '../../mobile/src/league-entry-contacts-view'

const {account}=vi.hoisted(()=>({account:vi.fn()}))
vi.mock('../mobile-account-auth',()=>({accountClient:account}))
const id=(n:number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const leagueId='tiq-native-league-'+id(99),owner=id(98)
type Row=Record<string,unknown>
function fixture(){
 const league={id:leagueId,created_by_user_id:owner,league_name:'City League',league_format:'team',season_status:'active',is_public:true,flight:'Open',updated_at:'2026-12-09T12:00:00Z'}
 const entry=(n:number,status='active'):Row=>({id:id(n),league_id:leagueId,entry_status:status,team_name:'Team '+n,created_by_user_id:id(n+100),updated_at:league.updated_at,team_entity_id:'',source_league_name:'',source_flight:''})
 const tables:Record<string,Row[]>={tiq_leagues:[league],tiq_team_league_entries:[entry(1),entry(2),entry(3),entry(4,'pending')],tiq_player_league_entries:[],
  team_profile_links:[{source_record_id:id(1),profile_user_id:id(201),team_name:'Team 1',league_name:league.league_name,flight:'Open',source_type:'tiq_entry',status:'accepted',archived_at:null,team_roles:['co_captain']}],
  profiles:[{id:id(201)},{id:id(102)}],account_deletion_requests:[]}
 const calls:{table:string;ops:unknown[][]}[]=[],errors=new Set<string>();let leagueReads=0,race=false
 const db={from(table:string){const ops:unknown[][]=[],filters:((r:Row)=>boolean)[]=[];calls.push({table,ops});let limit=Infinity
  const result=()=>{if(table==='tiq_leagues'&&++leagueReads>1&&race)league.updated_at='2026-12-09T12:01:00Z';return {data:errors.has(table)?null:tables[table].filter(r=>filters.every(f=>f(r))).slice(0,limit),error:errors.has(table)?{code:'denied'}:null}}
  const q={select(...v:unknown[]){ops.push(['select',...v]);return q},eq(k:string,v:unknown){ops.push(['eq',k,v]);filters.push(r=>r[k]===v);return q},neq(k:string,v:unknown){filters.push(r=>r[k]!==v);return q},is(k:string,v:unknown){filters.push(r=>r[k]===v||v===null&&r[k]===undefined);return q},not(k:string,_op:string,v:unknown){filters.push(r=>r[k]!==v);return q},in(k:string,v:unknown[]){ops.push(['in',k,v]);filters.push(r=>v.includes(r[k]));return q},or(v:string){ops.push(['or',v]);if(v.includes('is_public.eq.true'))filters.push(r=>r.is_public===true);else{const k=v.split('.')[0];filters.push(r=>r[k]==null||r[k]==='')}return q},overlaps(k:string,v:unknown[]){filters.push(r=>Array.isArray(r[k])&&(r[k] as unknown[]).some(x=>v.includes(x)));return q},order(){return q},limit(n:number){limit=n;ops.push(['limit',n]);return q},abortSignal(){return q},async maybeSingle(){const r=result();return {...r,data:r.data?.[0]??null}},then(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown){return Promise.resolve().then(result).then(resolve,reject)}};return q
 }} as unknown as SupabaseClient
 account.mockReturnValue(db)
 return {db,tables,calls,errors,entry,league,race:()=>{race=true}}
}
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-only')})
afterEach(()=>vi.unstubAllEnvs())
it('keeps pending approval, confirmed captain, fallback entrant and missing contact separate without exposing account IDs',async()=>{
 const f=fixture(),r=await loadNativeLeagueEntryReadiness(f.db,owner,leagueId)
 expect(r).toMatchObject({pending:1,morePending:false,moreContacts:false,contacts:[{id:id(1),link:'captain'},{id:id(2),link:'entrant'},{id:id(3),link:'missing'}]})
 expect(missingLeagueEntryContacts(r).map(c=>c.id)).toEqual([id(2),id(3)])
 expect(JSON.stringify(r)).not.toContain(id(201));expect(JSON.stringify(r)).not.toContain('profile_user_id')
 expect(f.calls.filter(c=>c.table.includes('entries')).every(c=>c.ops.some(o=>o[0]==='limit'&&o[1]===101))).toBe(true)
})
it('rejects nonowners before accessing service credentials or contact tables',async()=>{
 const f=fixture();await expect(loadNativeLeagueEntryReadiness(f.db,id(97),leagueId)).rejects.toThrow('ownership')
 expect(account).not.toHaveBeenCalled();expect(f.calls.map(c=>c.table)).toEqual(['tiq_leagues'])
})
it.each(['wrong-entry','wrong-team','wrong-season','pending','archived','deleted'])('does not count a %s captain link',async kind=>{
 const f=fixture(),link=f.tables.team_profile_links[0]
 if(kind==='wrong-entry')link.source_record_id=id(92)
 if(kind==='wrong-team')link.team_name='Other Team'
 if(kind==='wrong-season')link.flight='Another flight'
 if(kind==='pending')link.status='pending'
 if(kind==='archived')link.archived_at='2026-12-01T00:00:00Z'
 if(kind==='deleted')f.tables.account_deletion_requests.push({account_id:id(201),status:'requested'})
 expect((await loadNativeLeagueEntryReadiness(f.db,owner,leagueId)).contacts[0].link).toBe('missing')
})
it('does not infer contacts from names, imported records, removed entries or deleting accounts',async()=>{
 const f=fixture();f.tables.tiq_team_league_entries.push({...f.entry(5),team_entity_id:'imported'},f.entry(6,'removed'))
 f.tables.account_deletion_requests.push({account_id:id(102),status:'erased'});f.tables.profiles.push({id:id(103),name:'Team 3'})
 const r=await loadNativeLeagueEntryReadiness(f.db,owner,leagueId);expect(r.contacts).toHaveLength(3);expect(r.contacts[1].link).toBe('missing');expect(r.contacts[2].link).toBe('entrant')
})
it('labels capped samples and fails closed on missing data or ownership changes',async()=>{
 const f=fixture();f.tables.tiq_team_league_entries=Array.from({length:101},(_,i)=>f.entry(i+1)).concat(Array.from({length:101},(_,i)=>f.entry(i+200,'pending')))
 const r=await loadNativeLeagueEntryReadiness(f.db,owner,leagueId);expect(r).toMatchObject({pending:100,morePending:true,moreContacts:true});expect(r.contacts).toHaveLength(100)
 for(const table of ['profiles','account_deletion_requests','team_profile_links']){const broken=fixture();broken.errors.add(table);await expect(loadNativeLeagueEntryReadiness(broken.db,owner,leagueId)).rejects.toThrow()}
 const race=fixture();race.race();await expect(loadNativeLeagueEntryReadiness(race.db,owner,leagueId)).rejects.toThrow('League changed')
})
it('uses player contacts without requiring captain roles in an individual league',async()=>{
 const f=fixture();f.league.league_format='individual';f.tables.tiq_player_league_entries=f.tables.tiq_team_league_entries.map(e=>({...e,player_name:e.team_name,player_id:'',club_membership_id:null,eligibility_rating_source:'self',eligibility_age_division_source:'unknown',eligibility_mixed_pair_role_source:'unknown'}))
 const r=await loadNativeLeagueEntryReadiness(f.db,owner,leagueId);expect(r.contacts.map(c=>c.link)).toEqual(['missing','entrant','missing']);expect(missingLeagueEntryContacts(r)).toHaveLength(2);expect(f.calls.some(c=>c.table==='team_profile_links')).toBe(false)
})
it('keeps large captain rosters in bounded account batches instead of an oversized lookup URL',async()=>{
 const f=fixture();f.tables.tiq_team_league_entries=Array.from({length:100},(_,i)=>f.entry(i+1))
 f.tables.team_profile_links=Array.from({length:500},(_,i)=>({...f.tables.team_profile_links[0],source_record_id:id(Math.floor(i/5)+1),team_name:'Team '+(Math.floor(i/5)+1),profile_user_id:id(i+1000)}))
 const profiles=new Set([...f.tables.tiq_team_league_entries.map(e=>e.created_by_user_id as string),...f.tables.team_profile_links.map(l=>l.profile_user_id as string)])
 f.tables.profiles=[...profiles].map(id=>({id}))
 const r=await loadNativeLeagueEntryReadiness(f.db,owner,leagueId);expect(r.contacts).toHaveLength(100);expect(r.contacts.every(c=>c.link==='captain')).toBe(true)
 const lookups=f.calls.filter(c=>c.table==='profiles'||c.table==='account_deletion_requests');expect(lookups).toHaveLength(12)
 expect(lookups.every(c=>c.ops.some(o=>o[0]==='in'&&(o[2] as unknown[]).length<=100))).toBe(true);expect(f.calls).toHaveLength(17)
})
it('rejects forged capabilities, malformed or duplicate contacts and inconsistent count limits',()=>{
 const r={format:'team',checkedAt:'2026-12-09T12:00:00Z',pending:1,morePending:false,moreContacts:false,contacts:[{id:id(1),name:'Team 1',link:'entrant',self:false}]}
 const base={ok:true,...competitionSnapshot(),connections:[{leagueId:'league-one',kind:'organizer',status:'active'}],detail:competitionDetail(),canReviewEntries:true,entryReadiness:r}
 expect(readCompetitionSnapshot(base,competitionOwner,'mine','','league-one').entryReadiness).toEqual(r)
 expect(()=>readCompetitionSnapshot({...base,canReviewEntries:undefined},competitionOwner,'mine','','league-one')).toThrow()
 for(const patch of [{pending:-1},{pending:101},{pending:1.5},{morePending:true},{moreContacts:true},{format:'individual'},{contacts:[r.contacts[0],r.contacts[0]]},{contacts:[{...r.contacts[0],link:'missing',self:true}]}])expect(()=>readLeagueEntryReadiness({...r,...patch},'team')).toThrow()
})
it('escapes names and prepares a specific setup request without claiming it linked or notified anyone',()=>{
 const snapshot={...competitionSnapshot(),detail:competitionDetail(),entryReadiness:{format:'team' as const,checkedAt:'2026-12-09T12:00:00Z',pending:0,morePending:false,moreContacts:false,contacts:[{id:id(1),name:'<Team>',link:'entrant' as const,self:true}]}}
 expect(leagueEntryContactsHtml(snapshot)).toContain('&lt;Team&gt;');expect(leagueEntryContactsHtml(snapshot)).not.toContain('<Team>')
 const text=leagueContactSetupText(snapshot,snapshot.entryReadiness.contacts[0]);expect(text).toContain('<Team>');expect(text).toContain('https://www.tenaceiq.com/team-connections');expect(text).toContain('account that submitted');expect(text).toContain('does not confirm a link')
})
