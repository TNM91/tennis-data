import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {chatManagementPrompt,readChatManagement,readChatManagementAction,type ChatManagement} from '../chat-management-contract'
import {chatInboxOrder,teamChatVisibilityKey} from '../../mobile/src/chat-inbox-order'
import {GET,POST} from '../../app/api/mobile/first-party/chat-management/route'

const {auth,rpc}=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/mobile-account-auth',async original=>({...await original<typeof import('@/lib/mobile-account-auth')>(),verifiedAccount:auth,accountClient:()=>({rpc})}))
const owner='11111111-1111-4111-8111-111111111111',room='22222222-2222-4222-8222-222222222222',target='33333333-3333-4333-8333-333333333333'
const details:ChatManagement={room,title:'Friday hits',kind:'group',canDelete:true,canLeave:false,canInvite:true,members:[{id:target,name:'Alex <Serve>',removed:false,canRemove:true,canRestore:false}]}
const url='https://example.test/api/mobile/first-party/chat-management'
const post=(body:object)=>new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

it('keeps player previews opt-in, in memory, and tied to the exact activity timestamp',()=>{
 const chats=chatInboxOrder(owner),key='chat:'+room
 const createdAt='2026-11-14T12:04:00.123456Z'
 const message={createdAt,body:'Friday?\nCourt 2'}
 chats.remember(key,message)
 expect(chats.preview(key,createdAt)).toBe('')
 chats.setPreviews(true)
 chats.remember(key,message)
 expect(chats.preview(key,createdAt)).toBe('Friday? Court 2')
 expect(chats.preview(key,'2026-11-14T12:04:00.123457Z')).toBe('')
 expect(chats.preview(key)).toBe('')
 expect(chatInboxOrder(owner).preview(key,createdAt)).toBe('')
 expect(chatInboxOrder(target).preview(key,createdAt)).toBe('')
 chats.remember('coach:'+room,message)
 expect(chats.preview('coach:'+room,createdAt)).toBe('')
 for(const body of ['https://tenaceiq.com/invite/private','player@example.test','555 555 5555']){
  chats.remember(key,{createdAt,body})
  expect(chats.preview(key,createdAt)).toBe('')
 }
 chats.remember(key,message)
 chats.hide(key);chats.restore(key)
 expect(chats.preview(key,createdAt)).toBe('')
 chats.remember(key,message)
 chats.setPreviews(false);chats.setPreviews(true)
 expect(chats.preview(key,createdAt)).toBe('')
})
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-test-only');auth.mockResolvedValue({user:{id:owner}});rpc.mockReturnValue({retry:vi.fn().mockResolvedValue({data:{code:'ok',details},error:null})})})
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})

describe('chat management boundary',()=>{
 it('accepts exact resource actions and refuses identity, role and crossed-target fields',()=>{
  expect(readChatManagementAction({action:'remove',room,target})).toEqual({action:'remove',room,target})
  for(const input of [{action:'delete',room,owner},{action:'remove',room},{action:'leave',room,target},{action:'delete',room:'bad'},{action:'restore',room,target,manage:true}])expect(()=>readChatManagementAction(input)).toThrow()
 })
 it('binds server details to the selected room and validates every permission and member',()=>{
  expect(readChatManagement(details,room)).toEqual(details)
  for(const patch of [{room:target},{canDelete:'true'},{members:[...details.members,...details.members]},{members:[{...details.members[0],canRemove:'true'}]}])expect(()=>readChatManagement({...details,...patch},room)).toThrow()
 })
 it('requires explicit owner/member permissions before presenting a shared deletion or removal',()=>{
  expect(chatManagementPrompt(details,{action:'delete',room}).button).toBe('Delete for everyone')
  expect(chatManagementPrompt(details,{action:'remove',room,target}).title).toBe('Remove Alex <Serve>?')
  expect(()=>chatManagementPrompt({...details,canDelete:false},{action:'delete',room})).toThrow()
  expect(()=>chatManagementPrompt(details,{action:'leave',room})).toThrow()
  expect(()=>chatManagementPrompt(details,{action:'remove',room:target,target})).toThrow()
 })
 it('never calls the database for an unsigned or malformed request',async()=>{
  auth.mockResolvedValue(null);expect((await GET(new Request(url+'?room='+room))).status).toBe(401)
  auth.mockResolvedValue({user:{id:owner}})
  for(const query of ['?room='+room+'&owner='+target,'?room='+room+'&room='+target,'?room=bad'])expect((await GET(new Request(url+query))).status).toBe(400)
  expect((await POST(post({action:'delete',room,owner:target}))).status).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
 })
 it('takes owner identity only from the verified session and disables database retries',async()=>{
  const response=await POST(post({action:'remove',room,target}))
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({ok:true,owner,room,action:'remove',target,releaseScope:'first-party'})
  expect(rpc).toHaveBeenCalledWith('native_chat_management',{p_owner:owner,p_room:room,p_action:'remove',p_target:target})
  expect(rpc.mock.results[0].value.retry).toHaveBeenCalledWith(false)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
 })
 it('returns a fresh capability snapshot and fails closed on missing access or bad database replies',async()=>{
  const reply=await GET(new Request(url+'?room='+room));expect(await reply.json()).toMatchObject({details,owner,room})
  rpc.mockReturnValue({retry:()=>Promise.resolve({data:{code:'forbidden'},error:null})});expect((await GET(new Request(url+'?room='+room))).status).toBe(403)
  rpc.mockReturnValue({retry:()=>Promise.resolve({data:{code:'ok',details:{...details,room:target}},error:null})});expect((await GET(new Request(url+'?room='+room))).status).toBe(503)
  rpc.mockReturnValue({retry:()=>Promise.resolve({data:null,error:{message:'private database detail'}})});const failure=await POST(post({action:'delete',room}));expect(failure.status).toBe(503);expect(JSON.stringify(await failure.json())).not.toContain('private database detail')
 })
})
describe('private inbox visibility',()=>{
 const store=new Map<string,string>()
 const storage={getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>{store.set(key,value)}}
 beforeEach(()=>{store.clear();vi.stubGlobal('localStorage',storage)})
 it('persists hide/restore for the account without changing pins or another account',()=>{
  const order=chatInboxOrder(owner);order.toggle('chat:'+room);order.hide('chat:'+room)
  expect(chatInboxOrder(owner).read()).toMatchObject({pinned:['chat:'+room],hidden:['chat:'+room]})
  expect(chatInboxOrder(target).read()).toEqual({sort:'sections',pinned:[]})
  const reloaded=chatInboxOrder(owner);reloaded.restore('chat:'+room)
  expect(reloaded.read()).toEqual({sort:'sections',pinned:['chat:'+room]})
 })
 it('preserves older saved preferences and discards malformed hidden keys',()=>{
  store.set('tenaceiq:chat-inbox-order:v1:'+owner,JSON.stringify({sort:'recent',pinned:['chat:'+room],hidden:[null,4,'chat:'+room,'chat:'+room,'x'.repeat(641)]}))
  expect(chatInboxOrder(owner).read()).toEqual({sort:'recent',pinned:['chat:'+room],hidden:['chat:'+room]})
 })
 it('keeps a private team hidden if its display name changes',()=>{
  const team={teamName:'Aces',leagueName:'Private team '+room,flight:'4.5'}
  expect(teamChatVisibilityKey(team)).toBe(teamChatVisibilityKey({...team,teamName:'Renamed Aces'}))
  expect(teamChatVisibilityKey({...team,chatRoomId:target})).not.toBe(teamChatVisibilityKey(team))
 })
 it('keeps preferences usable in-session when device storage is blocked',()=>{
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}})
  const order=chatInboxOrder(owner);order.hide('chat:'+room);expect(order.read().hidden).toEqual(['chat:'+room]);order.restore('chat:'+room);expect(order.read().hidden).toBeUndefined()
 })
})
