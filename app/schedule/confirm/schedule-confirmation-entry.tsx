'use client'

import Link from 'next/link'
import {useLayoutEffect,useRef} from 'react'
import {useAuth} from '@/app/components/auth-provider'
import {supabase} from '@/lib/supabase'
import {NATIVE_WEB_PARAMETER} from '@/lib/native-web-privacy'
import {scheduleConfirmationHref,type ScheduleConfirmationSelection} from '@/lib/schedule-confirmation-link'
import {openScheduleAcknowledgement} from '../../../mobile/src/schedule-acknowledgement-view'
import type {ScenarioSend} from '../../../mobile/src/captain-scenarios-data'
import shared from '../../chats/player-chats.module.css'
import styles from './schedule-confirmation.module.css'

const browserSend:ScenarioSend=async options=>{
 const url=new URL(options.url)
 if(url.origin!=='https://www.tenaceiq.com'||url.pathname!=='/api/mobile/first-party/competitions/acknowledgement'||!['GET','POST'].includes(options.method||'GET'))throw Error('Schedule unavailable.')
 const response=await fetch(url.pathname+url.search,{method:options.method,headers:options.headers,...(options.data?{body:JSON.stringify(options.data)}:{}),cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(35000)})
 return {data:await response.json(),status:response.status,headers:Object.fromEntries(response.headers),url:response.url}
}

export default function ScheduleConfirmationEntry({selection}:{selection:ScheduleConfirmationSelection|null}){
 const {authResolved,session}=useAuth(),owner=authResolved?session?.user.id:undefined
 const source=selection?.source,resource=selection?.resource
 const trigger=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{
  if(!owner||!source||!resource||!trigger.current)return
  let active=true,controller:ReturnType<typeof openScheduleAcknowledgement>|null=null
  const button=trigger.current
  const open=()=>{if(controller?.isOpen())return;controller=openScheduleAcknowledgement(supabase,owner,source,resource,()=>active,browserSend,button,undefined,{className:shared.dialog+' '+styles.dialog,returnLabel:'Close details'})}
  button.addEventListener('click',open);open()
  return ()=>{active=false;button.removeEventListener('click',open);controller?.dispose()}
 },[owner,source,resource])
 const next=selection?scheduleConfirmationHref(selection.source,selection.resource):''
 const privacy=NATIVE_WEB_PARAMETER+'=ios&next='+encodeURIComponent(next)
 return <section className={shared.card+' '+styles.card}>
  <p className={shared.label}>TenAceIQ</p><h1>Review your schedule</h1>
  {!selection?<p>This link is incomplete or unavailable. Ask your captain or organizer for a new schedule link.</p>:!authResolved?<p role="status">Checking your account…</p>:owner?<><p>Signed in as <strong>{session?.user.email||'your TenAceIQ account'}</strong>.</p><p>Check the latest time, venue and court before confirming.</p><div className={shared.actions}><button type="button" className={shared.primary} ref={trigger}>Open schedule details</button><Link className={shared.secondary} prefetch={false} href={'/account?'+NATIVE_WEB_PARAMETER+'=ios'}>Account settings</Link></div></>:<><p>Sign in with the account connected to this practice or match. You can also create a free account, then ask your captain or organizer to connect you.</p><div className={shared.actions}><Link className={shared.primary} prefetch={false} href={'/login?'+privacy}>Sign in</Link><Link className={shared.secondary} prefetch={false} href={'/join?plan=free&'+privacy}>Create free account</Link></div></>}
 </section>
}
