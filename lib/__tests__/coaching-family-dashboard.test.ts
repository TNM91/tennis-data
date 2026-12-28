import {afterEach,expect,it} from 'vitest'
import {familyState,type FamilyLink,type FamilyState} from '../family-contract'
import type {SchoolPost} from '../school-dashboard'
import {supervisedHeading,supervisedLinks} from '../../mobile/src/family-directory'
import {scheduleAttention} from '../../mobile/src/guardian-brief'
import {familyAlertCount,forgetWorkspaces,loadWorkspaces,updateFamilyFeedback,workspaceState} from '../../mobile/src/workspaces'

const owner='c4fd631b-ba21-4af1-a594-2be9b4b9a246'
const office='09c4dd60-24b8-4e25-a72f-06d189a6d815'
const id='85290e19-357e-4de0-bba5-4d75589e335e'
const school='Central'
const link:FamilyLink={id,role:'guardian',status:'linked',school,lesson:false,guardian:'gg•••',athlete:'pp•••',expires:'2090-05-05T00:00:00Z'}
const state:FamilyState={band:'adult',offices:[{id:office,school}],links:[link]}
afterEach(()=>forgetWorkspaces())

it('keeps staff searches scoped to the assigned program and separates personal family links',()=>{
 const staff:FamilyLink={...link,role:'office',officeId:office,athlete:'A & B <C>'}
 const pending:FamilyLink={...staff,status:'guardian',lesson:true,officeId:owner}
 const access={...state,links:[link,staff,pending,{...staff,officeId:id},{...staff,expires:'2020-01-01'}]}
 expect(supervisedLinks(access,[],true)).toEqual([staff,pending])
 expect(supervisedLinks(access,[office,owner],true)).toEqual([])
 expect(supervisedLinks({...access,band:'teen'},[],true)).toEqual([])
 expect(supervisedHeading(staff)).toContain('A &amp; B &lt;C&gt;')
 expect(supervisedHeading(staff)).not.toContain('<C>')
})

it('accepts older family responses and rejects counts outside the active guardian scope',()=>{
 expect(familyState(state)).toEqual(state)
 for(const fields of [{calendarCount:61},{calendarCount:-1},{calendarCount:0.5},{officeId:office},
  {status:'guardian',calendarCount:1},{role:'office',calendarCount:1}]){
  expect(()=>familyState({...state,links:[{...link,...fields}]})).toThrow()
 }
})

it('clears only the current guardian’s notices and discards callbacks after sign-out',async()=>{
 await loadWorkspaces(owner,{...state,links:[{...link,feedback:2,calendarCount:1}]})
 const total=()=>workspaceState(owner).spaces.reduce((n,s)=>n+familyAlertCount(s),0)
 expect(total()).toBe(3)
 updateFamilyFeedback(office,id,0,0)
 expect(total()).toBe(3)
 updateFamilyFeedback(owner,id,0)
 expect(total()).toBe(1)
 updateFamilyFeedback(owner,id,0,0)
 expect(total()).toBe(0)
 forgetWorkspaces()
 updateFamilyFeedback(owner,id,2,1)
 expect(workspaceState(owner).spaces).toEqual([])
})

it('prioritizes unanswered events and unacknowledged changes, even for cancelled events with an earlier RSVP',()=>{
 const event:SchoolPost={id,topic:'practice',starts:link.expires,posted:'2026-12-01',answer:null,by:null,revision:0,seen:false,cancelled:false,totals:null}
 const cancellation:SchoolPost={...event,cancelled:true,answer:'going',by:'guardian',revision:1}
 const news:SchoolPost={...event,topic:'indoors',starts:null}
 expect(scheduleAttention([event,{...event,answer:'out'},cancellation,{...cancellation,seen:true},
  news,{...news,seen:true},{...news,cancelled:true}])).toEqual([event,cancellation,news])
})
