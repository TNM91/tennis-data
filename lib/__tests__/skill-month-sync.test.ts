import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readSkillBook,type SkillBook} from '../tiq-skill-goals'
import type {CoachSend} from '../../mobile/src/coach-workspace-data'
import {accountSkillGoals,ProgressChanged} from '../../mobile/src/tiq-private-sync'
import {confirmSkillGoals,previewSkillGoals,SkillCalendarChanged} from '../../mobile/src/skill-month-sync'
import {skillMonthKey} from '../../mobile/src/skill-month'
import {coachGoalOffers} from '../../mobile/src/skill-month-coach'
import type {TrainingCoachWork} from '../../mobile/src/training-inbox-data'

const today='2026-12-10',month='2026-12',now=new Date(today+'T12:00:00')
const owner='player',key=skillMonthKey(owner),other=skillMonthKey('other')
const serve={skill:'serve' as const,target:3,days:['2026-12-02']}
const store=new Map<string,string>()
const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'auth'}}})}} as SupabaseClient
const copy=(items:SkillBook)=>({items,revision:crypto.randomUUID(),savedAt:now.toISOString()})
const ok=(items:SkillBook,id=owner)=>({headers:{},url:'',status:200,data:{ok:true,owner:id,collection:'skill-goals',releaseScope:'first-party',copy:copy(items)}})
const live=()=>true

beforeEach(()=>{
 vi.useFakeTimers().setSystemTime(now)
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)})
})
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})

it('limits each private month to one skill, a feasible target and real, unique dates',()=>{
 for(const invalid of [null,[],{...serve,notes:'note'},{...serve,coach:'coach'},{...serve,tier:'Gold'},
  {...serve,target:0},{...serve,target:3.2},{...serve,target:32},{...serve,skill:'other'},
  {...serve,days:[today,today]},{...serve,days:['2026-12-32']},{...serve,days:['2026-11-01']}]){
  expect(()=>readSkillBook({[month]:invalid})).toThrow()
 }
 expect(()=>readSkillBook({'2026-02':{...serve,target:29,days:[]}})).toThrow()
 expect(()=>readSkillBook({'2026-13':serve})).toThrow()
 expect(()=>readSkillBook(Object.fromEntries(Array.from({length:121},(_,i)=>[(2000+i)+'-01',{...serve,days:[]}])))).toThrow()
 expect(()=>previewSkillGoals(owner,copy({[month]:{...serve,days:['2026-12-11']}}))).toThrow(SkillCalendarChanged)
 store.set(key,'bad')
 expect(()=>previewSkillGoals(owner,null)).toThrow()
})

it('combines overlapping dates once and keeps other months and accounts separate',async()=>{
 const otherMonth={'2026-11':{skill:'net' as const,target:1,days:['2026-11-01']}}
 store.set(key,JSON.stringify({[month]:serve}))
 store.set(other,'other data')
 const remote=copy({...otherMonth,[month]:{...serve,days:['2026-12-01','2026-12-02']}})
 const preview=previewSkillGoals(owner,remote)
 expect(preview.changes.map(change=>change.source)).toEqual(['both','account'])
 const send:CoachSend=async(method,options)=>{
  expect(method).toBe('GET')
  expect(options.url).toContain('tiq-progress?collection=skill-goals')
  const result=ok(remote.items)
  result.data.copy=remote
  return result
 }
 await confirmSkillGoals(client,live,preview,new Map(),send)
 expect(JSON.parse(store.get(key)!)).toEqual(remote.items)
 expect(store.get(other)).toBe('other data')
})

it('requires a choice for each conflict and never counts one drill toward another',async()=>{
 store.set(key,JSON.stringify({[month]:serve}))
 const otherSkill=copy({[month]:{skill:'rally',target:4,days:[today]}})
 const preview=previewSkillGoals(owner,otherSkill)
 expect(preview.resolve(new Map())).toBeNull()
 expect(preview.resolve(new Map([[month,'account']]))).toEqual(otherSkill.items)
 const differentTarget=previewSkillGoals(owner,copy({[month]:{...serve,target:5,days:[today]}}))
 const items={[month]:{...serve,days:[...serve.days,today]}}
 const send:CoachSend=async(method,options)=>{
  expect(method).toBe('POST')
  expect(options.data).toEqual({kind:'save',expected:differentTarget.copy?.revision,items})
  return ok(items)
 }
 await confirmSkillGoals(client,live,differentTarget,new Map([[month,'device']]),send)
 expect(JSON.parse(store.get(key)!)).toEqual(items)
})

it('declines stale revisions, stale screens, wrong owners and mismatched server copies',async()=>{
 store.set(key,JSON.stringify({[month]:serve}))
 const preview=previewSkillGoals(owner,null)
 const items={[month]:serve}
 await expect(accountSkillGoals(client,'other',live,undefined,async()=>ok(items))).rejects.toThrow()
 for(const send of [async()=>ok(items,'other'),async()=>ok({}),async()=>({...ok(items),status:409}),
  async()=>({...ok(items),data:{...ok(items).data,collection:'reviews'}})]){
  await expect(confirmSkillGoals(client,live,preview,new Map(),send)).rejects.toThrow()
 }
 const restored=previewSkillGoals(owner,copy(items))
 await expect(confirmSkillGoals(client,live,restored,new Map(),async()=>ok(items))).rejects.toThrow(ProgressChanged)
 const send=vi.fn()
 await expect(confirmSkillGoals(client,()=>false,preview,new Map(),send)).rejects.toThrow(ProgressChanged)
 store.set(key,'{}')
 await expect(confirmSkillGoals(client,live,preview,new Map(),send)).rejects.toThrow(ProgressChanged)
 expect(send).not.toHaveBeenCalled()
 expect(store.get(key)).toBe('{}')
})

it('offers only a current, open and correctly linked coach drill for personal tracking',()=>{
 const reviewDate='2026-12-14'
 const assignment={cardId:'serve-target-call',tiqGrowth:{version:1,skill:'serve',target:'Aim wide.',sessions:3,reviewDate}}
 const row={id:'practice',studentLinkId:'student',status:'assigned' as const,assignment,title:'Serve',focus:'Serve',dueDate:reviewDate,updatedAt:now.toISOString()}
 const work:TrainingCoachWork={links:[{id:'student',identitySlug:'',status:'active'}],assignments:[row]}
 expect(coachGoalOffers(work,now)[0]).toMatchObject({id:row.id,skill:{id:'serve'},block:assignment.tiqGrowth})
 expect(coachGoalOffers(null,now)).toEqual([])
 expect(coachGoalOffers({...work,links:[]},now)).toEqual([])
 expect(coachGoalOffers({...work,links:[{...work.links[0],status:'paused'}]},now)).toEqual([])
 expect(coachGoalOffers(work,new Date('2026-12-15T12:00:00'))).toEqual([])
 for(const update of [{status:'completed' as const},{dueDate:today},{assignment:{...assignment,cardId:'bad'}},
  {assignment:{...assignment,coachReview:{}}},{assignment:{...assignment,playerCheckIn:{}}}]){
  expect(coachGoalOffers({...work,assignments:[{...row,...update}]},now)).toEqual([])
 }
})
