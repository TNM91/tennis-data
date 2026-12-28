import type {SupabaseClient} from '@supabase/supabase-js'
import type {GuardianDeviceAction} from '../../lib/guardian-alert'

type Bridge=(owner:string,action:GuardianDeviceAction,target:string)=>Promise<{scope:string;enabled:boolean}|null>
export type PhonePreference=(action:'read'|'enable'|'disable')=>Promise<boolean|null>
// One bridge for every entry point into Family links. The views never receive
// a device token, installation secret or a connection to native storage.
const devices=new WeakMap<SupabaseClient,Bridge>()
export function attachGuardianPhone(client:SupabaseClient,bridge:Bridge){
 devices.set(client,bridge)
}
export function guardianPhone(client:SupabaseClient,owner:string,scope:string,valid:()=>boolean):PhonePreference|undefined{
 const bridge=devices.get(client)
 if(!bridge)return
 return async action=>{
  if(!valid())throw Error()
  const result=await bridge(owner,action,scope)
  if(!valid()||result&&result.scope!==scope)throw Error()
  return result?.enabled??null
 }
}

export function bindGuardianPhone(panel:HTMLDetailsElement,phone:PhonePreference){
 const status=panel.querySelector<HTMLElement>('[data-phone-state]')!
 const button=panel.querySelector<HTMLButtonElement>('button')!
 let enabled:boolean|undefined
 let busy=false
 async function change(action:'read'|'enable'|'disable'){
  if(!panel.isConnected||busy)return
  busy=true
  button.disabled=true
  status.textContent=action==='read'?'Checking this phone…':'Saving…'
  try{
   const next=await phone(action)
   if(!panel.isConnected)return
   if(next===null){
    enabled=undefined
    status.textContent='Turn on app notifications in Your account first.'
   }else{
    enabled=next
    status.textContent=enabled?'Alerts are on for this phone.':'Alerts are off for this phone.'
   }
  }catch{
   enabled=undefined
   status.textContent='Couldn’t confirm your settings. Check your connection and try again.'
  }finally{
   busy=false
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
