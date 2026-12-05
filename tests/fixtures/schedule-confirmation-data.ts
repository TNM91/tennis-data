import type {ScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
export function scheduleConfirmationFixture(allowedOwner:string){
 const state={reads:0,writes:[] as {revision:string}[],time:'18:30',revision:'1'.repeat(32),confirmedRevision:'',snapshot:{date:'2099-12-12',endTime:'20:00',facility:'Northside Tennis Club',court:'Court 3',zone:'America/Chicago',status:'scheduled'},hold:false,release:()=>{}}
 async function request(url:string,method:string,body:unknown,owner:string){
  const params=new URL(url,'https://www.tenaceiq.com').searchParams,source=params.get('source') as ScheduleAcknowledgement['source'],resource=params.get('resource')!
  if(method==='GET')state.reads++
  if(state.hold)await new Promise<void>(resolve=>{state.release=resolve})
  if(owner!==allowedOwner)return {status:403,data:{ok:false,code:'forbidden',scope:'first-party'}}
  const open=!['cancelled','completed'].includes(state.snapshot.status)&&(source==='practice'||!!state.snapshot.court)
  if(method==='POST'){
   const write=body as {revision:string};state.writes.push(write)
   if(!open)return {status:409,data:{ok:false,code:'closed',scope:'first-party'}}
   if(write.revision!==state.revision)return {status:409,data:{ok:false,code:'stale',scope:'first-party'}}
   state.confirmedRevision=state.revision
  }
  const confirmation:ScheduleAcknowledgement={owner,source,resource,title:source==='practice'?'Friday practice':'Baseline Aces vs Rally Crew',revision:state.revision,snapshot:{...state.snapshot,time:state.time},open,canAcknowledge:true,manager:false,acknowledged:state.confirmedRevision===state.revision,previouslyAcknowledged:!!state.confirmedRevision,acknowledgedAt:state.confirmedRevision?'2026-12-04T12:00:00Z':null,groups:[]}
  return {status:200,data:{ok:true,scope:'first-party',confirmation}}
 }
 return {state,request}
}
