'use client'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import TiqFeatureIcon from '@/components/brand/TiqFeatureIcon'
import {permissions,setupPageSize,type Coverage,type School,type SetupPage} from '@/lib/school-setup'
import {SetupForm,type Editor} from './SetupForm'
import shared from '../school-safety/safety.module.css'
import styles from './setup.module.css'

type Destination={view:'catalog';search:string}|{view:'program'|'legacy';site:School}|{view:'duties'}
const start:Destination={view:'catalog',search:''}
const reference=(id:string)=>'#'+id.slice(0,8).toUpperCase()
const ends=(iso:string)=>new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
function Reviewers({counts}:{counts:Coverage|null}){
 if(!counts)return null
 return <div className={styles.coverage}>
  <span>Independent reviewers</span>
  <strong className={counts.primary?shared.status:shared.overdue}>{counts.primary} primary</strong>
  <strong className={counts.backup?shared.status:shared.overdue}>{counts.backup} backup</strong>
 </div>
}

export function SchoolSetup({token}:{token:string}){
 const [result,setResult]=useState<{page:SetupPage;destination:Destination}|null>(null)
 const [editor,setEditor]=useState<Editor|null>(null)
 const [busy,setBusy]=useState(false)
 const [receipt,setReceipt]=useState('')
 const [error,setError]=useState('')
 const [sameName,setSameName]=useState(false)
 const request=useRef<AbortController|null>(null)
 const title=useRef<HTMLHeadingElement>(null)
 const page=result?.page
 const current=result?.destination??start
 const site='site' in current?current.site:null
 // Announce the new view before typing can begin. A next-frame focus can
 // steal the cursor from the instructor ID or a newly opened search field.
 useLayoutEffect(()=>{
  if(!busy&&(result||editor||error))title.current?.focus()
 },[busy,result,editor,error])
 function edit(next:Editor|null){
  setEditor(next)
  setError('')
  setReceipt('')
  setSameName(false)
 }
 function hide(){
  request.current?.abort()
  request.current=null
  setBusy(false)
  setResult(null)
  setEditor(null)
  setError('')
  setReceipt('')
  setSameName(false)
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

 async function open(destination:Destination,offset=0,change?:Record<string,unknown>){
  if(!token||request.current)return
  const controller=new AbortController()
  request.current=controller
  const {signal}=controller
  setBusy(true)
  setReceipt('')
  setError('')
  const timeout=setTimeout(()=>controller.abort(),20000)
  let saved=''
  try{
   const send=async(body:Record<string,unknown>)=>{
    const res=await fetch('/api/admin/schools',{
     method:'POST',signal,cache:'no-store',body:JSON.stringify(body),
     headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    })
    const data=await res.json()
    if(!res.ok||!data.ok)throw Error(data.reason)
    return data
   }
   if(change){
    const response=await send(change)
    if(signal.aborted)return
    saved='Saved · '+reference(response.receipt)
    setReceipt(saved)
    setEditor(null)
    setSameName(false)
    if(change.action==='register'||change.action==='lesson'){
     destination={view:'catalog',search:String(change.school)}
     offset=0
    }else if(change.action==='map'||change.action==='endDuty'||change.action==='appoint'||change.action==='assign'){
     offset=0
    }
   }
   const data=await send({action:destination.view,offset,...('site' in destination&&destination.view==='program'?
    {school:destination.site.school}:destination.view==='catalog'?{search:destination.search}:{})})
   if(signal.aborted)return
   setResult({page:data.page,destination})
   setEditor(null)
   setSameName(false)
  }catch(err){
   if(request.current!==controller)return
   const reason=err instanceof Error?err.message:''
   if(!saved&&change&&reason==='same_name'){
    setSameName(true)
    setError('That school name is already registered. Check the ID before continuing.')
   }else if(!saved&&change&&reason==='invalid'){
    setError('Check the details and use a future end time for appointments.')
   }else{
    setResult(null)
    setEditor(null)
    setSameName(false)
    setError(saved?'Saved. Reopen setup to refresh the list.':
     reason==='conflict'?'Another change or an existing record conflicts with this one. Reopen setup to check the latest details.':
     reason==='unavailable'?'Access unavailable. Check the account, school and admin eligibility before trying again.':
     'Couldn’t confirm the latest details. Reopen setup and check before retrying.')
   }
  }finally{
   clearTimeout(timeout)
   if(request.current===controller){
    request.current=null
    setBusy(false)
   }
  }
 }
 function save(change:Record<string,unknown>){void open(current,page?.offset??0,change)}
 return <section aria-label="School setup" className={shared.safety}>
  <header className={shared.hero}>
   <div className={shared.heading}>
    <div><span className={shared.eyebrow}>Schools · Admin</span>
     <h1 ref={title} tabIndex={-1}>{site?.name??(page?.view==='duties'?'Reviewer shifts':'School setup')}</h1>
    </div>
    <span aria-hidden="true"><TiqFeatureIcon name="coachTennis" size="md"/></span>
   </div>
   {site?<p>School ID · {site.school}</p>:<p>Verify schools, manage coach access and check who can respond to safety reports.</p>}
   {!page?<button className={shared.primary} disabled={!token||busy} onClick={()=>open(start)}>Open school setup</button>:
    <div className={styles.toolbar}>
     {!editor&&<>
      {page.view!=='catalog'&&<button disabled={busy} onClick={()=>open(start)}>All schools</button>}
      {page.ready&&page.view!=='duties'&&<button disabled={busy} onClick={()=>open({view:'duties'})}>Reviewers</button>}
      <button disabled={busy} onClick={()=>open(current,page.offset)}>Refresh</button>
     </>}
     <button onClick={hide}>Hide</button>
    </div>}
  </header>
  <p className={shared.status} role="status">{busy?'Checking school records…':receipt}</p>
  {error&&<p className={shared.warning} role="alert">{error}</p>}
  {editor?<SetupForm editor={editor} school={site?.school??''} sameName={sameName} busy={busy} save={save} cancel={()=>edit(null)}/>:page&&<>
   {!page.ready&&<p className={shared.warning}>{page.unassigned?
    'Teams to match · '+page.unassigned+'. Verify each team before activating school access.':
    'All teams matched. Coach access and reviewer shifts will open after safety activation.'}</p>}
   {page.view==='catalog'&&current.view==='catalog'&&<>
    <div className={shared.pages}>
     <h2>Schools &amp; instructors <span>{page.total}</span></h2>
     <button disabled={busy} className={shared.primary} onClick={()=>edit({action:'register'})}>Register school</button>
     {page.ready&&<button disabled={busy} onClick={()=>edit({action:'lesson'})}>Set up supervised lessons</button>}
    </div>
    <form className={styles.search} key={current.search} onSubmit={event=>{
     event.preventDefault()
     const search=String(new FormData(event.currentTarget).get('search')??'').trim()
     void open({view:'catalog',search})
    }}>
     <label>Find a school or instructor<input type="search" placeholder="Name or ID" maxLength={96} name="search" defaultValue={current.search}/></label>
     <button disabled={busy}>Search</button>
     {current.search&&<button disabled={busy} type="button" onClick={()=>open(start)}>Clear</button>}
    </form>
    {!page.items.length&&<p className={shared.empty}>{current.search?'No matching schools. Clear your search to see the registry.':'No verified schools yet. Start with the school’s official records.'}</p>}
    {page.items.map(item=><article className={shared.card} key={item.school}>
     <div className={shared.meta}><span>{item.school}</span>{item.active} active {item.active===1?'appointment':'appointments'}</div>
     <h3>{item.name}</h3>
     <Reviewers counts={item.coverage}/>
     {item.restricted?<p>Another admin must manage this school.</p>:
      (page.ready||page.unassigned>0)&&<div className={shared.actions}>
       <button disabled={busy} onClick={()=>open({view:page.ready?'program':'legacy',site:item})}>{page.ready?'Manage coaches':'Match existing teams'}</button>
      </div>}
    </article>)}
   </>}
   {(page.view==='program'||page.view==='legacy')&&site&&<>
    <Reviewers counts={page.coverage}/>
    <div className={shared.pages}>
     <h2>{page.view==='program'?'Coach access':'Unmatched teams'} <span>{page.total}</span></h2>
     {page.view==='program'&&!site.instructor&&<button className={shared.primary} disabled={busy} onClick={()=>edit({action:'appoint'})}>Authorize coach</button>}
    </div>
    <p>{page.view==='program'?'Use a new appointment for each season. Times are local to this device.':'Choose only teams that belong to this school, including past seasons. Matching is permanent.'}</p>
    {!page.items.length&&<p className={shared.empty}>{page.view==='program'?'No coaches appointed yet.':'No unmatched teams left.'}</p>}
    {page.items.map(staff=>{
     const expired=Date.parse(staff.until)<=Date.now()
     const rights=(Object.keys(permissions) as (keyof typeof permissions)[]).filter(key=>staff.rights[key])
     return <article className={shared.card} key={staff.office}>
      <div className={shared.meta}><span>{staff.suspended?'Suspended':expired?'Expired':staff.eligible?'Active':'Ineligible'}</span>{reference(staff.office)}</div>
      <h3>{staff.label}</h3>
      <p>{staff.hint} · {ends(staff.until)}</p>
      <p className={shared.note}>{['Family links',...rights.map(key=>permissions[key])].join(' · ')}</p>
      {staff.restricted?<p>Another admin must manage this appointment.</p>:<div className={shared.actions}>
       {page.view==='legacy'?<button disabled={busy} onClick={()=>edit({action:'map',staff})}>Match team</button>:!expired&&<>
        {staff.eligible&&!site.instructor&&<button disabled={busy} onClick={()=>edit({action:'change',staff})}>{staff.suspended?'Restore access':'Edit access'}</button>}
        {!staff.suspended&&<button className={styles.end} disabled={busy} onClick={()=>{
         if(confirm('Suspend '+staff.hint+' for '+staff.label+' at '+site.name+'? Access for this appointment and its family links will stop.'))
          save({action:'suspend',office:staff.office,revision:staff.revision,school:site.school,confirmed:true})
        }}>Suspend</button>}
       </>}
      </div>}
     </article>
    })}
   </>}
   {page.view==='duties'&&<>
    <div className={shared.pages}>
     <h2>Alert duty <span>{page.total}</span></h2>
     <button disabled={busy} className={shared.primary} onClick={()=>edit({action:'assign'})}>Assign reviewer</button>
    </div>
    <p>Shifts apply across schools. Check each school for independent coverage. Assigning a shift does not turn on email alerts.</p>
    {!page.items.length&&<p className={shared.empty}>No reviewers assigned. Choose a primary and a different backup.</p>}
    {page.items.map(reviewer=><article className={shared.card} key={reviewer.reviewer}>
     <div className={shared.meta}><span>{reviewer.duty==='primary'?'Primary':'Backup'}</span>{reference(reviewer.reviewer)}</div>
     <h3>{reviewer.hint}</h3>
     <p>{!reviewer.eligible?'Ineligible':Date.parse(reviewer.until)<=Date.now()?'Expired':'On duty until'} · {ends(reviewer.until)}</p>
     {reviewer.restricted?<p>Another admin must manage your shift.</p>:<div className={shared.actions}>
      {reviewer.eligible&&<button disabled={busy} onClick={()=>edit({action:'renew',reviewer})}>Edit duty</button>}
      <button className={styles.end} disabled={busy} onClick={()=>{
       if(confirm('End '+reviewer.duty+' duty for '+reviewer.hint+' across all schools? Check coverage after this change.'))
        save({action:'endDuty',reviewer:reviewer.reviewer,revision:reviewer.revision,confirmed:true})
      }}>End duty</button>
     </div>}
    </article>)}
   </>}
   {(page.offset>0||page.total>setupPageSize)&&<div className={shared.pages}>
    {page.offset>0&&<button disabled={busy} onClick={()=>open(current,page.offset-setupPageSize)}>Previous</button>}
    <span>Page {page.offset/setupPageSize+1}</span>
    {page.offset+setupPageSize<page.total&&<button disabled={busy} onClick={()=>open(current,page.offset+setupPageSize)}>Next</button>}
   </div>}
  </>}
 </section>
}
