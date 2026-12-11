import type {SupabaseClient} from '@supabase/supabase-js'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import {openScheduleRequests} from '../../mobile/src/schedule-requests-view'
import type {ScheduleRequest,ScheduleRequestWrite,ScheduleRequestView} from '../../lib/native-schedule-requests'
const id=(n:number)=>'80000000-0000-4000-8000-'+String(n).padStart(12,'0')
const captain=id(1)
type Stored=ScheduleRequest&{requestedRevision:string}
export function installScheduleRequestsFixture(options:{organizer?:string;match?:string;league?:string}={}){
 const organizer=options.organizer??id(2),match=options.match??id(3),league=options.league??'tiq-native-league-'+id(4)
 const state={active:true,actor:captain,revision:'1'.repeat(32),records:[] as Stored[],writes:[] as ScheduleRequestWrite[],reads:0,loseReply:false,hold:false,release:()=>{},fail:false,closed:false,scheduled:'',paged:false,after:null as string|null}
 const client={auth:{getSession:async()=>({data:{session:{user:{id:state.actor},access_token:'fixture-only'}}})}} as unknown as SupabaseClient
 let receipt:string|null=null,panel:ReturnType<typeof openScheduleRequests>|null=null
 const snapshot=()=>({date:'2099-12-12',time:state.revision.startsWith('1')?'18:30':'19:30',endTime:'',facility:'Northside Tennis Club',court:'3',zone:'America/Chicago',status:state.closed?'completed':'coordinator_set'})
 function view(queue:boolean,resource:string,owner:string):ScheduleRequestView{const manager=owner===organizer;return {owner,source:'league',resource,queue,canRequest:!queue&&!manager&&!state.closed,more:false,next:null,receipt,requests:state.records.filter(r=>queue?r.state==='pending':manager||r.own).map(r=>({...r,own:owner===captain,changed:r.requestedRevision!==state.revision})),...(!queue?{confirmation:{owner,source:'league',resource:match,title:'Baseline Aces vs Rally Crew',revision:state.revision,snapshot:snapshot(),open:!state.closed,canAcknowledge:!manager,manager,acknowledged:false,previouslyAcknowledged:false,acknowledgedAt:null,groups:[]}}:{})}}
 const send:ScenarioSend=async options=>{
  const params=new URL(options.url).searchParams,queue=params.get('queue')==='1',resource=params.get('resource')!,owner=state.actor
  if(options.method==='POST'){
   const write=options.data as ScheduleRequestWrite;state.writes.push(structuredClone(write));receipt=null
   if(write.revision!==state.revision)return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:options.url}
   if(write.action==='create'){
    if(!state.records.some(r=>r.id===write.request))state.records.push({id:write.request,version:'2026-12-10T12:00:00Z',resource:match,title:'Baseline Aces vs Rally Crew',name:'Baseline Aces',requestedAt:'2026-12-10T12:00:00Z',state:'pending',reason:write.reason,availability:write.availability,reply:'',changed:false,own:true,requestedRevision:write.revision})
   }else{
    const row=state.records.find(r=>r.id===write.id)!;row.state=write.action==='withdraw'?'withdrawn':write.action==='resolve'?'resolved':'declined';row.reply=write.reply;row.version='2026-12-10T13:00:00Z'
   }
   receipt=write.request;if(state.loseReply){state.loseReply=false;throw Error('Lost reply after commit')}
  }else{state.reads++;if(state.fail)throw Error('Unavailable read');if(!params.get('receipt'))receipt=null}
  state.after=params.get('after');const current=view(queue,resource,owner)
  const data={ok:true,scope:'first-party',view:queue&&state.paged&&!state.after?{...current,requests:[],more:true,next:id(990)}:current}
  if(state.hold)await new Promise<void>(resolve=>{state.release=resolve})
  return {status:200,data,headers:{},url:options.url}
 }
 const actions=document.createElement('div');actions.innerHTML='<button id="request-player">Player schedule requests</button><button id="request-organizer">Organizer request queue</button>';document.querySelector('#app')!.append(actions)
 actions.querySelector<HTMLButtonElement>('#request-player')!.onclick=event=>{state.actor=captain;panel=openScheduleRequests(client,captain,'league',match,()=>state.active,send,event.currentTarget as HTMLElement)}
 actions.querySelector<HTMLButtonElement>('#request-organizer')!.onclick=event=>{state.actor=organizer;panel=openScheduleRequests(client,organizer,'league',league,()=>state.active,send,event.currentTarget as HTMLElement,{queue:true,onSchedule:resource=>{state.scheduled=resource}})}
 Object.assign(window,{requestFixture:{state,match,back:()=>panel?.back(),dispose:()=>panel?.dispose(),move:()=>{state.revision='2'.repeat(32)}}})
 return {sendAsOrganizer:async(options:Parameters<ScenarioSend>[0])=>{state.actor=organizer;return send(options)}}
}
