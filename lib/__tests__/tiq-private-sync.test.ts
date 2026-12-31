import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {CoachSend} from '../../mobile/src/coach-workspace-data'
import {previewProgress,confirmProgress,accountProgress,ProgressChanged,DeviceProgressError} from '../../mobile/src/tiq-private-sync'
import {readReview,reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {readMatchFocus,saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {reviewKey,matchFocusKey,milestoneKey,takeawayKey} from '../../mobile/src/tiq-progress-keys'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'
import type {ProgressCopy,ProgressItems} from '../tiq-private-progress'

const owner='player',day='2026-12-24',key='focus:'+day+':singles'
const card:ReviewCard={id:'private-id',match_date:day,format:'singles',outcome:'Won',score:'6-3 6-4'}
const store=new Map<string,string>()
const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'auth'}}})}} as SupabaseClient
const live=()=>true
const version=(items:ProgressItems):ProgressCopy=>({items,savedAt:new Date().toISOString(),revision:crypto.randomUUID()})
const success=(copy:ProgressCopy|null,id=owner)=>({headers:{},url:'',status:200,data:{ok:true,owner:id,copy,releaseScope:'first-party'}})
const reply=(copy:ProgressCopy|null):CoachSend=>async()=>success(copy)
const note=reviewKey(owner,card.id),warm=takeawayKey(owner,card.id)
let failKey=''
beforeEach(()=>{
 store.clear()
 failKey=''
 vi.stubGlobal('localStorage',{
  getItem:(k:string)=>store.get(k)??null,removeItem:(k:string)=>store.delete(k),key:(i:number)=>[...store.keys()][i],
  get length(){return store.size},setItem:(k:string,v:string)=>{if(k===failKey)throw Error('full');store.set(k,v)}
 })
})
afterEach(()=>vi.unstubAllGlobals())
async function initial(){
 store.set(note,JSON.stringify({match:reviewFingerprint(card),best:'net',work:'points',pressure:'Mixed',extra:'Private note'}))
 store.set(warm,'serve-target-ladder')
 store.set(milestoneKey(owner),'performance')
 saveMatchFocus(owner,day,'singles','serve')
 const preview=await previewProgress(owner,[card],null)
 const plan=preview.resolve(new Map())!
 expect(plan.account).toEqual({updates:4,clears:0})
 expect(JSON.stringify(plan.items)).not.toMatch(/private-id|6-3|Private note|player/)
 const copy=version(plan.items)
 await confirmProgress(client,live,preview,plan,reply(copy))
 return copy
}
it('keeps the tactic switch and its detail out of the optional account copy',async()=>{
 store.set(note,JSON.stringify({match:reviewFingerprint(card),best:'return',detail:'return/best/timing',
  change:{from:'net',area:'return',result:'best'}}))
 const preview=await previewProgress(owner,[card],null)
 const plan=preview.resolve(new Map())!
 expect(Object.values(plan.items)).toEqual(['return||'])
 expect(JSON.stringify(plan.items)).not.toMatch(/timing|from|net|change/)
})
it('restores only exact loaded matches, merges milestones and keeps unloaded answers',async()=>{
 const copy=await initial()
 store.clear()
 store.set(milestoneKey(owner),'record')
 const revised=await previewProgress(owner,[{...card,score:'6-2 6-3'}],copy)
 expect(revised.unloaded).toBe(2)
 const plan=revised.resolve(new Map())!
 expect(plan.items).toEqual({...copy.items,'medal:record':'earned'})
 const next=version(plan.items)
 await confirmProgress(client,live,revised,plan,reply(next))
 expect(store.has(note)||store.has(warm)).toBe(false)
 expect(store.get(milestoneKey(owner))).toBe('performance,record')
 const loaded=await previewProgress(owner,[card],next)
 const download=loaded.resolve(new Map())!
 expect(download.device.updates).toBe(2)
 await confirmProgress(client,live,loaded,download,reply(next))
 expect(readReview(owner,card)?.pressure).toBe('Mixed')
 expect(store.get(warm)).toBe('serve-target-ladder')
 expect(readMatchFocus(owner,day,'singles')?.id).toBe('serve')
 expect((await previewProgress('other',[card],null)).device.items).toEqual({})
})
it('propagates independent clears without reviving reviews, and requires choices for competing edits',async()=>{
 const copy=await initial()
 store.delete(note)
 const remote={...copy.items,[key]:'movement'}
 delete remote[Object.keys(remote).find(k=>k.startsWith('warmup:'))!]
 saveMatchFocus(owner,day,'singles','return')
 const preview=await previewProgress(owner,[card],version(remote))
 expect(preview.conflicts).toMatchObject([{key,account:'movement',device:'return'}])
 expect(preview.resolve(new Map())).toBeNull()
 const plan=preview.resolve(new Map([[key,'account']]))!
 expect(plan.device).toEqual({updates:1,clears:1})
 expect(plan.account).toEqual({updates:0,clears:1})
 expect(plan.items).toEqual({[key]:'movement','medal:performance':'earned'})
 await confirmProgress(client,live,preview,plan,reply(version(plan.items)))
 expect(store.has(note)||store.has(warm)).toBe(false)
 expect(readMatchFocus(owner,day,'singles')?.id).toBe('movement')
})
it('fails closed on account switch, stale copies, missing responses and edits during a restore',async()=>{
 const copy=await initial()
 store.clear()
 const preview=await previewProgress(owner,[card],copy),plan=preview.resolve(new Map())!
 await expect(accountProgress(client,'other',live,undefined,reply(copy))).rejects.toThrow()
 await expect(accountProgress(client,owner,live,undefined,async()=>success(copy,'other'))).rejects.toThrow()
 let active=true
 await expect(confirmProgress(client,()=>active,preview,plan,async()=>{active=false;return success(copy)})).rejects.toThrow()
 for(const transport of [reply(version(copy.items)),reply(null),async()=>({...success(copy),status:409})]){
  await expect(confirmProgress(client,live,preview,plan,transport)).rejects.toBeInstanceOf(ProgressChanged)
 }
 expect(store.size).toBe(0)
 await expect(confirmProgress(client,live,preview,plan,async()=>{
  store.set(warm,'crosscourt-consistency')
  return success(copy)
 })).rejects.toBeInstanceOf(ProgressChanged)
 expect([...store]).toEqual([[warm,'crosscourt-consistency']])
})
it('rolls back a failed local restore, leaves unrelated accounts alone and forgets local comparison history on erasure',async()=>{
 const copy=await initial()
 store.clear()
 const preview=await previewProgress(owner,[card],copy),plan=preview.resolve(new Map())!
 failKey=warm
 await expect(confirmProgress(client,live,preview,plan,reply(copy))).rejects.toBeInstanceOf(DeviceProgressError)
 expect(store.size).toBe(0)
 failKey=''
 await confirmProgress(client,live,preview,plan,reply(copy))
 const other=reviewKey('other',card.id)
 store.set(other,'untouched')
 clearMonthlyGoal(owner)
 expect(store.has('tiq:sync:v1:'+owner)||store.has(note)||store.has(warm)).toBe(false)
 expect(store.get(other)).toBe('untouched')
})
it('bounds the merged date history and preserves a newer local pick after account removal',async()=>{
 for(let i=10;i<24;i++)saveMatchFocus(owner,'2026-12-'+i,'doubles','net')
 const copy=version({[key]:'movement'})
 const preview=await previewProgress(owner,[],copy),plan=preview.resolve(new Map())!
 expect(plan.trimmed).toBe(1)
 expect(plan.device.clears).toBe(1)
 expect(Object.keys(plan.items)).toHaveLength(14)
 await confirmProgress(client,live,preview,'remove',reply(null))
 expect(readMatchFocus(owner,'2026-12-10','doubles')?.id).toBe('net')
 store.set(matchFocusKey(owner),'bad storage')
 await expect(previewProgress(owner,[],null)).rejects.toBeInstanceOf(DeviceProgressError)
})
