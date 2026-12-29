import {type LocalNotificationsPlugin,Weekday} from '@capacitor/local-notifications'
import {recapDevice} from './recap-device'
import {firstPartyBuild} from './build-scope'

const reminderId=771040
const reminderKey='tiq:sunday-reminder:v1'
const hours=new Map([[9,'9 AM'],[12,'Noon'],[18,'6 PM'],[20,'8 PM']])
type Choice={owner:string;token:string;hour:number}
type Plugin=Pick<LocalNotificationsPlugin,'checkPermissions'|'requestPermissions'|'getPending'|'schedule'|'cancel'|'addListener'>
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type State={hour?:number;denied?:boolean;error?:boolean}

// A single repeating reminder belongs to this phone's active account. The OS
// only receives generic copy and an opaque tap token, never the player's ID.
export function createRecapReminders(plugin:Plugin,storage:()=>Store){
 let owner:string|null|undefined
 let pending:{token:string;time:number}|undefined
 let queue=Promise.resolve()
 const serial=<T>(job:()=>Promise<T>)=>{
  const run=queue.then(job)
  queue=run.then(()=>{},()=>{})
  return run
 }
 const read=():Choice|undefined=>{
  const value=JSON.parse(storage().getItem(reminderKey)??'null')
  if(value&&typeof value.owner==='string'&&typeof value.token==='string'&&value.token&&hours.has(value.hour))return value
 }
 const cancel=async()=>{
  await plugin.cancel({notifications:[{id:reminderId}]})
  storage().removeItem(reminderKey)
 }
 const scheduled=async()=> (await plugin.getPending()).notifications.some(item=>item.id===reminderId)
 const inspect=async(user:string):Promise<State>=>{
  const value=read()
  if(!value||value.owner!==user)return (await plugin.checkPermissions()).display==='denied'?{denied:true}:{}
  if(!await scheduled()){storage().removeItem(reminderKey);return {}}
  return {hour:value.hour,denied:(await plugin.checkPermissions()).display!=='granted'}
 }
 return {
  listen:(resume:()=>void)=>plugin.addListener('localNotificationActionPerformed',({notification})=>{
   const token=notification?.extra?.recap
   if(notification?.id!==reminderId||typeof token!=='string'||!token)return
   pending={token,time:Date.now()}
   resume()
  }),
  pendingOwner(){
   if(!pending||Date.now()-pending.time>=600000)return
   try{
    const value=read()
    if(value?.token===pending.token)return value.owner
   }catch{/* Never route a tap if the active account cannot be confirmed. */}
  },
  consume(){pending=undefined},
  setOwner(next:string|null){
   if(owner===next)return queue
   if(owner!==undefined)pending=undefined
   owner=next
   return serial(async()=>{
    let value:Choice|undefined
    try{value=read()}catch{await cancel();return}
    // A native schedule can outlive cleared web storage.
    if(value?value.owner!==next:await scheduled())await cancel()
   }).catch(()=>{pending=undefined})
  },
  status:(user:string)=>serial(async():Promise<State>=>user===owner?inspect(user):{}).catch(()=>({error:true} as State)),
  change:(user:string,hour:number|null)=>serial(async():Promise<State>=>{
   if(user!==owner||!user)throw Error()
   if(hour===null){pending=undefined;await cancel();return {}}
   if(!hours.has(hour))throw Error()
   let permission=await plugin.checkPermissions()
   if(user!==owner)throw Error()
   if(permission.display==='prompt'||permission.display==='prompt-with-rationale')permission=await plugin.requestPermissions()
   if(user!==owner)throw Error()
   if(permission.display!=='granted')return {...await inspect(user),denied:true}
   const token=crypto.randomUUID()
   pending=undefined
   // Write first so a storage failure cannot leave a new unowned reminder.
   storage().setItem(reminderKey,JSON.stringify({owner:user,token,hour}))
   try{
    await plugin.schedule({notifications:[{
     id:reminderId,title:'Your Sunday tennis check-in',body:'Review your week and plan your next practice.',
     schedule:{on:{weekday:Weekday.Sunday,hour,minute:0,second:0}},isExactNotification:false,extra:{recap:token}
    }]})
    if(user!==owner||!await scheduled())throw Error()
    return {hour}
   }catch{await cancel();throw Error()}
  }).catch(()=>({error:true} as State))
 }
}

export const recapReminders=firstPartyBuild&&recapDevice?createRecapReminders(recapDevice,()=>localStorage):undefined

export function mountRecapReminder(host:HTMLElement,owner:string,current:()=>boolean,service=recapReminders){
 if(!service||!owner)return
 const fold=document.createElement('details')
 fold.className='recap-reminder'
 fold.innerHTML=`<summary>Sunday reminder<span></span></summary>
  <p>Get a weekly nudge on this phone. Your results stay private.</p>
  <label>Local time<select>${[...hours].map(([hour,label])=>'<option value="'+hour+'">'+label+'</option>').join('')}</select></label>
  <button type="button" class="secondary" data-enable></button>
  <button type="button" class="secondary" data-disable>Turn off reminder</button>
  <div role="status"></div>`
 host.append(fold)
 const caption=fold.querySelector('summary span')!
 const picker=fold.querySelector('select')!
 const enable=fold.querySelector<HTMLButtonElement>('[data-enable]')!
 const disable=fold.querySelector<HTMLButtonElement>('[data-disable]')!
 const status=fold.querySelector<HTMLElement>('[role=status]')!
 let state:State={},busy=false
 const active=()=>fold.isConnected&&current()
 const paint=()=>{
  caption.textContent=state.error?'Check':state.denied?'Blocked':state.hour?hours.get(state.hour)!:'Off'
  enable.textContent=state.error?'Check again':state.denied?'Check permission':state.hour?'Save time':'Turn on reminder'
  disable.hidden=!state.hour
  enable.disabled=busy||!!(state.hour===Number(picker.value)&&!state.denied&&!state.error)
  picker.disabled=busy||!!state.error||!!state.denied
  disable.disabled=busy
 }
 const run=async(action:'check'|'enable'|'disable')=>{
  if(busy||!active())return
  busy=true;paint()
  status.textContent=action==='check'?'Checking…':'Saving…'
  const result=await (action==='check'?service.status(owner):service.change(owner,action==='disable'?null:Number(picker.value)))
  busy=false
  if(!active())return
  state=result
  picker.value=String(state.hour??18)
  status.textContent=state.error?'Couldn’t confirm your reminder. Check again.':
   state.denied?'Allow notifications in your phone settings, then check permission.':
   state.hour?'Sundays around '+hours.get(state.hour)+' local time.':action==='disable'?'Reminder off.':''
  paint()
  if(action==='disable'&&disable.hidden&&fold.open)enable.focus({preventScroll:true})
 }
 picker.value='18'
 picker.onchange=paint
 enable.onclick=()=>void run(state.error||state.denied?'check':'enable')
 disable.onclick=()=>void run('disable')
 fold.ontoggle=()=>{if(fold.open)void run('check')}
 void run('check')
}
