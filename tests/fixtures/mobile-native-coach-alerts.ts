import {createNativePush as actual} from '../../mobile/src/native-push'
import type {PushNotificationsPlugin} from '@capacitor/push-notifications'
import {currentNavigationOwner,refreshNavigationSession} from './mobile-navigation-client'
import {updateCoachThread} from './mobile-updates-client'
export const nativeCoachAlertFixture={enabled:false,writes:[] as boolean[],appWrites:[] as boolean[],tap:(owner=currentNavigationOwner())=>{void owner},receive:(owner=currentNavigationOwner(),kind='coach')=>{void owner;void kind}}
export function createNativePush(...[client,onOpen,deps={}]:Parameters<typeof actual>){
 const query=new URL(location.href).searchParams
 if(query.has('hit-alerts')){
  let saved:string|null=query.has('registered-alerts')?JSON.stringify({id:'55555555-5555-4555-8555-555555555555',secret:'a'.repeat(64),owner:currentNavigationOwner()}):null
  let register:(event:{value:string})=>void=()=>{}
  let tap:(event:{notification:{data:{href:string;recipient:string}}})=>void=()=>{}
  const pendingReads:(()=>void)[]=[]
  const state={available:!query.has('unavailable-alerts'),failRead:false,holdReads:false,reads:0,readOwners:[] as string[],permission:(query.has('registered-alerts')?'granted':'prompt') as 'granted'|'prompt'|'denied',prompts:0,registrations:0,unregistrations:0,writes:[] as boolean[],releaseReads:()=>{for(const release of pendingReads.splice(0))release()},tap:(href:string,recipient=currentNavigationOwner())=>tap({notification:{data:{href,recipient}}})}
  Object.assign(window,{hitAlertsFixture:state})
  const plugin={
   addListener:async(name:string,handler:never)=>{
    if(name==='registration')register=handler
    if(name==='pushNotificationActionPerformed'){
     tap=handler
     if(query.has('coldCoachActivity'))queueMicrotask(()=>{
      state.tap('/mylab?coachActivityNotice=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
      if(query.has('duplicateAuth'))refreshNavigationSession()
     })
    }
    return {remove:async()=>{}}
   },
   register:async()=>{state.registrations++;register({value:'b'.repeat(64)})},unregister:async()=>{state.unregistrations++},createChannel:async()=>{},
   checkPermissions:async()=>({receive:state.permission}),requestPermissions:async()=>{state.prompts++;state.permission='granted';return {receive:state.permission}},
  } as unknown as PushNotificationsPlugin
  return actual(client,onOpen,{...deps,platform:query.get('hit-alerts')==='android'?'android':'ios',plugin,clearDelivered:async()=>{},
   storage:{getItem:async()=>saved,setItem:async(_key,value)=>{saved=value},removeItem:async()=>{}},
   request:async(session,data)=>{
    if(data && typeof (data as {enabled?:boolean}).enabled==='boolean'){state.writes.push((data as {enabled:boolean}).enabled);return {ok:true,available:state.available}}
    state.reads++;state.readOwners.push(session.user.id)
    const available=state.available,failed=state.failRead
    if(state.holdReads)await new Promise<void>(resolve=>pendingReads.push(resolve))
    if(failed)throw Error('Synthetic notification status unavailable')
    return {ok:true,available}
   },
  })
 }
 if(!query.has('coachAlerts'))return actual(client,onOpen,deps)
 let registration:(event:{value:string})=>void=()=>{},saved=JSON.stringify({id:'55555555-5555-4555-8555-555555555555',secret:'a'.repeat(64),owner:currentNavigationOwner()})
 const payload=(recipient=currentNavigationOwner())=>({notification:{data:{recipient,href:'/messages?thread='+updateCoachThread}}})
 const plugin={addListener:async(name:string,fn:never)=>{if(name==='registration')registration=fn;if(name==='pushNotificationReceived')nativeCoachAlertFixture.receive=(user=currentNavigationOwner(),kind='coach')=>(fn as (event:unknown)=>void)({data:{recipient:user,href:kind==='team'?'/team-room?team=Baseline%20Aces&league=City%20League&flight=4.0':kind==='invalid'?'/messages?thread='+updateCoachThread+'&owner=other':'/messages?thread='+updateCoachThread}});if(name==='pushNotificationActionPerformed'){nativeCoachAlertFixture.tap=user=>(fn as (event:unknown)=>void)(payload(user));if(new URL(location.href).searchParams.has('coldCoach'))queueMicrotask(()=>{(fn as (event:unknown)=>void)(payload());if(new URL(location.href).searchParams.has('duplicateAuth'))refreshNavigationSession()})}return {remove:async()=>{}}},register:async()=>registration({value:'b'.repeat(64)}),unregister:async()=>{},checkPermissions:async()=>({receive:'granted'}),requestPermissions:async()=>({receive:'granted'})} as unknown as PushNotificationsPlugin
 return actual(client,onOpen,{...deps,platform:'ios',plugin,clearDelivered:async()=>{},setBadge:async()=>({applied:true}),storage:{getItem:async()=>saved,setItem:async(_key,value)=>{saved=value},removeItem:async()=>{}},request:async(_session,data)=>{if(data&&typeof (data as {enabled?:boolean}).enabled==='boolean')nativeCoachAlertFixture.appWrites.push((data as {enabled:boolean}).enabled);return {ok:true,available:true}}})
}
