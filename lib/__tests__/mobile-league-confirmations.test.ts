import {it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {RoundAcknowledgements,ScheduleAcknowledgement} from '../native-schedule-acknowledgement'
import {emptyLeagueConfirmationView,leagueConfirmationRows,leagueConfirmationsHtml,loadLeagueConfirmations} from '../../mobile/src/league-confirmations'
const owner='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000001',league='tiq-native-league-'+id
const match=(changes:Partial<ScheduleAcknowledgement>={}):ScheduleAcknowledgement=>({owner,source:'league',resource:id,title:'Aces vs Rally',revision:'1'.repeat(32),snapshot:{date:'2099-12-12',time:'18:30',endTime:'20:00',facility:'Northside Club',court:'3',status:'coordinator_set'},open:true,canAcknowledge:false,manager:true,acknowledged:false,previouslyAcknowledged:false,acknowledgedAt:null,groups:[{name:'Aces',linked:true,acknowledged:true},{name:'Rally',linked:true,acknowledged:false}],...changes})
const round=(rows=[match()]):RoundAcknowledgements=>({owner,source:'league',resource:'round:'+league,title:'Winter league',round:rows,more:false})
it('keeps confirmations separate from incomplete schedules and unlinked contacts, and ignores closed matches',()=>{
 const complete=match(),incomplete=match({resource:'20000000-0000-4000-8000-000000000002',open:false,groups:[{name:'Unlinked',linked:false,acknowledged:false}]}),closed=match({snapshot:{...complete.snapshot,status:'completed'},open:false})
 const data=round([complete,incomplete,closed]),rows=leagueConfirmationRows(data)
 expect(rows).toHaveLength(2);expect(rows.map(row=>row.attention)).toEqual([true,true])
 const content=leagueConfirmationsHtml(data,emptyLeagueConfirmationView(),new Set([id]))
 expect(content).toContain('2 of 2 upcoming matches need attention');expect(content).toContain('<dt>Confirmed</dt><dd>1</dd>')
 expect(content).toContain('<dt>Not confirmed</dt><dd>1</dd>');expect(content).toContain('<dt>Unlinked contacts</dt><dd>1</dd>')
 expect(content).toContain('data-league-confirmation-schedule');expect(content).toContain('data-competition-schedule-jump="'+id+'"')
 expect(content).toContain('check availability and lineups separately')
})
it('does not claim readiness when contacts are missing and explains unavailable, empty, and capped checks',()=>{
 const noContacts=round([match({groups:[]})])
 expect(leagueConfirmationRows(noContacts)[0].attention).toBe(true)
 expect(leagueConfirmationsHtml(noContacts,emptyLeagueConfirmationView(),new Set())).toContain('Connect the captains or entry contacts')
 const unavailable=leagueConfirmationsHtml(null,emptyLeagueConfirmationView(),new Set())
 expect(unavailable).toContain('could not be checked');expect(unavailable).not.toContain('<dd>0</dd>')
 expect(leagueConfirmationsHtml(round([]),emptyLeagueConfirmationView(),new Set())).toContain('No upcoming matches in this check')
 const data={...round(Array.from({length:25},(_,n)=>match({resource:'match-'+n}))),more:true}
 const content=leagueConfirmationsHtml(data,emptyLeagueConfirmationView(),new Set())
 expect(content.match(/data-league-confirmation-match=/g)).toHaveLength(5)
 expect(content).toContain('Show more matches');expect(content).toContain('next 25 published matches')
})
it('shows confirmed schedules only on All and escapes match content',()=>{
 const data=round([match({title:'<img src=x onerror=alert(1)>',groups:[{name:'Aces',linked:true,acknowledged:true}]})])
 const attention=leagueConfirmationsHtml(data,emptyLeagueConfirmationView(),new Set())
 expect(attention).not.toContain('data-league-confirmation-match=');expect(attention).toContain('Linked contacts confirmed')
 const all=leagueConfirmationsHtml(data,{filter:'all',limit:5},new Set())
 expect(all).toContain('&lt;img');expect(all).not.toContain('<img');expect(all).toContain('data-league-confirmation=')
})
function client(account=owner){return {auth:{getSession:vi.fn(async()=>({data:{session:{user:{id:account},access_token:'test-only'}}}))}} as unknown as SupabaseClient}
it('performs one private bounded read, verifies the account again and validates its manager-only envelope',async()=>{
 const send=vi.fn(async()=>({status:200,data:{ok:true,scope:'first-party',confirmation:round()},headers:{},url:''})),account=client()
 await expect(loadLeagueConfirmations(account,owner,league,()=>true,send)).resolves.toEqual(round())
 expect(send).toHaveBeenCalledTimes(1);expect(account.auth.getSession).toHaveBeenCalledTimes(2)
 expect(send.mock.calls[0]).toEqual([expect.objectContaining({method:'GET',disableRedirects:true,headers:{Authorization:'Bearer test-only','Cache-Control':'no-store'}})])
 for(const confirmation of [{...round(),owner:'another'},round([match({manager:false,groups:[]})]),{...round(),round:Array.from({length:26},()=>match())}]){
  await expect(loadLeagueConfirmations(client(),owner,league,()=>true,async()=>({status:200,data:{ok:true,scope:'first-party',confirmation},headers:{},url:''}))).rejects.toThrow()
 }
})
it('rejects account changes and failed or late reads rather than inventing zero counts',async()=>{
 const send=vi.fn(async()=>({status:503,data:{ok:false},headers:{},url:''}))
 await expect(loadLeagueConfirmations(client('another'),owner,league,()=>true,send)).rejects.toThrow();expect(send).not.toHaveBeenCalled()
 await expect(loadLeagueConfirmations(client(),owner,league,()=>true,send)).rejects.toThrow()
 let active=true
 await expect(loadLeagueConfirmations(client(),owner,league,()=>active,async()=>{active=false;return {status:200,data:{ok:true,scope:'first-party',confirmation:round()},headers:{},url:''}})).rejects.toThrow()
})
