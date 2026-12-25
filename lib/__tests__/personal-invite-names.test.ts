import {describe,it,expect,vi} from 'vitest'
import {inviteName,personalInviteNames} from '../../mobile/src/personal-invite-names'

const id='f75e3001-1234-4321-9abc-000000000001'
const other='f75e3002-1234-4321-9abc-000000000002'
const future=new Date(Date.now()+604800000).toISOString()
function memory(){
 const saved=new Map<string,string>()
 return {saved,store:{
  getItem:(key:string)=>saved.get(key)??null,
  setItem:(key:string,value:string)=>{saved.set(key,value)},
  removeItem:(key:string)=>{saved.delete(key)},
 }}
}

describe('private invitation names',()=>{
 it('restores edited labels by account and full ID even with identical references',async()=>{
  const {store,saved}=memory()
  const names=personalInviteNames('one',store)
  await Promise.all([names.set(id,'Alex'),names.set(other,'Sam')])
  await names.set(id,'Alex West')
  const links=[other,id].map(id=>({id,expiresAt:future}))
  const reopened=personalInviteNames('one',store)
  await reopened.reconcile(links)
  expect(reopened.get(id)).toBe('Alex West')
  expect(reopened.get(other)).toBe('Sam')
  expect(reopened.temporary()).toBe(false)
  const separate=personalInviteNames('two',store)
  await separate.reconcile(links)
  expect(separate.get(id)).toBe('')
  expect(Array.from(saved.values()).map(raw=>JSON.parse(raw))).toEqual([[
   {id,name:'Alex West'},{id:other,name:'Sam'},
  ]])
 })

 it('forgets accepted, expired and revoked invitations on the next complete inbox',async()=>{
  const {store,saved}=memory()
  const names=personalInviteNames('one',store)
  await names.set(id,'Alex')
  await names.set(other,'Sam')
  await names.reconcile([{id,expiresAt:future}])
  expect(names.get(other)).toBe('')
  expect(names.get(id)).toBe('Alex')
  await names.reconcile([{id,expiresAt:'2020-01-01T00:00:00.000Z'}])
  expect(saved.size).toBe(0)
  await names.set(id,'Alex')
  await names.set(id,'')
  expect(saved.size).toBe(0)
  await names.set(id,'Alex')
  await names.reconcile()
  expect(saved.size).toBe(0)
 })

 it('keeps edits in memory if the OS storage fails without overwriting unreadable records',async()=>{
  const setItem=vi.fn()
  const names=personalInviteNames('one',{getItem:async()=>{throw Error('locked')},setItem,removeItem:vi.fn()})
  await names.set(id,'Morgan')
  expect(setItem).not.toHaveBeenCalled()
  expect(names.get(id)).toBe('Morgan')
  expect(names.temporary()).toBe(true)
  const {store}=memory()
  const unavailable=personalInviteNames('two',{...store,setItem:async()=>{throw Error('locked')}})
  await unavailable.set(id,'Another')
  expect(unavailable.get(id)).toBe('Another')
  expect(unavailable.temporary()).toBe(true)
 })

 it('does not use an address or number in place of a name',()=>{
  for(const value of [null,'','  ','(314) 555-0100','user@example.test','Name +1 314 555 0100'])expect(inviteName(value)).toBe('')
  expect(inviteName('   Éva\n  O’Neil ')).toBe('Éva O’Neil')
  expect(inviteName('李'.repeat(120))).toHaveLength(80)
 })
})
