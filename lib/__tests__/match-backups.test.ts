import {expect,it} from 'vitest'
import {readBackupChange,readCaptainBackups} from '../match-lineup-backups'
import {applyBackups,availableBackups,backupContext,backupStore,withdrawalDraft} from '../../mobile/src/match-backups'
import {recoveryPlan,recoveryHtml} from '../../mobile/src/lineup-recovery'
import type {MatchLineupCourt} from '../team-match-lineup-contract'
import type {TeamMatchReplies} from '../team-match-replies-contract'
import type {MatchDay} from '../team-match-day'

const roster=['Alex','Blair','Jo','Tess','Sam','Luz'].map((name,i)=>({
 name,id:'10000000-0000-4000-8000-00000000000'+i,choice:'in' as const,
}))
const [a,b,c,d,e,f]=roster.map(p=>p.id)
const courts:MatchLineupCourt[]=[{format:'singles',players:[a]},{format:'doubles',players:[b,c]}]
const replies:TeamMatchReplies={own:null,lineupRoster:roster}
const picks=new Map([[a,d],[c,e]])
const day:MatchDay={captain:true,draft:false,progress:[],requests:[],reserves:[]}
const both=new Set([a,c])
const active=()=>true

it('requires a versioned captain review and never lets the caller select the reviewer',()=>{
 const review={kind:'review',lineup:a,stamp:null}
 expect(readBackupChange(review)).toEqual(review)
 expect(readBackupChange({kind:'review',lineup:a})).toBeUndefined()
 expect(readBackupChange({...review,reviewer:b})).toBeUndefined()
 expect(readBackupChange({...review,stamp:'old'})).toBeUndefined()
 expect(readBackupChange({kind:'status',lineup:a,stamp:null})).toBeUndefined()
 const remind={kind:'remind',lineup:a,stamp:null,recipient:c}
 expect(readBackupChange(remind)).toEqual(remind)
 expect(readBackupChange({...remind,recipient:'Riley'})).toBeUndefined()
 expect(readBackupChange({...remind,href:'https://example.org'})).toBeUndefined()
 expect(readBackupChange({...remind,recipients:[d,e]})).toBeUndefined()
})

it('rejects duplicate or inconsistent captain review receipts',()=>{
 const captain={id:c,reviewedAt:'2026-12-26T10:15:00Z',changed:false}
 const read=(...captains:object[])=>readCaptainBackups({pairs:[],stamp:null,review:{lineup:a,captains}})
 expect(read(captain).review?.captains).toEqual([captain])
 expect(()=>read(captain,captain)).toThrow()
 expect(()=>read({...captain,changed:true})).toThrow()
 expect(()=>read({...captain,reviewedAt:'yesterday'})).toThrow()
 expect(()=>read({...captain,reminder:'ready'})).toThrow()
 expect(()=>read({...captain,reviewedAt:null,reminder:'maybe'})).toThrow()
 expect(read({...captain,reviewedAt:null,reminder:'sent'}).review?.captains[0].reminder).toBe('sent')
 expect(()=>read()).toThrow()
})

const request={player:c,stamp:'request-1',pending:false,offered:null,name:null}
const cover={...day,requests:[request],reserves:[roster[3],roster[4]]}
const swap={version:'v1',player:c,reserve:e,stamp:request.stamp}
const published={version:swap.version,courts,names:{[a]:'Alex',[b]:'Blair',[c]:'Jo'}}
const afterWithdrawal:TeamMatchReplies={own:null,sharedLineup:published,savedLineup:published,
 lineupRoster:roster.map(p=>p.id===c?{...p,choice:'out'}:p)}

it('honors saved backups before using a reserve to cover a different court',()=>{
 const two={...cover,requests:[{...request,player:a},request]}
 const plan=recoveryPlan(two,courts,undefined,undefined,undefined,new Map([[c,d]]))
 expect(plan.map(row=>[row.pick?.id,row.saved,row.canSwap])).toEqual([[e,false,false],[d,true,true]])
 const markup=recoveryHtml(plan,['Singles 1','Doubles 1'],published.names,c)
 expect(markup).toContain('Partner · Blair')
 expect(markup).toContain('data-focus-recovery')
 expect(markup).toContain('Review swap')
 expect(recoveryPlan({...cover,captain:false},courts,undefined,undefined,undefined,picks)).toEqual([])
 expect(recoveryPlan({...cover,draft:true},courts,undefined,undefined,undefined,picks)).toEqual([])
})

it('keeps the court partner and every other assignment for the exact withdrawal',()=>{
 const next=withdrawalDraft(swap,afterWithdrawal,cover,picks)
 expect(next?.map(row=>row.players)).toEqual([[a],[b,e]])
 expect(published.courts.map(row=>row.players)).toEqual([[a],[b,c]])
 expect(withdrawalDraft(swap,afterWithdrawal,cover,new Map([[c,d]]))).toBeUndefined()
 expect(withdrawalDraft({...swap,stamp:'earlier'},afterWithdrawal,cover,picks)).toBeUndefined()
 expect(withdrawalDraft({...swap,version:'earlier'},afterWithdrawal,cover,picks)).toBeUndefined()
 expect(withdrawalDraft(swap,{...afterWithdrawal,lineupRoster:roster},cover,picks)).toBeUndefined()
 expect(withdrawalDraft(swap,{...afterWithdrawal,savedLineup:{...published,version:'v2'}},cover,picks)).toBeUndefined()
})

it('rejects stale backups when the player, reserve, match state or captain role changes',()=>{
 const stopped:MatchDay[]=[
  {...cover,requests:[]},{...cover,reserves:[roster[3]]},{...cover,requests:[{...request,pending:true}]},
  {...cover,draft:true},{...cover,captain:false},
  {...cover,invitations:[{player:c,reserve:d,mine:false,state:'available',name:'Tess',stamp:'invite'}]},
  {...cover,progress:[{court:1,phase:'playing',stamp:'playing',score:null,won:null}]},
 ]
 for(const check of stopped)expect(withdrawalDraft(swap,afterWithdrawal,check,picks)).toBeUndefined()
 const plan=recoveryPlan(stopped.at(-1)!,courts,undefined,undefined,undefined,picks)
 expect(plan[0]).toMatchObject({saved:true,canSwap:false,pick:{id:e}})
 expect(recoveryHtml(plan,['Singles 1','Doubles 1'],published.names)).toContain('Review request')
})

it('applies selected backups to the draft without replacing the partner or mutating the original',()=>{
 const context=backupContext(courts,replies)
 expect(applyBackups(courts,context,picks,both).map(c=>c.players)).toEqual([[d],[b,e]])
 expect(applyBackups(courts,context,picks,new Set([c])).map(c=>c.players)).toEqual([[a],[b,e]])
 expect(courts.map(c=>c.players)).toEqual([[a],[b,c]])
 expect(()=>applyBackups(courts,context,picks,new Set())).toThrow()
})

it('avoids duplicate reserves, assigned players and players who have not confirmed availability',()=>{
 const context=backupContext(courts,{own:null,lineupRoster:[
  ...roster.slice(0,4),{...roster[4],choice:'maybe'},{...roster[5],choice:null},
 ]})
 expect(context.bench.map(p=>p.id)).toEqual([d])
 expect(availableBackups(context,picks)).toEqual(new Map([[a,d]]))
 for(const id of [a,b,c,d,e,f]){
  expect(()=>applyBackups(courts,context,new Map([[a,d],[c,id]]),both)).toThrow()
 }
 expect(backupContext([...courts,courts[0]],replies).blocked).toContain('once')
 expect(backupContext([],replies).blocked).toContain('starters')
})

it('keeps a backup tied to its starter as manual picks move, and rechecks the actual slot',()=>{
 const moved:MatchLineupCourt[]=[{format:'singles',players:[c]},{format:'doubles',players:[a,b]}]
 expect(()=>applyBackups(moved,backupContext(courts,replies),picks,both)).toThrow()
 const next=applyBackups(moved,backupContext(moved,replies),picks,both)
 expect(next.map(c=>c.players)).toEqual([[e],[d,b]])
})

it('prioritizes withdrawals, excludes invited reserves and protects courts already playing',()=>{
 const published={...replies,sharedLineup:{version:'v1',names:{},courts}}
 const context=backupContext(courts,published,{...day,
  invitations:[{player:c,reserve:d,stamp:'time',state:'available',mine:false,name:'Tess'}],
  requests:[{player:c,stamp:'time',pending:false,offered:false,name:null}],
 })
 expect(context.rows[0]).toMatchObject({id:c,urgent:true,status:'Withdrew'})
 for(const phase of ['playing','finished'] as const){
  const live=backupContext(courts,published,{...day,progress:[{court:1,phase,stamp:'time',score:null,won:null}]})
  expect(live.blocked).toContain('Match Day')
  expect(availableBackups(live,picks).size).toBe(0)
 }
 const waiting=backupContext(courts,published,{...day,invitations:[{player:a,stamp:'time',state:'waiting',mine:false,name:'Tess'}]})
 expect(waiting.blocked).toContain('invitations')
 expect(context.bench.map(p=>p.id)).not.toContain(d)
 expect(availableBackups(context,picks)).toEqual(new Map([[c,e]]))
 expect(()=>backupContext(courts,published)).toThrow()
 expect(()=>backupContext(courts,published,{...day,captain:false})).toThrow()
 const pending=backupContext(courts,published,{...day,requests:[{player:a,stamp:'time',pending:true,offered:null,name:null}]})
 expect(availableBackups(pending,picks).size).toBe(0)
})

it('distinguishes same-name starters and flags a change request while keeping their partner',()=>{
 const context=backupContext(courts,{...replies,lineupRoster:roster.map(p=>p.id===b?{...p,name:'Jo'}:p),
  lineupReplies:[{profileId:c,id:a,version:b,choice:'needs_change'}]})
 expect(context.rows[0]).toMatchObject({id:c,urgent:true,status:'Needs a change'})
 expect(context.lines[1][0]).not.toEqual(context.lines[1][1])
 expect(applyBackups(courts,context,picks,new Set([c]))[1].players).toEqual([b,e])
})

function memory(){
 const data=new Map<string,string>()
 return {data,getItem:(key:string)=>data.get(key)??null,
  setItem(key:string,value:string){data.set(key,value)},removeItem(key:string){data.delete(key)}}
}
it('stores IDs only for the captain, room and match, and never restores another match',async()=>{
 const storage=memory()
 const store=backupStore(a,b,c,storage)
 await store.load()
 expect(await store.save(picks,active)).toBe(true)
 expect([...storage.data.values()].map(s=>JSON.parse(s))).toEqual([{revision:c,pairs:[...picks]}])
 expect(await backupStore(a,b,c,storage).load()).toEqual(picks)
 for(const [owner,room,revision] of [[b,b,c],[a,c,c],[a,b,d]]){
  expect((await backupStore(owner,room,revision,storage).load()).size).toBe(0)
 }
 expect(await store.save(new Map(),active)).toBe(true)
 expect(storage.data.size).toBe(0)
})

it('discards malformed and overlapping local entries and prevents stale or signed-out writes',async()=>{
 const storage=memory()
 const store=backupStore(a,b,c,storage)
 await store.load()
 expect(await store.save(picks,()=>false)).toBe(false)
 expect(storage.data.size).toBe(0)
 await store.save(picks,active)
 const [key]=storage.data.keys()
 for(const pairs of [[[a,d],[c,d]],[[a,d],[d,e]],[[a,'Sam']],[[a,a]],['bad']]){
  storage.setItem(key,JSON.stringify({revision:c,pairs}))
  expect((await store.load()).size).toBe(0)
 }
 storage.setItem(key,'invalid')
 expect(await store.save(picks,active)).toBe(false)
 expect((await store.load()).size).toBe(0)
})
