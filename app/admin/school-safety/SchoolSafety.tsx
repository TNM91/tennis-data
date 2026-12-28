'use client'
import {useEffect,useRef,useState} from 'react'
import TiqFeatureIcon from '@/components/brand/TiqFeatureIcon'
import {concerns} from '@/lib/school-guardian'
import {reviewPageSize,type ReviewAction,type SafetyPage,type SafetyView} from '@/lib/school-safety'
import styles from './safety.module.css'

const endpoint='/api/admin/team-chat/schools'
const views=[
 {id:'open',label:'Reports',title:'Open reports',hint:'Oldest first. Follow up privately before closing a report.',empty:'No open reports available to you.'},
 {id:'links',label:'Links',title:'Family links',hint:'Schools with pending, paused or recently expired links. Optional sharing choices are excluded.',empty:'No family links need attention in the schools you can review.'},
 {id:'history',label:'History',title:'Review history',hint:'Last 30 days, newest first. Times are local to this device.',empty:'No recent activity available to you.'},
] as const
const events={
 received:'Report received',contact:'Contact opened',reviewed:'Review completed',
 alert:'Alert accepted by email provider',escalated:'Escalation accepted by email provider',
}
const when=(value:string)=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const reference=(id:string)=>'#'+id.slice(0,8).toUpperCase()
type Task={view:SafetyView;offset:number;action?:ReviewAction;id?:string}

export function SchoolSafety({token}:{token:string}){
 const [page,setPage]=useState<SafetyPage|null>(null)
 const [contact,setContact]=useState<{id:string;email:string}|null>(null)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [error,setError]=useState('')
 const request=useRef<AbortController|null>(null)
 const heading=useRef<HTMLHeadingElement>(null)
 function hide(){
  request.current?.abort()
  request.current=null
  setBusy(false)
  setPage(null)
  setContact(null)
  setMessage('')
  setError('')
 }
 useEffect(()=>{
  const onVisibility=()=>{if(document.hidden)hide()}
  window.addEventListener('pagehide',hide)
  document.addEventListener('visibilitychange',onVisibility)
  return ()=>{
   request.current?.abort()
   window.removeEventListener('pagehide',hide)
   document.removeEventListener('visibilitychange',onVisibility)
  }
 },[])
 useEffect(()=>{
  if(!contact)return
  const timer=setTimeout(()=>setContact(null),60000)
  return ()=>clearTimeout(timer)
 },[contact])

 async function load({view,offset,action,id}:Task){
  if(!token||request.current)return
  if(action==='review'&&id&&!confirm('Close '+reference(id)+'? Confirm that you completed the safety review and followed up privately.'))return
  const controller=new AbortController()
  request.current=controller
  const {signal}=controller
  setBusy(true)
  setContact(null)
  setMessage('')
  setError('')
  let closed=false
  try{
   const send=async(path:string,body?:string)=>{
    const res=await fetch(endpoint+path,{
     signal,method:body?'POST':'GET',cache:'no-store',body,
     headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    })
    if(!res.ok)throw Error(String(res.status))
    const data=await res.json()
    if(!data.ok||signal.aborted)throw Error()
    return data
   }
   if(action&&id){
    const data=await send('',JSON.stringify({id,action}))
    if(signal.aborted)return
    if(action==='contact'){
     setContact({id,email:data.email})
     return
    }
    closed=true
    if(page?.rows.length===1)offset=Math.max(0,offset-reviewPageSize)
   }
   const data=await send('?view='+view+'&offset='+offset)
   if(signal.aborted)return
   if(data.page?.view!==view||data.page.offset!==offset)throw Error()
   setPage(data.page)
   if(closed&&id)setMessage('Review completed for '+reference(id)+'.')
   if(page?.view===view&&page.offset!==offset)heading.current?.focus()
  }catch(e){
   if(signal.aborted)return
   setPage(null)
   const status=e instanceof Error?e.message:''
   setError(closed?'Review saved. Reopen to check the remaining reports.':
    status==='409'?'This report is no longer available. Reopen to check the latest list.':
    status==='401'||status==='403'?'Check your sign-in and school safety review access.':
    'Couldn’t verify the latest changes. Reopen before taking further action.')
  }finally{
   if(!signal.aborted){request.current=null;setBusy(false)}
  }
 }
 const current=views.find(v=>v.id===page?.view)??views[0]
 const end=page?page.offset+page.rows.length:0
 return <section className={styles.safety} aria-label="School safety">
  <header className={styles.hero}>
   <div className={styles.heading}>
    <div><span className={styles.eyebrow}>Schools · Private</span><h1>School safety</h1></div>
    <span aria-hidden="true"><TiqFeatureIcon name="accountSecurity" size="md"/></span>
   </div>
   {page?<div className={styles.actions}>
    <button type="button" disabled={busy} onClick={()=>void load({view:page.view,offset:page.offset})}>Refresh</button>
    <button type="button" onClick={hide}>Hide details</button>
   </div>:<>
    <p>Review guardian reports and school access in a private space. Only schools outside your own staff and family links appear here.</p>
    <button type="button" className={styles.primary} disabled={busy||!token} onClick={()=>void load({view:'open',offset:0})}>Open safety dashboard</button>
   </>}
  </header>
  {error&&<p role="alert">{error}</p>}
  <div role="status" className={styles.status}>{busy?'Checking permissions…':message}</div>
  {page&&<>
   <div role="group" aria-label="Safety views" className={styles.tabs}>
    {views.map(v=><button key={v.id} type="button" disabled={busy} aria-pressed={v.id===page.view}
     onClick={()=>void load({view:v.id,offset:0})}>{v.label}</button>)}
   </div>
   <div className={styles.intro}>
    <h2 tabIndex={-1} ref={heading}>{current.title} <span>{page.total}{page.view==='links'?(page.total===1?' school':' schools'):''}</span></h2>
    <p>{current.hint}</p>
    {page.view==='open'&&!page.alertsEnabled&&<p className={styles.warning}>Email alerts are off. Check this queue manually.</p>}
   </div>
   {!page.rows.length&&<p className={styles.empty}>{page.offset?'This page has changed. Return to the first page.':current.empty}</p>}
   {page.view==='open'&&page.rows.map(item=><article key={item.id} className={styles.card} data-stage={item.stage}>
    <div className={styles.meta}><span>{reference(item.id)}</span><time dateTime={item.created_at}>{when(item.created_at)}</time></div>
    {item.stage==='escalation'&&<strong className={styles.overdue}>Open 24h+ · Second review due</strong>}
    <h3>{concerns[item.topic]}</h3><p>{item.school}</p>
    {item.alert==='uncovered'?
     <p className={styles.warning}>No independent reviewer on duty for this alert. Arrange coverage now.</p>:
     item.alert==='accepted'?<p className={styles.delivery}>{item.stage==='escalation'?'Escalation':'Alert'} accepted by email provider</p>:
     page.alertsEnabled&&<p className={styles.delivery}>{item.alert==='pending'?'Email acceptance pending':'Queued for the next hourly email check'}</p>}
    {contact?.id===item.id?
     <div role="status" className={styles.contact}><strong>{contact.email}</strong><p>Hides after one minute.</p></div>:
     <p className={styles.note}>Viewing the guardian’s email address is logged.</p>}
    <div className={styles.actions}>
     {contact?.id===item.id?<button type="button" onClick={()=>setContact(null)}>Hide email</button>:
      <button type="button" className={styles.primary} disabled={busy} onClick={()=>void load({view:'open',offset:page.offset,action:'contact',id:item.id})}>View email</button>}
     <button type="button" disabled={busy} onClick={()=>void load({view:'open',offset:page.offset,action:'review',id:item.id})}>Mark reviewed</button>
    </div>
   </article>)}
   {page.view==='links'&&page.rows.map(item=><article className={styles.card} key={item.school}>
    <h3>{item.school}</h3>
    <dl className={styles.counts}>
     {item.paused>0&&<div><dt>Access paused</dt><dd>{item.paused}</dd></div>}
     {item.expired>0&&<div><dt>Expired in the last 14 days</dt><dd>{item.expired}</dd></div>}
     {item.guardian>0&&<div><dt>Waiting for guardian</dt><dd>{item.guardian}</dd></div>}
     {item.athlete>0&&<div><dt>Waiting for athlete</dt><dd>{item.athlete}</dd></div>}
    </dl>
    {item.paused>0&&<p>Check school authorization and account eligibility before restoring access.</p>}
    {item.expired>0&&<p>Ask the school to verify the family before issuing a new invitation.</p>}
    {(item.athlete>0||item.guardian>0)&&<p>The athlete accepts first, then the guardian. Invitations last seven days.</p>}
   </article>)}
   {page.view==='history'&&<ol className={styles.timeline}>
    {page.rows.map((item,index)=><li key={index}>
     <div className={styles.meta}><span>{reference(item.id)}</span><time dateTime={item.happened}>{when(item.happened)}</time></div>
     <h3>{events[item.event]}</h3>
     <p>{item.school} · {concerns[item.topic]}</p>
     {(item.event==='contact'||item.event==='reviewed')&&<p>{item.mine?'You':'Another reviewer'}</p>}
    </li>)}
   </ol>}
   {(page.offset>0||end<page.total)&&<div className={styles.pages}>
    {page.rows.length>0&&<span>{page.offset+1}–{end} of {page.total}</span>}
    <div className={styles.actions}>
     {page.offset>0&&<button type="button" disabled={busy} onClick={()=>void load({view:page.view,offset:page.rows.length?page.offset-reviewPageSize:0})}>{page.rows.length?'Previous':'First page'}</button>}
     {end<page.total&&<button type="button" disabled={busy} onClick={()=>void load({view:page.view,offset:end})}>Next</button>}
    </div>
   </div>}
  </>}
 </section>
}
