import {describe,expect,it} from 'vitest'
import {firstWeekStore,nextWeekStep,readFirstWeek,weekDuration,type FirstWeek,type WeekContext} from '../../mobile/src/first-week'

const start=Date.UTC(2026,11,28)
const basic:WeekContext={rated:false,guardian:'none'}
function device(){
 const saved=new Map<string,string>()
 let time=start
 const store=firstWeekStore(()=>({
  getItem:key=>saved.get(key)??null,
  setItem:(key,value)=>{saved.set(key,value)},
  removeItem:key=>{saved.delete(key)},
 }),()=>time)
 return {store,saved,advance:(ms:number)=>{time+=ms}}
}

describe('first week on this device',()=>{
 it('separates an invite link from a connection and a shared hitting plan',async()=>{
  const {store,saved}=device()
  await store.load('one')
  store.choose('one','player','connect')
  const guide=()=>nextWeekStep(store.current('one')!,basic)
  store.syncPlayers('two',true,true)
  expect(guide()).toMatchObject({steps:[false,false],label:'Invite a friend'})
  store.syncPlayers('one',false,true)
  expect(guide()).toMatchObject({steps:[false,false],label:'Check invitations'})
  store.syncPlayers('one',false,false)
  expect(guide()?.label).toBe('Invite a friend')
  store.syncPlayers('one',true,false)
  expect(guide()).toMatchObject({steps:[true,false],label:'Plan a hit'})
  store.syncPlayers('one',false,false)
  expect(guide()?.steps).toEqual([false,false])
  store.reach('one','player','contact','hit')
  store.syncPlayers('one',false,false)
  store.forget()
  await store.load('one')
  expect(guide()).toMatchObject({steps:[true,true],action:'chats'})
  expect(JSON.parse([...saved.values()][0]).done).toEqual(['contact','hit'])
  store.choose('one','player','rate')
  expect(guide()?.action).toBe('assess')
 })
 it('remembers first goals per account without writing contacts, scores or names',async()=>{
  const {store,saved}=device()
  await store.load('one')
  store.choose('one','player','connect')
  expect(nextWeekStep(store.current('one')!,basic)?.action).toBe('contacts')
  expect(store.reach('two','player','contact')).toBe(false)
  store.reach('one','player','contact')
  store.forget()
  await store.load('two')
  expect(store.current('two')).toBeNull()
  await store.load('one')
  expect(JSON.parse([...saved.values()][0])).toEqual({role:'player',goal:'connect',done:['contact'],started:start})
  expect(nextWeekStep(store.current('one')!,basic)?.label).toBe('Plan a hit')
  store.choose('one','player','match')
  expect(nextWeekStep(store.current('one')!,{...basic,matched:true})?.action).toBe('assess')
  expect(nextWeekStep(store.current('one')!,{...basic,rated:true,matched:true})?.action).toBe('card')
  store.choose('one','coach')
  expect(store.current('one')?.goal).toBeUndefined()
 })
 it('starts only on a role selection and expires after seven days even if roles change',async()=>{
  const {store,advance,saved}=device()
  await store.load('player')
  expect(store.current('player')).toBeNull()
  expect(store.reach('player','teams','team')).toBe(false)
  expect(saved.size).toBe(0)
  store.choose('player','coach')
  store.reach('player','coach','student')
  advance(weekDuration-1)
  store.choose('player','teams')
  expect(store.current('player')).toEqual({role:'teams',done:['student'],started:start})
  advance(1)
  expect(store.current('player')).toBeNull()
  expect(store.reach('player','teams','invite')).toBe(false)
  store.forget()
  await store.load('player')
  expect(store.current('player')).toBeNull()
 })
 it('persists only the selected focus and milestone flags and forgets a dismissed guide',async()=>{
  const {store,saved}=device()
  await store.load('a')
  store.choose('a','teams')
  expect(store.reach('b','teams','team')).toBe(false)
  expect(store.reach('a','coach','student')).toBe(false)
  expect(store.reach('a','teams','team')).toBe(true)
  expect(store.reach('a','teams','team')).toBe(false)
  store.choose('a','coach')
  store.choose('a','teams')
  await store.load('b')
  expect(store.current('b')).toBeNull()
  expect(store.current('a')).toBeNull()
  expect(JSON.parse([...saved.values()][0])).toEqual({role:'teams',done:['team'],started:start})
  await store.load('a')
  expect(store.current('a')?.done).toEqual(['team'])
  await store.clear('a')
  store.forget()
  await store.load('a')
  expect(store.current('a')).toBeNull()
  expect(saved.size).toBe(0)
 })
 it('does not let a slow device read replace a fresh role selection',async()=>{
  let release!:(value:string)=>void
  const pending=new Promise<string>(resolve=>{release=resolve})
  const store=firstWeekStore(()=>({getItem:()=>pending,setItem:()=>{},removeItem:()=>{}}),()=>start)
  const loading=store.load('a')
  await Promise.resolve()
  store.choose('a','player')
  release(JSON.stringify({role:'coach',started:start,done:['student']}))
  await loading
  expect(store.current('a')?.role).toBe('player')
 })
 it('keeps navigation available even if device preferences are locked',async()=>{
  const store=firstWeekStore(()=>{throw Error('Locked')},()=>start)
  await store.load('a')
  store.choose('a','coach')
  expect(store.current('a')?.role).toBe('coach')
  await store.clear('a')
  expect(store.current('a')).toBeNull()
 })
 it('rejects unknown roles, broken or future records, and ignores extraneous fields',()=>{
  const valid={role:'player',started:start,done:['practice']}
  for(const raw of [null,'{',JSON.stringify({...valid,role:'admin'}),JSON.stringify({...valid,started:start+1}),JSON.stringify({...valid,done:true})]){
   expect(readFirstWeek(raw,start)).toBeNull()
  }
  expect(readFirstWeek(JSON.stringify({...valid,done:['private','practice','practice'],name:'unneeded'}),start)).toEqual(valid)
 })
})

describe('one relevant action at a time',()=>{
 const step=(role:FirstWeek['role'],done:FirstWeek['done']=[],context=basic)=>nextWeekStep({role,done,started:start},context)
 it('follows the current TiQ result and directs the player to an actual drill or the weekly report',()=>{
  expect(step('player')?.action).toBe('assess')
  const rated={...basic,rated:true,drill:'Serve Target Call'}
  expect(step('player',[],rated)).toMatchObject({steps:[true,false],action:'drill'})
  expect(step('player',[],rated)?.hint).toContain(rated.drill)
  expect(step('player',['practice'],rated)?.action).toBe('report')
  expect(step('player',['practice'])?.action).toBe('assess')
 })
 it('keeps coach and captain progress independent',()=>{
  expect(step('coach',['team','invite'])?.steps).toEqual([false,false])
  expect(step('coach',['student'])?.steps).toEqual([true,false])
  expect(step('coach',['assignment'])?.steps).toEqual([true,true])
  expect(step('teams')?.action).toBe('captain')
  expect(step('teams',['team'])?.action).toBe('chats')
  expect(step('teams',['team','invite'])?.steps).toEqual([true,true])
 })
 it('recognizes private drafts without requiring a purchase',()=>{
  expect(step('compete')?.action).toBe('events')
  expect(step('compete',['league'])?.action).toBe('league-draft')
  expect(step('compete',['tournament'])?.action).toBe('tournament-desk')
 })
 it('relies on current family access and never scores a guardian decision',()=>{
  expect(step('guardian',['practice'])).toBeNull()
  expect(step('guardian',[],{...basic,guardian:'pending'})).toMatchObject({steps:[],action:'links'})
  expect(step('guardian',[],{...basic,guardian:'linked'})).toMatchObject({steps:[],action:'dashboard'})
 })
})
