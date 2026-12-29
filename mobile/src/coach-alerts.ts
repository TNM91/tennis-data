import {firstPartyBuild} from './build-scope'
import {Capacitor,CapacitorHttp} from '@capacitor/core'
import {nativePushPlatformHeader} from '../../lib/native-activity-push-token'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner} from './captain-scenarios-data'
import type {CoachSend} from './coach-workspace-data'
type Preferences={enabled:boolean;available:boolean}
export async function coachAlertRequest(client:SupabaseClient,owner:string,current:()=>boolean,enabled?:boolean,send:CoachSend=(method,options)=>method==='POST'?CapacitorHttp.post(options):CapacitorHttp.get(options)):Promise<Preferences>{
 const session=await scenarioOwner(client,owner,current)
 const response=await send(enabled===undefined?'GET':'POST',{url:'https://www.tenaceiq.com/api/mobile/coach/alerts',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store',...(firstPartyBuild&&Capacitor.getPlatform()==='android'?{[nativePushPlatformHeader]:'android'}:{})},disableRedirects:true,responseType:'json',webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:15000,...(enabled===undefined?{}:{data:{enabled}})})
 await scenarioOwner(client,owner,current)
 const body=response.data
 if(response.status!==200||!body||body.ok!==true||body.owner!==owner||typeof body.enabled!=='boolean'||typeof body.available!=='boolean'||enabled!==undefined&&body.enabled!==enabled)throw Error('Coach alert choice could not be confirmed.')
 return {enabled:body.enabled,available:body.available}
}
export function createCoachAlerts(client:SupabaseClient,registered:()=>boolean,send?:CoachSend){
 const android=firstPartyBuild&&Capacitor.getPlatform()==='android',phone=android?'Android phone':'iPhone'
 let owner:string|null=null,epoch=0,value:Preferences|null=null,busy=false,notice='',disposed=false,uncertain=false
 const hosts=new Map<HTMLElement,object>()
 const valid=(user:string,version:number)=>!disposed&&owner===user&&epoch===version
 const render=()=>{
  for(const [host,mount]of hosts){
  if(!host.isConnected){hosts.delete(host);continue}
  if(!owner||disposed){host.replaceChildren();continue}
  const user=owner,version=epoch
  host.replaceChildren();host.dataset.coachAlerts=''
  const title=document.createElement('h3');title.textContent='Coach & player alerts'
  host.setAttribute('role','group');host.setAttribute('aria-label',title.textContent)
  const description=document.createElement('p');description.textContent=firstPartyBuild?'Choose '+(android?'Android':'iPhone')+' alerts for assignments, player check-ins and coach feedback. Enable app notifications on this '+phone+' first. Practice details stay private on your lock screen.':'Choose iPhone alerts for private Coach conversations. This account choice applies to iPhones where chat notifications are on. Message text stays private.'
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent=notice||(value?value.enabled?'Coach alerts are on for your account.':'Coach alerts are off.':'Checking Coach alerts…')
  const checking=uncertain||!value||!value.enabled&&!value.available
  const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=checking?'Check Coach alerts':value?.enabled?'Turn off Coach alerts':'Turn on Coach alerts'
  button.disabled=busy||Boolean(!checking&&value&&!value.enabled&&!registered())
  button.onclick=()=>{if(host.isConnected&&hosts.get(host)===mount&&valid(user,version))void run(value&&!checking?!value.enabled:undefined)}
  host.append(title,description,status,button)
  if(value&&!registered()){const hint=document.createElement('p');hint.textContent=firstPartyBuild?'Enable app notifications on this '+phone+' to receive coaching alerts here.':'Enable chat notifications on this iPhone to receive alerts here.';host.append(hint)}
  else if(value&&!value.available){const hint=document.createElement('p');hint.textContent=(android?'Android':'iPhone')+' delivery is temporarily unavailable. '+(value.enabled?'You can still turn Coach alerts off.':'Check Coach alerts to try again.');host.append(hint)}
  }
 }
 const run=async(enabled?:boolean)=>{
  if(disposed||!owner||busy||enabled===true&&!registered())return
  const user=owner,version=epoch;busy=true;notice=enabled===undefined?'Checking Coach alerts…':'Saving your choice…';render()
  try{const next=await coachAlertRequest(client,user,()=>valid(user,version),enabled,send);if(valid(user,version)){value=next;notice='';uncertain=false}}
  catch{if(valid(user,version)){uncertain=true;notice=enabled===undefined?'Coach alerts couldn’t load. Check again when you’re connected.':'Your choice wasn’t confirmed. Check Coach alerts before trying again.'}}
  finally{if(valid(user,version)){busy=false;render()}}
 }
 return {
  // Reopening settings reads current capability without changing the saved opt-in.
  mount(element:HTMLElement){
   if(disposed)return {dispose:()=>{}}
   const changed=!hosts.has(element),mount={};hosts.set(element,mount)
   if(changed&&owner&&!busy)void run();else render()
   return {dispose:()=>{if(hosts.get(element)===mount){hosts.delete(element);element.replaceChildren()}}}
  },
  setOwner(next:string|null){if(disposed||next===owner)return;owner=next;epoch++;value=null;busy=false;notice='';uncertain=false;if(next)void run();else render()},
  dispose(){disposed=true;epoch++;owner=null;for(const host of hosts.keys())host.replaceChildren();hosts.clear();value=null},
 }
}
