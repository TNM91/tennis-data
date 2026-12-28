import type {SupabaseClient} from '@supabase/supabase-js'
import {validPhoneChoices,type GuardianDeviceAction,type PhoneChoices} from '../../lib/guardian-alert'
import {html} from './html'

type Receipt={scope:string;enabled:boolean;choices?:PhoneChoices}
type Bridge=(owner:string,action:GuardianDeviceAction,target:string,choices?:PhoneChoices)=>Promise<Receipt|null>
export type PhonePreference=(action:Exclude<GuardianDeviceAction,'open'>,choices?:PhoneChoices)=>Promise<Receipt|null>
const devices=new WeakMap<SupabaseClient,Bridge>()
export function attachGuardianPhone(client:SupabaseClient,bridge:Bridge){devices.set(client,bridge)}
export function guardianPhone(client:SupabaseClient,owner:string,scope:string,valid:()=>boolean):PhonePreference|undefined{
 const bridge=devices.get(client)
 if(!bridge)return
 return async(action,choices)=>{
  if(!valid())throw Error()
  const result=await bridge(owner,action,scope,choices)
  if(!valid()||result&&result.scope!==scope)throw Error()
  return result
 }
}

const stamp=(minutes:number)=>[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
const minutes=(s:string)=>{const [h,m]=s.split(':').map(Number);return h*60+m}
function controls(p:PhoneChoices,lesson:boolean){
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 const toggle=(key:'schedule'|'news'|'coaching'|'quiet',text:string)=>
  `<label><input type="checkbox" role="switch" name="${key}" ${p[key]?'checked':''}>${text}</label>`
 return `<form data-phone-form>
  <fieldset><legend>Send to this phone</legend>
   ${toggle('schedule',lesson?'Lessons & cancellations':'Schedule & cancellations')}
   ${lesson?'':toggle('news','Team announcements')}
   ${toggle('coaching','Coaching & drills')}${toggle('quiet','Quiet hours')}
   <div data-hours ${p.quiet?'':'hidden'}>
    <label>From<input type="time" name="start" required value="${stamp(p.start)}"></label>
    <label>Until<input type="time" name="end" required value="${stamp(p.end)}"></label>
    <p>${html(zone.replaceAll('_',' '))} · All phone alerts pause, including cancellations. Updates stay in the app.</p>
    ${p.quiet&&p.zone!==zone?`<p>Currently saved in ${html(p.zone.replaceAll('_',' '))}. Save to switch to this time zone.</p>`:''}
   </div>
  </fieldset>
  <button type="submit">Save phone settings</button>
 </form>
 <button class="secondary" type="button" data-test-phone>Send test alert</button>
 <p>Only this phone gets the test, even during quiet hours.</p>`
}

export function bindGuardianPhone(panel:HTMLDetailsElement,phone:PhonePreference,lesson:boolean){
 const status=panel.querySelector<HTMLElement>('[data-phone-state]')!
 const button=panel.querySelector<HTMLButtonElement>('[data-phone-action]')!
 const box=document.createElement('div')
 box.className='family-phone-controls'
 panel.append(box)
 const result=document.createElement('p')
 result.setAttribute('role','status')
 panel.append(result)
 let enabled:boolean|undefined
 let busy=false
 function show(p:PhoneChoices){
  box.innerHTML=controls(p,lesson)
  const form=box.querySelector('form')!
  const hours=form.querySelector<HTMLElement>('[data-hours]')!
  const quiet=form.querySelector<HTMLInputElement>('[name=quiet]')!
  const sync=()=>{hours.hidden=!quiet.checked;hours.querySelectorAll('input').forEach(i=>i.disabled=hours.hidden)}
  sync()
  quiet.onchange=sync
  form.onsubmit=e=>{
   e.preventDefault()
   if(busy||!form.isConnected)return
   const data=new FormData(form)
   const choices={schedule:data.has('schedule'),news:lesson?p.news:data.has('news'),coaching:data.has('coaching'),
    quiet:quiet.checked,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',
    start:quiet.checked?minutes(String(data.get('start'))):p.start,end:quiet.checked?minutes(String(data.get('end'))):p.end}
   if(!validPhoneChoices(choices)){result.textContent='Choose different start and end times.';return}
   if(!choices.schedule&&!choices.coaching&&(lesson||!choices.news)){result.textContent='Choose a topic or turn off phone alerts.';return}
   void change('save',choices)
  }
  box.querySelector<HTMLButtonElement>('[data-test-phone]')!.onclick=()=>void change('test')
 }
 async function change(action:Parameters<PhonePreference>[0],choices?:PhoneChoices){
  if(!panel.isConnected||busy)return
  busy=true
  button.disabled=true
  box.inert=true
  const edit=action==='save'||action==='test'
  result.textContent=action==='test'?'Sending…':edit?'Saving…':''
  if(!edit){box.replaceChildren();status.textContent=action==='read'?'Checking this phone…':'Saving…'}
  try{
   const next=await phone(action,choices)
   if(!panel.isConnected)return
   if(next===null){
    enabled=undefined;box.replaceChildren()
    status.textContent='Turn on app notifications in Your account first.'
    result.textContent=''
   }else{
    enabled=next.enabled
    status.textContent=enabled?'Alerts are on for this phone.':'Alerts are off for this phone.'
    if(!enabled){box.replaceChildren();result.textContent='';return}
    if(action==='test'){result.textContent='Test accepted. Check Notification Center or your lock screen.';return}
    const state=edit?next:await phone('settings')
    if(!panel.isConnected)return
    if(validPhoneChoices(state?.choices)){
     show(state.choices)
     if(edit)result.textContent='Phone settings saved.'
    }else result.textContent='Reopen Phone alerts to check your settings.'
   }
  }catch(e){
   if(edit)result.textContent=e instanceof Error&&e.message==='test_limited'?'Please wait one minute between tests.':
    action==='test'?'Couldn’t send a test. Check notifications and try again.':'Couldn’t confirm your changes. Check your connection.'
   else if(enabled&&status.textContent.startsWith('Alerts are on'))result.textContent='Reopen Phone alerts to retry loading preferences.'
   else{enabled=undefined;status.textContent='Couldn’t confirm your settings. Check your connection and try again.'}
  }finally{
   busy=false;box.inert=false
   if(panel.isConnected){
    button.disabled=false
    button.textContent=enabled===undefined?'Check again':enabled?'Turn off phone alerts':'Turn on phone alerts'
    button.dataset.phoneAction=enabled===false?'enable':enabled?'disable':'retry'
   }
  }
 }
 panel.ontoggle=()=>{if(panel.open)void change('read')}
 button.onclick=()=>void change(enabled===undefined?'read':enabled?'disable':'enable')
}
