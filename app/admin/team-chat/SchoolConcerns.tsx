'use client'
import {useEffect,useRef,useState} from 'react'
import {concerns,type Concern} from '@/lib/school-guardian'
import styles from '@/app/components/team-season-calendar.module.css'

type Case={id:string;topic:Concern;school:string;email:string;created_at:string}
export function SchoolConcerns({token}:{token:string}){
 const [queue,setQueue]=useState<Case[]|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const request=useRef<AbortController|null>(null)
 // The parent remounts on account change. A routine token refresh must
 // not interrupt an in-flight review and leave its controls disabled.
 useEffect(()=>()=>{request.current?.abort()},[])
 async function load(id?:string){
  if(!token||busy||id&&!confirm('Close this report after completing the safety review and follow-up?'))return
  const controller=new AbortController()
  request.current=controller
  setBusy(true)
  setError('')
  try{
   const response=await fetch('/api/admin/team-chat/schools',{
    method:id?'POST':'GET',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
    body:id?JSON.stringify({id}):undefined,signal:controller.signal,cache:'no-store',
   })
   if(!response.ok)throw Error()
   const result=await response.json()
   if(!result.ok||!Array.isArray(result.cases))throw Error()
   if(!controller.signal.aborted)setQueue(result.cases)
  }catch{
   if(!controller.signal.aborted){setQueue(null);setError('Couldn’t confirm the school reports. Refresh before acting.')}
  }finally{if(!controller.signal.aborted)setBusy(false)}
 }
 return <section className={styles.card} aria-label="Guardian safety reports">
  <h2>Guardian safety reports</h2>
  <p>Follow up privately with the guardian. Keep reports out of team messages.</p>
  <button className={styles.secondary} type="button" disabled={busy||!token} onClick={()=>void load()}>
   {queue?'Refresh school reports':'Review school reports'}
  </button>
  {queue&&<button type="button" disabled={busy} onClick={()=>setQueue(null)}>Hide reports</button>}
  {error&&<p role="alert">{error}</p>}
  {busy?<p role="status">Checking school reports…</p>:queue?.length===0?<p role="status">No open school reports available to you.</p>:null}
  {queue?.map(item=><article key={item.id} className={styles.venue}>
   <h3>{concerns[item.topic]}</h3><p>{item.school} · {new Date(item.created_at).toLocaleString()}</p>
   <p>Guardian contact · {item.email}</p><p>Report ID · {item.id}</p>
   <button type="button" className={styles.secondary} disabled={busy} onClick={()=>void load(item.id)}>Mark reviewed</button>
  </article>)}
  {queue?.length===50&&<p>Showing the oldest 50 reports.</p>}
 </section>
}
