import {namedChatRoomId} from '../../lib/named-team-chat-rooms'
import {App} from '@capacitor/app'
import {Capacitor,CapacitorHttp,type PluginListenerHandle} from '@capacitor/core'
import {PushNotifications,type PushNotificationsPlugin} from '@capacitor/push-notifications'
import type {Session,SupabaseClient} from '@supabase/supabase-js'
import type {SupportedStorage} from '@supabase/auth-js'
import {getNativeAuthStorage} from '../../lib/native-auth-storage'
import {teamChatMessageId} from '../../lib/team-chat-cursor'
import {nativeNotificationCleanup} from './native-notification-cleanup'
import type {TeamChatDestination} from './team-room-data'
import {firstPartyBuild} from './build-scope'
import {pushCoachDestination} from './coach-alert-handoff'
import {coachActivityHeader, coachActivityVersion, readCoachActivityPush} from '../../lib/coach-activity'
import type {ChatUnread} from './chat-unread'
import {readAppLink} from './app-links'
import {androidPushToken} from '../../lib/native-activity-push-token'
import {readScorePush,scorePushHeader} from '../../lib/match-score-alerts'
import {groupPracticePushHeader} from '../../lib/group-practice-contract'
import {partnerPracticeHeader} from '../../lib/partner-practice'
import {readGuardianAlert,validPhoneChoices,type PhoneChoices,type GuardianDeviceAction} from '../../lib/guardian-alert'
import {updateId} from '../../lib/native-updates-contract'
type Installation={id:string;secret:string;owner:string}
type PushReply={ok:boolean;available?:boolean}
export function pushTeamDestination(data:unknown,userId:string):TeamChatDestination|null {
 const row=data && typeof data==='object'?data as Record<string,unknown>:{}
 if(row.recipient!==userId || typeof row.href!=='string' || !row.href.startsWith('/team-room?') || row.href.length>1200)return null
 const url=new URL(row.href,'https://www.tenaceiq.com')
 if(url.origin!=='https://www.tenaceiq.com' || url.pathname!=='/team-room' || url.hash)return null
 const teamName=url.searchParams.get('team') || '',leagueName=url.searchParams.get('league') || '',flight=url.searchParams.get('flight') || ''
 if(!teamName || !leagueName || [teamName,leagueName,flight].some(value=>value.length>200))return null
 const chatRoomId=url.searchParams.get('chatRoom');if(chatRoomId!==null&&!namedChatRoomId(chatRoomId))return null
 const messageId=url.searchParams.get('message');if(url.searchParams.getAll('message').length>1||messageId!==null&&!teamChatMessageId(messageId))return null
 return {teamName,leagueName,flight,...(messageId?{messageId}:{}),...(chatRoomId?{chatRoomId}:{})}
}
export function pushHitDestination(data:unknown,userId:string):string|null {
 const row=data&&typeof data==='object'?data as Record<string,unknown>:{}
 if(row.recipient!==userId||typeof row.href!=='string'||!row.href.startsWith('/chats?'))return null
 const href='https://www.tenaceiq.com'+row.href,link=readAppLink(href)
 return link?.kind==='player-chat'&&(link.hit||link.practice)?href:null
}
export async function nativePushRequest(session:Session,data?:unknown,transport=CapacitorHttp,hits=firstPartyBuild,platform=Capacitor.getPlatform()):Promise<PushReply>{
 const options={url:'https://www.tenaceiq.com/api/mobile/'+(hits?platform==='android'?'first-party/android-alerts':'first-party/hit-alerts':'push'),headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',...(hits?{[coachActivityHeader]:coachActivityVersion,[groupPracticePushHeader]:'1',[scorePushHeader]:'1',[partnerPracticeHeader]:'1'}:{})},responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:12000}
 const response=data===undefined?await transport.get(options):await transport.post({...options,data})
 if(response.status!==200 || response.data?.ok!==true)throw Error('Notification settings could not be saved.')
 return response.data
}
export function createNativePush(client:SupabaseClient,onOpen:(scope:TeamChatDestination)=>void,deps:{platform?:string;plugin?:PushNotificationsPlugin;storage?:SupportedStorage;clearDelivered?:()=>Promise<void>;setBadge?:(count:number)=>Promise<{applied:boolean}>;request?:(session:Session,data?:unknown)=>Promise<PushReply>;onCoachOpen?:(conversation:string,owner:string)=>void;onCoachActivityOpen?:(notice:string,owner:string)=>void;guardianPost?:typeof CapacitorHttp.post;onGuardianReceive?:(key:string,owner:string)=>void;onGuardianOpen?:(key:string,owner:string)=>void;onScoreOpen?:(notice:string,owner:string)=>void;onHitOpen?:(href:string,owner:string)=>void;onReceive?:(owner:string)=>void;mountCoachAlerts?:(host:HTMLElement)=>{dispose:()=>void}|void}={}) {
 const hitAlerts=firstPartyBuild
 const platform=deps.platform || Capacitor.getPlatform(),android=platform==='android'&&hitAlerts,supported=platform==='ios'||android
 const phone=android?'Android phone':'iPhone'
 const storageKey=android?'native-android-hit-push-installation-v1':hitAlerts?'native-hit-push-installation-v1':'native-push-installation-v1'
 const alertName=hitAlerts?'app notifications':'chat notifications'
 const plugin=deps.plugin || PushNotifications,storage=deps.storage || (supported?getNativeAuthStorage():undefined),request=deps.request || ((session:Session,data?:unknown)=>nativePushRequest(session,data,CapacitorHttp,hitAlerts,platform))
 const clearDelivered=deps.clearDelivered || (android?()=>plugin.removeAllDeliveredNotifications():()=>nativeNotificationCleanup.clearDelivered()),setBadge=deps.setBadge || (count=>nativeNotificationCleanup.setBadge({count}))
 let disposed=false,resumeHandle:PluginListenerHandle|null=null,initialized=false,current:Session|null=null,version=0,installation:Installation|null=null,available=false,busy=false,statusRetry=false,notice='Checking '+alertName+'…',actionHandle:PluginListenerHandle|null=null,receiptHandle:PluginListenerHandle|null=null
 type View={host:HTMLElement;coach?:{dispose:()=>void}}
 // Settings and Chats share one registration queue; closing a view never revokes alerts.
 const views=new Map<HTMLElement,View>()
 const removeView=(view:View)=>{if(views.get(view.host)!==view)return;views.delete(view.host);view.coach?.dispose();view.host.replaceChildren()}
 let pendingAction:unknown=null
 let chain:Promise<unknown>=Promise.resolve()
 const enqueue=<T>(task:()=>Promise<T>)=>{const result=chain.then(task,task);chain=result.catch(()=>{});return result}
 const valid=(user:string,epoch:number)=>!disposed && current?.user.id===user && epoch===version
 let badgeCount:number|null=null,badgeApplied:number|null=null,badgeQueued=false,badgeRevision=0,badgeStopped=false,badgeWarned=false
 // Share registration/logout's queue: an older badge write must finish before cleanup.
 const scheduleBadge=()=>{
  if(!supported||disposed||badgeStopped||badgeQueued||badgeCount===null||badgeCount===badgeApplied||!current)return
  const user=current.user.id,epoch=version
  badgeQueued=true
  void enqueue(async()=>{
   const ticket=badgeRevision,count=badgeCount
   try{
    if(disposed||badgeStopped||!valid(user,epoch)||installation?.owner!==user||count===null||count===badgeApplied)return
    const result=await setBadge(count)
    if(!disposed&&!badgeStopped&&valid(user,epoch)&&installation?.owner===user){badgeApplied=result?.applied===true?count:null;if(result?.applied===true)badgeWarned=false}
   }catch{if(!disposed&&valid(user,epoch)){badgeApplied=null;if(!badgeWarned){badgeWarned=true;console.warn('native_chat_badge_unavailable')}}}
   finally{badgeQueued=false;if(ticket!==badgeRevision||epoch!==version)scheduleBadge()}
  })
 }
 const clearAlerts=async()=>{await clearDelivered();badgeApplied=null}
 const render=()=>{
  for(const view of views.values()){
  const host=view.host
  if(!host.isConnected){removeView(view);continue}
  view.coach?.dispose();view.coach=undefined
  host.replaceChildren()
  if(!supported||!current||disposed)continue
  const user=current.user.id,epoch=version
  if(host.tagName==='DIV'&&!host.hasAttribute('role'))host.setAttribute('role','region')
  host.setAttribute('aria-label',hitAlerts?'Practice & coaching alerts':'Chat notifications')
  const title=document.createElement('h2');title.textContent=hitAlerts?'Practice & coaching alerts':'Chat notifications'
  const text=document.createElement('p');text.textContent=hitAlerts?'Get reminders for hitting plans and group practices you join. Match Day alerts cover score reviews, corrections and approvals. Choose coaching activity alerts below. '+(android?'Android notification settings control':'iPhone Settings controls')+' banners and sounds.':'Allow chat notifications on this iPhone. iPhone Settings controls banners, sounds and badges. Team and room mute settings still apply. Coach & player alerts are a separate choice below. Message text stays private.'
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent=notice
  const checking=installation?.owner!==user&&!available
  const button=document.createElement('button');button.type='button';button.className='secondary';button.disabled=busy;button.textContent=installation?.owner===user?'Turn off '+alertName:checking?'Check '+alertName:'Enable '+alertName
  button.onclick=()=>{if(disposed||busy||!host.isConnected||views.get(host)!==view||!valid(user,epoch))return;if(checking){checkStatus();return}busy=true;render();void enqueue(async()=>{try{if(!current||!valid(user,epoch))return;if(installation?.owner===user)await disable(current);else await enable(true)}catch{if(valid(user,epoch))notice='Couldn’t save '+alertName+'. Check your connection and try again.'}finally{if(valid(user,epoch)){busy=false;render()}}})}
  host.append(title,text,status,button)
  if((statusRetry||!available)&&installation?.owner===user){const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='Check notification status';retry.disabled=busy;retry.onclick=()=>{if(host.isConnected&&views.get(host)===view&&valid(user,epoch))checkStatus()};host.append(retry)}
  if(deps.mountCoachAlerts){const coach=document.createElement('section');host.append(coach);const mounted=deps.mountCoachAlerts(coach);if(mounted)view.coach=mounted}
  }
 }
 const load=async()=>{
  if(installation)return installation
  if(!storage)throw Error('Secure storage unavailable')
  const saved=await storage.getItem(storageKey)
  if(saved){const parsed=JSON.parse(saved) as Installation;if(!/^[a-f0-9-]{36}$/i.test(parsed.id) || !/^[a-f0-9]{64}$/.test(parsed.secret) || typeof parsed.owner!=='string')throw Error('Invalid secure installation');installation=parsed}
  else{installation={id:crypto.randomUUID(),secret:Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join(''),owner:''};await storage.setItem(storageKey,JSON.stringify(installation))}
  return installation
 }
 const save=async()=>{if(storage && installation)await storage.setItem(storageKey,JSON.stringify(installation))}
 // Opening settings or checking availability never prompts, registers or revokes alerts.
 const checkStatus=()=>{
  if(disposed||!supported||!current||busy)return
  const session=current,epoch=version
  busy=true;statusRetry=false;notice='Checking '+alertName+'…';render()
  void enqueue(async()=>{
   try{
    if(!valid(session.user.id,epoch))return
    const device=await load()
    if(!valid(session.user.id,epoch))return
    const result=await request(session)
    if(!valid(session.user.id,epoch))return
    available=result.available===true
    if(!available){statusRetry=true;notice=hitAlerts?'App notifications are unavailable right now.':'Chat notifications are being prepared. Check again soon.';return}
    if(device.owner!==session.user.id){notice='Choose Enable '+alertName+' when you’re ready.';return}
    const permission=await plugin.checkPermissions()
    if(!valid(session.user.id,epoch))return
    statusRetry=permission.receive!=='granted'
    notice=permission.receive==='granted'
     ?hitAlerts?'App notifications are on for this '+phone+'.':'Chat notifications are on for this iPhone. Mute, block and account choices still apply.'
     :'Allow notifications for TenAceIQ in '+(android?'Android notification settings':'iPhone Settings')+', then check again.'
   }catch{if(valid(session.user.id,epoch)){available=false;statusRetry=true;notice='Couldn’t check '+alertName+'. Check your connection and try again.'}}
   finally{if(valid(session.user.id,epoch)){busy=false;render()}}
  })
 }
 const disable=async(session:Session)=>{
  const device=await load()
  await request(session,{installationId:device.id,secret:device.secret,enabled:false})
  await plugin.unregister()
  await clearAlerts()
  device.owner='';await save();notice=hitAlerts?'App notifications are off on this '+phone+'.':'Chat notifications are off on this iPhone. Your Coach alert choice stays saved.'
 }
 const getToken=async()=>{
  let done=false,timer:ReturnType<typeof setTimeout>|undefined,resolveToken:(token:string)=>void=()=>{},rejectToken:()=>void=()=>{}
  const result=new Promise<string>((resolve,reject)=>{resolveToken=resolve;rejectToken=()=>reject(Error('Registration unavailable'))})
  const handles:PluginListenerHandle[]=[]
  try{
   handles.push(await plugin.addListener('registration',token=>{if(!done && (android?androidPushToken(token.value):/^[a-f0-9]{64,256}$/i.test(token.value))){done=true;resolveToken(android?token.value:token.value.toLowerCase())}}))
   handles.push(await plugin.addListener('registrationError',()=>{if(!done){done=true;rejectToken()}}))
   timer=setTimeout(()=>{if(!done){done=true;rejectToken()}},12000)
   // Attach rejection handling before a synchronous native registration callback.
   const registered=Promise.all([result,plugin.register()]).then(([token])=>token)
   return await registered
  }finally{done=true;if(timer)clearTimeout(timer);await Promise.all(handles.map(handle=>handle.remove()))}
 }
 const enable=async(prompt:boolean)=>{
  const session=current,epoch=version
  if(!session)return
  const device=await load(),capabilities=await request(session)
  if(!valid(session.user.id,epoch))return
  available=capabilities.available===true
  if(!available){notice=hitAlerts?'App notifications are unavailable right now.':'Chat notifications are being prepared. Check again soon.';return}
  let permission=await plugin.checkPermissions()
  if(prompt && permission.receive==='prompt')permission=await plugin.requestPermissions()
  if(!valid(session.user.id,epoch))return
  if(permission.receive!=='granted'){
   if(device.owner===session.user.id)await disable(session)
   notice=permission.receive==='denied'?'Allow notifications for TenAceIQ in '+(android?'Android notification settings':'iPhone Settings')+', then try again.':'Choose Enable '+alertName+' when you’re ready.';return
  }
  if(android)await plugin.createChannel({id:'tenaceiq_activity',name:'Tennis activity',description:'Match Day scores, hitting reminders and coaching updates',importance:4,visibility:0})
  if(!valid(session.user.id,epoch))return
  const token=await getToken()
  if(!valid(session.user.id,epoch)){await plugin.unregister();return}
  // No token, device secret or message text is logged or stored in browser storage.
  await request(session,{installationId:device.id,secret:device.secret,token,enabled:true})
  device.owner=session.user.id;await save()
  if(!valid(session.user.id,epoch)){await disable(session);return}
  statusRetry=false
  notice=hitAlerts?'App notifications are on for this '+phone+'.':'Chat notifications are on for this iPhone. Mute, block and account choices still apply.'
  if(prompt)badgeStopped=false
  badgeApplied=null;scheduleBadge()
 }
 const openAlert=(data:unknown,user:string)=>{
  const family=hitAlerts&&readGuardianAlert(data,user)
  if(family){deps.onGuardianOpen?.(family,user);return}
  const activity=readCoachActivityPush(data,user);if(activity){deps.onCoachActivityOpen?.(activity,user);return}
  if(hitAlerts){const score=readScorePush(data,user);if(score){deps.onScoreOpen?.(score,user);return}const href=pushHitDestination(data,user);if(href)deps.onHitOpen?.(href,user);return}
  const scope=pushTeamDestination(data,user);if(scope)onOpen(scope);else{const conversation=pushCoachDestination(data,user);if(conversation)deps.onCoachOpen?.(conversation,user)}
 }
 if(supported)void plugin.addListener('pushNotificationActionPerformed',event=>{if(disposed)return;if(!initialized){const data=event.notification.data;pendingAction={recipient:data?.recipient,href:data?.href};return}const session=current;if(session)openAlert(event.notification.data,session.user.id)}).then(handle=>{if(disposed)void handle.remove();else actionHandle=handle}).catch(()=>{})
 if(supported)void plugin.addListener('pushNotificationReceived',notification=>{const user=current?.user.id;if(disposed||!initialized||!user||installation?.owner!==user)return;const family=hitAlerts&&readGuardianAlert(notification?.data,user);if(family){deps.onGuardianReceive?.(family,user);return}if(readCoachActivityPush(notification?.data,user)||(hitAlerts?readScorePush(notification?.data,user)||pushHitDestination(notification?.data,user):pushTeamDestination(notification?.data,user)||pushCoachDestination(notification?.data,user)))deps.onReceive?.(user)}).then(handle=>{if(disposed)void handle.remove();else receiptHandle=handle}).catch(()=>{if(!disposed)console.warn('native_chat_receipt_listener_unavailable')})
 if(supported && !deps.platform)void App.addListener('appStateChange',state=>{if(!state.isActive || busy || !current || installation?.owner!==current.user.id || disposed)return;void enqueue(async()=>{busy=true;try{await enable(false)}catch{notice='Couldn’t refresh '+alertName+'. Check your connection and try again.'}finally{busy=false;render()}})}).then(handle=>{if(disposed)void handle.remove();else resumeHandle=handle}).catch(()=>{})
 return {
  hasPendingGuardian(owner:string){return hitAlerts&&!!readGuardianAlert(pendingAction,owner)},
  guardianDevice:supported&&hitAlerts?(owner:string,action:GuardianDeviceAction,target:string,choices?:PhoneChoices)=>{
   const epoch=version
   return enqueue(async()=>{
    if(!valid(owner,epoch)||!updateId(target))throw Error()
    const device=await load()
    if(device.owner!==owner)return null
    const {data,error}=await client.auth.getSession()
    if(error||!valid(owner,epoch)||data.session?.user.id!==owner)throw Error()
    const response=await (deps.guardianPost??CapacitorHttp.post)({url:'https://www.tenaceiq.com/api/mobile/family/alerts',
     headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
     responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:12000,
     data:{action,target,...(choices?{choices}:{}),secret:device.secret,installationId:device.id}})
    const result=response.data
    if(response.status===429&&action==='test')throw Error('test_limited')
    if(!valid(owner,epoch)||response.status!==200||result?.ok!==true||result.owner!==owner||
       !updateId(result.scope)||typeof result.enabled!=='boolean'||
       (action==='open'?!result.enabled:result.scope!==target)||
       (action==='enable'&&!result.enabled)||(action==='disable'&&result.enabled))throw Error()
    if(['settings','save','test'].includes(action)&&!validPhoneChoices(result.choices))throw Error()
    return {scope:result.scope as string,enabled:result.enabled as boolean,...(validPhoneChoices(result.choices)?{choices:result.choices}:{})}
   })
  }:undefined,
  mount(element:HTMLElement){
   if(disposed||!supported){element.hidden=true;return {dispose:()=>{}}}
   const previous=views.get(element);if(previous)removeView(previous)
   const view:View={host:element};views.set(element,view)
   if(current&&!busy)checkStatus();else render()
   return {dispose:()=>removeView(view)}
  },
  setSession(session:Session|null){
   if(disposed)return
   const previous=current;current=session
   if(initialized && previous?.user.id===session?.user.id)return
   initialized=true
   const pending=pendingAction;pendingAction=null
   const epoch=++version
   if(session && pending)openAlert(pending,session.user.id)
   statusRetry=false
   badgeCount=null;badgeApplied=null;badgeRevision++;badgeStopped=false;badgeWarned=false
   if(!supported)return
   void enqueue(async()=>{
    try{
     const device=await load()
     if(previous && previous.user.id!==session?.user.id && device.owner===previous.user.id){try{await disable(previous)}catch{await plugin.unregister();await clearAlerts()}}
     if(!session){await plugin.unregister();await clearAlerts();return}
     if(!valid(session.user.id,epoch))return
     busy=true;render()
     if(device.owner===session.user.id)await enable(false)
     else{if(!hitAlerts){await plugin.unregister();await clearAlerts()}const result=await request(session);if(valid(session.user.id,epoch)){available=result.available===true;notice=available?'Choose Enable '+alertName+' when you’re ready.':hitAlerts?'App notifications are unavailable right now.':'Chat notifications are being prepared. Check again soon.'}}
    }catch{if(!disposed&&epoch===version){available=false;notice='Can’t check '+alertName+'. Try again when you’re connected.'}}finally{if(!disposed&&epoch===version){busy=false;render()}}
   })
  },
  syncBadge(value:ChatUnread|null){
   if(hitAlerts||!supported||disposed||!current||value?.owner!==current.user.id||value.coach?.available!==true||![value.total,value.coach.total].every(n=>Number.isInteger(n)&&n>=0&&n<=100))return
   badgeCount=Math.min(100,value.total+value.coach.total);badgeRevision++;scheduleBadge()
  },
  beforeSignOut(expectedOwner=current?.user.id){if(current?.user.id===expectedOwner)badgeStopped=true;return enqueue(async()=>{try{if(!supported)return;if(!current){if(expectedOwner)throw Error('Account changed');return}if(current.user.id!==expectedOwner)throw Error('Account changed');const {data,error}=await client.auth.getSession();if(error||current?.user.id!==expectedOwner||data.session?.user.id!==expectedOwner)throw Error('Sign in again before changing alerts');const device=await load();if(current?.user.id!==expectedOwner)throw Error('Account changed');if(device.owner===expectedOwner)await disable(data.session);else if(!hitAlerts){await plugin.unregister();await clearAlerts()}}catch(error){if(current?.user.id===expectedOwner){badgeStopped=false;scheduleBadge()}throw error}})},
  isEnabled(){return !disposed&&Boolean(current&&installation?.owner===current.user.id)&&!busy},
  supportsCoachAlerts(){return supported},
  dispose(){disposed=true;version++;current=null;badgeCount=null;badgeRevision++;for(const view of views.values())removeView(view);void actionHandle?.remove();void receiptHandle?.remove();void resumeHandle?.remove()},
 }
}
