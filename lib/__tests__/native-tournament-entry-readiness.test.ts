import {expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readTournamentEntryReadiness,tournamentEntryReadinessFromRaw,tournamentEntryIssues} from '../native-tournament-entry-readiness'
import {loadTournamentEntryContacts} from '../native-tournament-entry-contacts'
import {tournamentOverviewFromRaw,readTournamentOverview} from '../native-tournament-overview'
import {tournamentAttention} from '../native-tournament-attention'
import {tournamentEntryFollowup} from '../../mobile/src/tournament-entry-readiness-view'

const id=(i:number)=>'10000000-0000-4000-8000-'+String(i).padStart(12,'0')
const owner=id(1),event=id(2),division='tiq-native-division-'+id(3)
const raw=()=>({revision:'1'.repeat(32),receipt:null,plan:{id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision:'1'.repeat(32),divisions:[{id:division,name:'Doubles',status:'open',format:'round_robin',entrants:['Alex / Sam','Casey / Drew'],pending:0,results:{},schedule:{}}]},arrivals:[],calls:[],entries:[
 {id:id(4),entryId:id(5),division,one:'Alex',two:'Sam',name:'Alex / Sam',status:'confirmed',note:'Private note',version:'v1',paired:true},
 {id:id(6),entryId:null,division,one:'Riley',two:'Jordan',name:'Riley / Jordan',status:'waitlisted',note:'Private note',version:'v2',paired:true},
]})
it('projects active entries across divisions and distinguishes placement, waitlist and contact follow-ups without private notes',()=>{
 const value=raw();value.entries[0].status='withdrawn'
 const readiness=tournamentEntryReadinessFromRaw(value,owner,event,new Map([[id(4),true],[id(6),false]]))
 expect(tournamentEntryIssues(readiness.entries[0])).toEqual(['placement'])
 expect(tournamentEntryIssues(readiness.entries[1])).toEqual(['waitlist','contacts'])
 expect(JSON.stringify(readiness)).not.toContain('Private note')
 expect(readTournamentEntryReadiness(readiness,[division])).toEqual(readiness)
 const overview=readTournamentOverview({...tournamentOverviewFromRaw(value,owner,event),entryReadiness:readiness},owner,event)
 expect(tournamentAttention(overview).filter(e=>e.target.kind==='entry-readiness').map(e=>e.label)).toEqual(['Review draw placement (1)','Review waitlist (1)','Review player / partner contacts (1)'])
})
it('never promotes a named partner or an unavailable lookup into an account connection',()=>{
 const readiness=tournamentEntryReadinessFromRaw(raw(),owner,event)
 expect(readiness.contactsAvailable).toBe(false);expect(readiness.entries.every(e=>e.contact==='unknown')).toBe(true)
 const connected=tournamentEntryReadinessFromRaw(raw(),owner,event,new Map([[id(4),true]]))
 expect(tournamentEntryIssues(connected.entries[0])).toEqual(['contacts'])
 const overview={...tournamentOverviewFromRaw(raw(),owner,event),entryReadiness:connected}
 expect(tournamentEntryFollowup(overview,connected.entries[0])).toContain('A named partner is not a separate app connection')
 expect(tournamentEntryFollowup(overview,connected.entries[0])).toContain('does not connect an account')
 expect(()=>tournamentEntryFollowup(overview,{...connected.entries[0],name:'Other person'})).toThrow('Entry changed')
})
it('excludes completed divisions and does not treat pending requests as missing confirmed contacts',()=>{
 const value=raw();value.entries[0].status='pending'
 expect(tournamentEntryIssues(tournamentEntryReadinessFromRaw(value,owner,event).entries[0])).toEqual(['placement'])
 value.plan.divisions[0].entrants=['Casey / Drew','Other / Pair']
 expect(tournamentEntryIssues(tournamentEntryReadinessFromRaw(value,owner,event).entries[0])).toEqual([])
 value.plan.divisions[0].status='completed'
 expect(tournamentEntryReadinessFromRaw(value,owner,event).entries).toEqual([])
})
it('rejects duplicate identities, unknown divisions, forged contacts and contradictory availability',()=>{
 const readiness=tournamentEntryReadinessFromRaw(raw(),owner,event)
 for(const entry of [{...readiness.entries[0],division:'elsewhere'},{...readiness.entries[0],contact:'verified-partner'},{...readiness.entries[0],contact:'entry-account'},{...readiness.entries[0],paired:false}])expect(()=>readTournamentEntryReadiness({...readiness,entries:[entry]},[division])).toThrow()
 expect(()=>readTournamentEntryReadiness({...readiness,entries:[readiness.entries[0],readiness.entries[0]]},[division])).toThrow('Ambiguous')
})
function database(records:Record<string,unknown>[],people:Record<string,unknown>[],removed:Record<string,unknown>[]=[]){
 const requests:{table:string;ids:string[];signal?:AbortSignal}[]=[]
 const from=vi.fn((table:string)=>{
  const request={table,ids:[] as string[],signal:undefined as AbortSignal|undefined};requests.push(request)
  const q={select:()=>q,in:(column:string,ids:string[])=>{if(column==='id'||column==='account_id')request.ids=ids;return q},limit:()=>q,neq:()=>q,
   abortSignal:(signal:AbortSignal)=>{request.signal=signal;return Promise.resolve({error:null,data:(table==='tiq_tournament_entries'?records:table==='profiles'?people:removed).filter(r=>request.ids.includes(String(r[table==='account_deletion_requests'?'account_id':'id'])))})}}
  return q
 })
 return {client:{from} as unknown as SupabaseClient,requests}
}
it('only trusts the exact approved first-party entry account and excludes deleting accounts',async()=>{
 const source=raw(),records=[{id:id(5),tournament_id:division,player_name:'Alex / Sam',status:'approved',submitted_by_user_id:id(7),native_registration:{version:'1',registrationId:id(4)}}]
 const db=database(records,[{id:id(7)}]),signal=AbortSignal.timeout(8000)
 expect(await loadTournamentEntryContacts(db.client,source,owner,event,signal)).toEqual(new Map([[id(4),true],[id(6),false]]))
 expect(db.requests).toHaveLength(3);expect(db.requests.every(r=>r.signal===signal&&r.ids.length<=100)).toBe(true)
 const deleting=database(records,[{id:id(7)}],[{account_id:id(7),status:'requested'}])
 expect((await loadTournamentEntryContacts(deleting.client,source,owner,event,signal)).get(id(4))).toBe(false)
 for(const changes of [{player_name:'Other pair'},{status:'pending'},{native_registration:{version:'0'}},{submitted_by_user_id:id(8)}]){
  const changed=database([{...records[0],...changes}],[{id:id(7)}]);expect((await loadTournamentEntryContacts(changed.client,source,owner,event,signal)).get(id(4))).toBe(false)
 }
 source.entries[0].status='waitlisted'
 const waiting=database([{...records[0],status:'declined'}],[{id:id(7)}])
 expect((await loadTournamentEntryContacts(waiting.client,source,owner,event,signal)).get(id(4))).toBe(true)
})
it('bounds large entry and account lookups to batches of 100 with one cancellation budget',async()=>{
 const source=raw();source.entries=Array.from({length:201},(_,i)=>({...source.entries[0],id:id(1000+i),entryId:id(2000+i),name:'Player '+i,one:'Player '+i,two:'',paired:false}))
 const records=source.entries.map((e,i)=>({id:e.entryId,tournament_id:division,player_name:e.name,status:'approved',submitted_by_user_id:id(3000+i),native_registration:{version:'1',registrationId:e.id}}))
 const db=database(records,records.map(e=>({id:e.submitted_by_user_id}))),signal=AbortSignal.timeout(8000)
 const contacts=await loadTournamentEntryContacts(db.client,source,owner,event,signal)
 expect(contacts.size).toBe(201);expect([...contacts.values()].every(Boolean)).toBe(true)
 expect(db.requests).toHaveLength(9);expect(db.requests.every(r=>r.ids.length<=100&&r.signal===signal)).toBe(true)
})
