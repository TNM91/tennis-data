import {afterEach,describe,expect,it,vi} from 'vitest'
import {choicesFor,forgetWorkspaces,loadWorkspaces,memberships,refreshWorkspaces,saveWorkspaces,workspaceState} from '../../mobile/src/workspaces'
import type {FamilyState,FamilyLink} from '../family-contract'

const owner='01999999-3a64-4d40-a389-482061d14644'
const link:FamilyLink={id:'33333333-c179-4111-b89d-59378acef087',role:'guardian',status:'linked',
 school:'Ridge Academy',guardian:'gd•••@example.test',athlete:'ab•••@example.test',expires:'2099-06-30T11:00:00Z'}
const data:FamilyState={band:'adult',offices:[],links:[link]}
const two:FamilyState={...data,links:[link,{...link,id:'22222222-c179-4111-b89d-59378acef087',athlete:'cd•••@example.test'}]}
afterEach(()=>{forgetWorkspaces();vi.unstubAllGlobals()})

describe('Verified school workspaces',()=>{
 it('never offers school tools to uninvolved adults, unverified or restricted accounts',()=>{
  for(const band of ['unknown','under13','review','teen'] as const){
   expect(memberships({...data,band,offices:[{id:'forged',school:'Private'}]})).toEqual({spaces:[],pending:false})
  }
  expect(memberships({...data,links:[]})).toEqual({spaces:[],pending:false})
  expect(memberships({...data,links:[{...link,role:'office'}]}).spaces).toEqual([])
 })
 it('keeps approvals out of the workspace picker until the link is complete and removes it at expiry',()=>{
  expect(memberships({...data,links:[{...link,status:'guardian'}]})).toEqual({spaces:[],pending:true})
  expect(memberships(data,Date.parse(link.expires))).toEqual({spaces:[],pending:false})
  expect(memberships({...data,band:'teen',links:[{...link,role:'athlete'}]}).spaces[0].role).toBe('athlete')
 })
 it('distinguishes siblings at one school and ignores forged or hidden startup and calendar choices',()=>{
  const {spaces}=memberships(two)
  const [a,b]=spaces.map(s=>s.id)
  expect(choicesFor({hidden:[a],calendar:[a,b,b,'bad'],quiet:['stale'],start:a},spaces)).toEqual({hidden:[a],calendar:[b],quiet:[],start:''})
  expect(choicesFor({start:'unknown'},spaces).start).toBe('')
 })
 it('persists opaque settings only, isolates accounts and cannot bring revoked links back',async()=>{
  const store=new Map<string,string>()
  vi.stubGlobal('localStorage',{getItem:(key:string)=>store.get(key),setItem:(key:string,value:string)=>store.set(key,value)})
  await loadWorkspaces(owner,data)
  await saveWorkspaces(owner,{hidden:[],calendar:[link.id],quiet:[],start:link.id})
  expect([...store.values()].join('')).not.toMatch(/Ridge|example|guardian/)
  expect(workspaceState('someone-else').available).toBe(false)
  refreshWorkspaces(owner,{...data,links:[]})
  expect(workspaceState(owner).prefs.start).toBe('')
  await loadWorkspaces(owner,{...data,links:[]})
  expect(workspaceState(owner).visible).toEqual([])
 })
 it('discards unauthorized, unsupported or remotely hosted logos',()=>{
  const office={id:link.id,school:link.school}
  const forged={crests:{[link.id]:{image:'https://example.test/avatar.jpg',color:'forest' as const}}}
  expect(choicesFor(forged,memberships(data).spaces).crests).toBeUndefined()
  expect(choicesFor(forged,memberships({band:'adult',links:[],offices:[office]}).spaces).crests)
    .toEqual({[link.id]:{color:'forest'}})
 })
 it('keeps notification filters per guardian link and drops unknown categories and revoked scopes',()=>{
  const {spaces}=memberships(two)
  const [a,b]=spaces.map(space=>space.id)
  const prefs=choicesFor({mutedTopics:{[a]:['feedback','feedback','attendance'],[b]:['schedule'],invalid:['approvals']}},spaces)
  expect(prefs.mutedTopics).toEqual({[a]:['attendance','feedback'],[b]:['schedule']})
  expect(choicesFor(prefs,[spaces[1]]).mutedTopics).toEqual({[b]:['schedule']})
  expect(choicesFor(prefs,spaces.map(s=>({...s,role:'athlete'}))).mutedTopics).toBeUndefined()
  expect(choicesFor(JSON.parse(`{"mutedTopics":{"${a}":["bad",null],"${b}":"schedule"}}`),spaces).mutedTopics).toBeUndefined()
 })
 it('drops late reads after sign-out, even when the device store is slow',async()=>{
  let release!:(s:string)=>void
  vi.stubGlobal('localStorage',{getItem:()=>new Promise<string>(resolve=>{release=resolve})})
  const loading=loadWorkspaces(owner,data)
  forgetWorkspaces()
  release('{}');await loading
  expect(workspaceState(owner).available).toBe(false)
 })
})
