import {it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {practiceCompletionRequest,type PracticeCompletionSend} from '../../mobile/src/practice-completion-data'
const owner='11111111-1111-4111-8111-111111111111',eventId='player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId='level-up-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',stamp='2026-11-24T12:00:00Z'
const item={id:eventId,title:'Serve practice',date:'2026-11-25',time:'18:30',location:'Courts',kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:stamp,updatedAt:stamp,practiceFocus:{cardId:'serve-target-call',target:'Seven of ten in.'}}
const session={id:sessionId,cardId:'serve-target-call',drillTitle:'Serve Target Call',rating:4,note:'Eight in.',elapsedSeconds:90,completedAt:stamp}
const wire=()=>({ok:true,owner,releaseScope:'first-party',item,completion:null,session:null,candidates:[session]})
const client=(who=()=>owner)=>({auth:{getSession:vi.fn(async()=>({data:{session:{user:{id:who()},access_token:'synthetic-token'}},error:null}))}} as unknown as SupabaseClient)
it('makes only deliberate private authenticated reads and validates the returned candidate',async()=>{
 const send=vi.fn<PracticeCompletionSend>(async()=>({status:200,data:wire(),headers:{},url:''}))
 expect((await practiceCompletionRequest(client(),owner,()=>true,eventId,'',undefined,send)).candidates).toEqual([session])
 expect(send).toHaveBeenCalledTimes(1);const [method,options]=send.mock.calls[0];expect(method).toBe('GET');expect(new URL(options.url).searchParams.get('event')).toBe(eventId)
 expect(options).toMatchObject({disableRedirects:true,headers:{Authorization:'Bearer synthetic-token','Cache-Control':'no-store'}})
})
it('accepts only the exact confirmed session and matching completion metadata',async()=>{
 const completion={state:'completed',sessionId,completedAt:stamp},write={eventId,sessionId,expectedUpdatedAt:stamp}
 const result={...wire(),item:{...item,practiceCompletion:completion},completion,session,candidates:[]}
 const send=vi.fn<PracticeCompletionSend>(async()=>({status:200,data:result,headers:{},url:''}))
 expect((await practiceCompletionRequest(client(),owner,()=>true,eventId,'',write,send)).completion).toEqual(completion)
 expect(send.mock.calls[0][0]).toBe('POST');expect(send.mock.calls[0][1].data).toEqual(write)
 for(const changed of [{owner:'other'},{completion:{...completion,sessionId:'level-up-cccccccc-cccc-4ccc-8ccc-cccccccccccc'}},{item},{releaseScope:'integrated'}]){
  const invalid:PracticeCompletionSend=async()=>({status:200,data:{...result,...changed},headers:{},url:''})
  await expect(practiceCompletionRequest(client(),owner,()=>true,eventId,'',write,invalid)).rejects.toThrow()
 }
})
it('rejects a late response after an account change or closed view',async()=>{
 let account=owner,open=true
 const send:PracticeCompletionSend=async()=>{account='other';return {status:200,data:wire(),headers:{},url:''}}
 await expect(practiceCompletionRequest(client(()=>account),owner,()=>true,eventId,'',undefined,send)).rejects.toThrow()
 account=owner
 const closed:PracticeCompletionSend=async()=>{open=false;return {status:200,data:wire(),headers:{},url:''}}
 await expect(practiceCompletionRequest(client(),owner,()=>open,eventId,'',undefined,closed)).rejects.toThrow()
})
it('reports HTTP failure instead of an empty list or a completed practice',async()=>{
 const send:PracticeCompletionSend=async()=>({status:503,data:{ok:false},headers:{},url:''})
 await expect(practiceCompletionRequest(client(),owner,()=>true,eventId,'',undefined,send)).rejects.toMatchObject({status:503})
})
