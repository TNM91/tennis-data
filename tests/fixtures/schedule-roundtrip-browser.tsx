import {createRoot} from 'react-dom/client'
import ScheduleConfirmationEntry from '../../app/schedule/confirm/schedule-confirmation-entry'
import {openScheduleAcknowledgement} from '../../mobile/src/schedule-acknowledgement-view'
import {supabase,roundtripActor,setRoundtripActor} from './schedule-roundtrip-browser-auth'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import shared from '../../app/chats/player-chats.module.css'
import styles from '../../app/schedule/confirm/schedule-confirmation.module.css'
const setup=window.scheduleRoundtripAccount,copies:string[]=[]
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{copies.push(text)}}})
const send:ScenarioSend=async options=>{
 const u=new URL(options.url)
 if(u.pathname!=='/api/mobile/first-party/competitions/acknowledgement')throw Error('Unexpected endpoint')
 const response=await fetch(u.pathname+u.search,{method:options.method,headers:options.headers,...(options.data?{body:JSON.stringify(options.data)}:{}),cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'})
 return {status:response.status,data:await response.json(),headers:{},url:response.url}
}
if(setup.captain){
 document.querySelector('#app')!.innerHTML='<h1>Team practice</h1><button id="confirmations">Schedule confirmations</button>'
 const trigger=document.querySelector<HTMLButtonElement>('#confirmations')!
 trigger.onclick=()=>{const actor=roundtripActor()!;openScheduleAcknowledgement(supabase,actor,'practice',setup.resource,()=>actor===roundtripActor(),send,trigger,undefined,{className:shared.dialog+' '+styles.dialog,returnLabel:'Back to practice'})}
}else createRoot(document.querySelector('#app')!).render(<ScheduleConfirmationEntry selection={{source:'practice',resource:setup.resource}}/>)
Object.assign(window,{roundtripFixture:{copies,setActor:setRoundtripActor}})
