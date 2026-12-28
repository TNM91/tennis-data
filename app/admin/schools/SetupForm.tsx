import {useState,type FormEvent} from 'react'
import {permissions,schoolIdPattern,type Coach,type Duty} from '@/lib/school-setup'
import shared from '../school-safety/safety.module.css'
import styles from './setup.module.css'

export type Editor=
 | {action:'register'|'appoint'|'assign'|'lesson'}
 | {action:'map'|'change';staff:Coach}
 | {action:'renew';reviewer:Duty}
const titles={
 lesson:'Set up supervised lessons',
 register:'Register school',appoint:'Authorize coach',change:'Update access',
 map:'Match team',assign:'Assign reviewer',renew:'Update duty',
}
const localTime=(iso?:string)=>{
 if(!iso)return ''
 const date=new Date(iso)
 return new Date(date.getTime()-60000*date.getTimezoneOffset()).toISOString().slice(0,16)
}

type Props={
 editor:Editor
 school:string
 sameName:boolean
 busy:boolean
 save:(payload:Record<string,unknown>)=>void
 cancel:()=>void
}

export function SetupForm({editor,school,sameName,busy,save,cancel}:Props){
 const [openedAt]=useState(()=>Date.now())
 const {action}=editor
 const lesson=action==='lesson'
 const coach=action==='appoint'||action==='change'
 const duty=action==='assign'||action==='renew'
 const staff='staff' in editor?editor.staff:undefined
 const reviewer='reviewer' in editor?editor.reviewer:undefined
 const title=staff?.suspended&&action==='change'?'Restore access':titles[action]
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy)return
  const data=new FormData(event.currentTarget)
  const value=(key:string)=>String(data.get(key)??'').trim()
  const payload:Record<string,unknown>={action,confirmed:data.has('confirmed'),method:duty?'duty':value('method')}
  if(!duty)payload.school=action==='register'||lesson?value('school').toUpperCase():school
  if(lesson)Object.assign(payload,{label:value('label'),email:value('email'),athlete:value('athlete'),
   guardian:value('guardian'),ages:data.has('ages'),relationship:data.has('relationship')})
  if(action==='register')payload.distinctSchool=data.has('distinctSchool')
  if(action==='register'||action==='appoint')payload.label=value('label')
  if(action==='appoint'||action==='assign')payload.email=value('email')
  if(staff)Object.assign(payload,{office:staff.office,revision:staff.revision})
  if(reviewer)Object.assign(payload,{reviewer:reviewer.reviewer,revision:reviewer.revision})
  if(duty)payload.duty=value('duty')
  if(coach)payload.rights=Object.fromEntries(Object.keys(permissions).map(k=>[k,data.has(k)]))
  if(coach||duty||lesson){
   const time=new Date(value('until'))
   if(!Number.isFinite(time.getTime()))return
   payload.until=time.toISOString()
  }
  save(payload)
 }
 return <form className={shared.card} onSubmit={submit} autoComplete="off">
  <h2>{title}</h2>
  {staff&&<p>{staff.label} · {staff.hint} · #{staff.office.slice(0,8)}</p>}
  {staff?.suspended&&action==='change'&&<p className={shared.warning}>Check existing family links before restoring access. Eligible links may become active again.</p>}
  {reviewer&&<p>{reviewer.hint} · #{reviewer.reviewer.slice(0,8)}</p>}
  {action==='register'&&<p>Check the registry first. Use one permanent ID for all teams and seasons at this school.</p>}
  {action==='map'&&<p className={shared.warning}>This permanently links the team to {school}. Check the school records before matching.</p>}
  {duty&&<p>This shift covers all schools where the reviewer is independent. Only adult admins with confirmed accounts can take a shift.</p>}
  <fieldset className={styles.form} disabled={busy}>
   {lesson&&<>
    <p>One instructor and one family per appointment. The athlete approves first, then the guardian confirms. Use the same instructor ID for future families.</p>
    <label>Instructor ID<input required name="school" autoCapitalize="characters" pattern="IC-[A-Z0-9]{3,12}" placeholder="IC-TOPSPIN" maxLength={15}/></label>
    <label>Instructor or academy name<input required name="label" minLength={2} maxLength={72}/></label>
    <label>Instructor account<input required name="email" type="email" maxLength={254}/></label>
    <label>Athlete account<input required name="athlete" type="email" maxLength={254}/></label>
    <label>Guardian account<input required name="guardian" type="email" maxLength={254}/></label>
    <label className={styles.choice}><input required type="checkbox" name="ages"/>I independently checked that the instructor and guardian are adults and the athlete is 13–17.</label>
    <label className={styles.choice}><input required type="checkbox" name="relationship"/>I verified the guardian’s relationship with the athlete and confirmed all three accounts.</label>
    <p>Keep dates of birth and identity documents out of TenAceIQ. Two independent safety reviewers must be on duty.</p>
   </>}
   {action==='register'&&<>
    <label>School name<input name="label" required minLength={2} maxLength={96}/></label>
    <label>Permanent school ID<input name="school" autoCapitalize="characters" required pattern={schoolIdPattern} minLength={3} maxLength={16} aria-describedby="id-guide"/></label>
    <p id="id-guide">Use 3–16 uppercase letters, numbers or hyphens. Start with a letter or number.</p>
    {sameName&&<label className={styles.choice}><input type="checkbox" name="distinctSchool" required/>I verified this is a different school with the same name.</label>}
   </>}
   {action==='appoint'&&<label>Team and season<input required minLength={2} maxLength={96} name="label" placeholder="Girls varsity · Spring 2027"/></label>}
   {(action==='appoint'||action==='assign')&&<label>Account email<input required type="email" autoCapitalize="none" maxLength={254} name="email"/></label>}
   {coach&&<>
    <p>Every appointment includes family link requests. Select only the tools the school approved for this season.</p>
    <fieldset className={styles.options}>
     <legend>Coach permissions</legend>
     {(Object.keys(permissions) as (keyof typeof permissions)[]).map(key=>
      <label key={key} className={styles.choice}><input type="checkbox" name={key} defaultChecked={staff?.rights[key]??false}/>{permissions[key]}</label>)}
    </fieldset>
   </>}
   {duty&&<label>Alert duty<select required name="duty" defaultValue={reviewer?.duty??''}>
    <option value="" disabled>Select a shift</option><option value="primary">Primary</option><option value="backup">Backup</option>
   </select></label>}
   {(duty||coach||lesson)&&<label>{duty?'Shift ends':lesson?'Access ends within 180 days':'Season ends'} (local time)
    <input name="until" type="datetime-local" required min={localTime(new Date(openedAt).toISOString())} max={lesson?localTime(new Date(openedAt+180*86400000).toISOString()):undefined} defaultValue={localTime((staff??reviewer)?.until)}/>
   </label>}
   {!duty&&<label>How did you verify this?<select required name="method" defaultValue="">
    <option value="" disabled>Choose a method</option>
    {lesson?<><option value="inPerson">In person</option><option value="verifiedRecords">Independently verified records</option></>:
     <><option value="district">District confirmation</option><option value="callback">Call to a published school number</option></>}
   </select></label>}
   <label className={styles.choice}><input type="checkbox" name="confirmed" required/>
    {lesson?'I verified the instructor’s credentials, identity and appointment dates.':duty?'I confirmed this reviewer and their shift.':coach?'I verified the coach, season and permissions with the school.':'I independently verified the school and its permanent ID.'}
   </label>
   <div className={shared.actions}>
    <button className={shared.primary} type="submit">{title}</button>
    <button type="button" onClick={cancel}>Cancel</button>
   </div>
  </fieldset>
 </form>
}
