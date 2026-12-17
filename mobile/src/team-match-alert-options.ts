import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {fixtureId} from '../../lib/team-fixtures-contract'
import {matchReminderQuery} from '../../lib/native-team-match-reminder-contract'
import type {TeamMatchRoom} from './team-room-data'

type Plan={hours:number[];changes:boolean;stamp:string|null}
const offsets=[48,24,2]

export function connectMatchAlerts(box:HTMLDetailsElement,client:SupabaseClient,owner:string,room:TeamMatchRoom,
 revision:string,current:()=>boolean){
 let plan:Plan|undefined,working=false
 const active=()=>current()&&box.isConnected
 const panel=box.querySelector<HTMLElement>('[data-options]')!
 const message=box.querySelector<HTMLElement>('[data-alert-feedback]')!
 async function request(edit?:Plan){
  if(!active()||working)return
  working=true
  message.textContent=edit?'Saving…':'Checking settings…'
  panel.querySelectorAll('button,input').forEach(el=>el.setAttribute('disabled',''))
  try{
   const session=(await client.auth.getSession()).data.session
   if(!active()||session?.user.id!==owner)throw Error()
   const response=await CapacitorHttp.post({
    url:'https://www.tenaceiq.com/api/mobile/first-party/team-match-reminder?'+matchReminderQuery(room,revision),
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    data:{automatic:edit??{}},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:15000,
   })
   if(!active())return
   const r=response.data,p=r?.automatic
   if(response.status!==200||r?.ok!==true||r.owner!==owner||r.roomId!==room.id||r.revision!==revision||
    r.releaseScope!=='first-party'||!Array.isArray(p?.hours)||!p.hours.every((n:number)=>offsets.includes(n))||
    typeof p.changes!=='boolean'||!(p.stamp===null||fixtureId(p.stamp)))throw Error()
   plan=p
   panel.innerHTML=`<p>Send private reminders in Updates only to teammates who still owe an RSVP or court confirmation. Choose future times before play.</p>
    ${offsets.map(h=>`<label><input type="checkbox" value="${h}" ${p.hours.includes(h)?'checked':''}>${h} hours before</label>`).join('')}
    <label><input type="checkbox" value="changes" ${p.changes?'checked':''}>Schedule and lineup changes</label>
    <p>For this match only. Alerts follow team mute and schedule preferences. Recheck settings after rescheduling.</p>
    <button type="button">Save alerts</button>`
   message.textContent=edit?(p.stamp?'Match alerts saved.':'Match alerts off.'):''
   panel.querySelector('button')!.onclick=()=>{
    const checked=(v:string)=>panel.querySelector<HTMLInputElement>('input[value="'+v+'"]')!.checked
    if(plan)void request({hours:offsets.filter(h=>checked(String(h))),changes:checked('changes'),stamp:plan.stamp})
   }
  }catch{
   if(!active())return
   plan=undefined
   panel.innerHTML='<button type="button" class="secondary">Reload alert settings</button>'
   panel.querySelector('button')!.onclick=()=>void request()
   message.textContent='Couldn’t verify alerts. Check the latest match and settings.'
  }finally{working=false}
 }
 box.ontoggle=()=>{if(box.open&&!plan)void request()}
}
