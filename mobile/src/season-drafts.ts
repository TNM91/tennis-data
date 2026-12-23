import {readTeamNextMatchChange,type ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {formatCalendarDay} from '../../lib/calendar-date'
import {shiftCalendarDay} from './calendar-data'
import {html} from './match-details'
import {nextMatchTime} from './team-match-time'

type Match=ReviewedNextMatch
const limit=52
function validMatch(value:unknown){
 return readTeamNextMatchChange({expected:null,revision:'00000000-0000-4000-8000-000000000001',nextMatch:value})?.nextMatch
}
export function seasonDates(slot:Omit<Match,'opponent'>,opponents:string,interval:number,now=new Date()){
 const lines=opponents.trim().split(/\r?\n/).map(line=>line.trim())
 if(![7,14].includes(interval)||lines.length>limit||!validMatch({...slot,opponent:'Team'})||slot.date<todayDateKey(now,slot.timeZone))return []
 const rows:Match[]=[]
 for(const [index,opponent] of lines.entries()){
  if(opponent==='-'||/^bye$/i.test(opponent))continue
  const match=validMatch({...slot,opponent,date:shiftCalendarDay(slot.date,interval*index)})
  if(!match||match.time&&!nextMatchTime(match))return []
  rows.push(match)
 }
 return rows
}

export function seasonDrafts(owner:string,room:string){
 const key='tiq:season:v1:'+owner+':'+room
 function read():Match[]{
  try{
   const raw=JSON.parse(localStorage.getItem(key)??'[]')
   if(!Array.isArray(raw)||raw.length>limit)return []
   const rows=raw.map(validMatch)
   return rows.every(Boolean)?rows as Match[]:[]
  }catch{return []}
 }
 function write(rows:Match[]){
  try{
   if(rows.length)localStorage.setItem(key,JSON.stringify(rows))
   else localStorage.removeItem(key)
   return true
  }catch{return false}
 }
 function remove(match:Match){
  const rows=read(),index=rows.findIndex(row=>JSON.stringify(row)===JSON.stringify(match))
  if(index<0)return true
  rows.splice(index,1)
  return write(rows)
 }
 return {read,write,remove}
}

export const seasonRowHtml=(match:Match)=>`<div class="season-row">
 <small>${match.side==='home'?'Home · ':match.side==='away'?'Away · ':''}${html(formatCalendarDay(match.date))}</small>
 <strong>${html(match.opponent)}</strong>
 <span>${html(nextMatchTime(match)||'Time TBD')} · ${html(match.facility||'Venue TBD')}</span></div>`

export function mountSeason(host:HTMLElement,store:ReturnType<typeof seasonDrafts>,live:Match|null,zone:string,active:()=>boolean,review:(match:Match)=>void,publish:(matches:Match[])=>Promise<void>){
 const rows=store.read()
 const timeZone=live?.timeZone||zone
 const today=todayDateKey(new Date(),timeZone)
 const upcoming=rows.findIndex(m=>m.date>=todayDateKey(new Date(),m.timeZone))
 const start=live?shiftCalendarDay(live.date,7):today
 const zones=[...new Set([timeZone,zone,'America/New_York','America/Chicago','America/Denver','America/Phoenix','America/Los_Angeles','America/Anchorage','Pacific/Honolulu'])]
 host.innerHTML=`<details class="season-desk"><summary>${rows.length?'Season drafts · '+rows.length:'Plan a season'}</summary>
 <p>Private until shared. Publish all dates to team calendars${live?'. The current match stays live.':' or review one match.'}</p>
 ${rows.length?'<button type="button" data-publish-season>Share season with team</button>':''}
 ${rows.length?rows.map((match,i)=>`<article>${seasonRowHtml(match)}
 ${!live&&match.date>=todayDateKey(new Date(),match.timeZone)?`<button type="button" class="${upcoming===i?'':'secondary'}" data-season-review="${i}">Review match</button>`:
 match.date<todayDateKey(new Date(),match.timeZone)?'<small>Past date</small>':''}
 <details data-edit-season="${i}"><summary>Edit draft</summary><div></div></details></article>`).join(''):
 `<form data-season-form>
 <label>First date<input name="date" type="date" value="${start<today?today:start}" required></label>
 <label>Frequency<select name="interval"><option value="7">Weekly</option><option value="14">Every other week</option></select></label>
 <label>Usual time<input name="time" type="time" value="${html(live?.time||'')}"></label>
 <label>Time zone<select name="timeZone">${zones.map(z=>`<option value="${html(z)}">${html(z.replaceAll('_',' '))}</option>`).join('')}</select></label>
 <label>Usual venue<input name="facility" maxlength="160" value="${html(live?.facility||'')}"></label>
 <label>Opponents in order<textarea name="opponents" rows="4" required maxlength="6500" placeholder="Baseline Aces&#10;BYE&#10;Volley Club"></textarea></label>
 <p>One team per line, up to 52 slots. Enter BYE to skip a date.</p>
 <button type="submit" class="secondary">Preview dates</button>
 <div data-season-preview></div></form>`}
 <p aria-live="polite" data-season-notice></p></details>`
 const feedback=host.querySelector<HTMLElement>('[data-season-notice]')!
 const current=()=>active()&&host.isConnected
 const refresh=(message:string)=>{
  mountSeason(host,store,live,zone,active,review,publish)
  host.querySelector('details')!.open=true
  host.querySelector('[data-season-notice]')!.textContent=message
  host.querySelector('summary')!.focus()
 }
 const share=host.querySelector<HTMLButtonElement>('[data-publish-season]')
 if(share)share.onclick=async()=>{
  if(!current())return
  if(share.dataset.confirm!=='yes'){
   share.dataset.confirm='yes';share.textContent='Confirm sharing '+rows.length+' team dates'
   return
  }
  share.disabled=true
  try{
   await publish(rows)
   if(!current())return
   if(JSON.stringify(store.read())===JSON.stringify(rows)&&store.write([]))refresh('Shared with the team. Open Team season to view replies.')
   else feedback.textContent='Shared. Local drafts were kept.'
  }catch{if(current()){share.disabled=false;feedback.textContent='Could not confirm sharing. Check Team season for conflicts and remove past dates before retrying.'}}
 }
 host.querySelectorAll<HTMLButtonElement>('[data-season-review]').forEach(button=>button.onclick=()=>{
  if(!current()||live)return
  const match=rows[Number(button.dataset.seasonReview)]
  if(match.date<todayDateKey(new Date(),match.timeZone))return refresh('Review the updated dates.')
  review(match)
 })
 host.querySelectorAll<HTMLDetailsElement>('[data-edit-season]').forEach(editor=>editor.ontoggle=()=>{
  if(!current()||!editor.open||editor.querySelector('form'))return
  const index=Number(editor.dataset.editSeason),row=rows[index]
  const body=editor.querySelector('div')!
  body.innerHTML=`<form>
   <label>Opponent<input required maxlength="120" name="opponent" value="${html(row.opponent)}"></label>
   <label>Draft date<input required type="date" name="date" value="${row.date}"></label>
   <label>Time<input type="time" name="time" value="${row.time}"></label>
   <label>Time zone<select name="timeZone">${[...new Set([row.timeZone,...zones])].map(z=>`<option value="${html(z)}">${html(z.replaceAll('_',' '))}</option>`).join('')}</select></label>
   <label>Venue<input maxlength="160" name="facility" value="${html(row.facility)}"></label>
   <p aria-live="polite"></p>
   <button type="submit">Save draft changes</button>
   <button type="button" class="secondary" data-season-skip>Remove draft</button>
  </form>`
  const form=body.querySelector('form')!,error=body.querySelector('p')!
  const remove=body.querySelector<HTMLButtonElement>('[data-season-skip]')!
  remove.onclick=()=>{
   if(!current())return
   if(remove.dataset.confirm!=='yes'){remove.dataset.confirm='yes';remove.textContent='Confirm removal';return}
   if(store.remove(row))refresh('Draft removed.')
   else error.textContent='Could not remove the draft on this device.'
  }
  form.onsubmit=event=>{
   event.preventDefault()
   if(!current())return
   const change=validMatch(Object.fromEntries(new FormData(form)))
   if(!change||change.date<todayDateKey(new Date(),change.timeZone)||change.time&&!nextMatchTime(change)){
    error.textContent='Check the opponent, date and local start time.';return
   }
   if(live&&change.date<=live.date){error.textContent='Choose a date after the scheduled match.';return}
   if(rows.some((m,i)=>i!==index&&m.date===change.date)){error.textContent='Another draft uses this date.';return}
   if(JSON.stringify(rows)!==JSON.stringify(store.read()))return refresh('Drafts changed. Review the new dates.')
   const updated=rows.map((m,i)=>i===index?change:m).sort((a,b)=>a.date.localeCompare(b.date))
   if(!store.write(updated)){error.textContent='Could not save on this device.';return}
   refresh('Draft updated.')
  }
 })
 const form=host.querySelector<HTMLFormElement>('[data-season-form]')
 if(!form)return
 const preview=form.querySelector<HTMLElement>('[data-season-preview]')!
 form.oninput=()=>{preview.replaceChildren();feedback.textContent=''}
 form.onsubmit=event=>{
  event.preventDefault()
  if(!current())return
  const fields=new FormData(form)
  const field=(key:string)=>String(fields.get(key)??'')
  const plan=seasonDates({date:field('date'),time:field('time'),timeZone:field('timeZone'),facility:field('facility')},field('opponents'),Number(field('interval')))
  preview.replaceChildren()
  if(!plan.length){feedback.textContent='Check the start date and time. Include at least one opponent and use BYE for skipped dates.';return}
  if(live&&plan[0].date<=live.date){feedback.textContent='Start after your scheduled match.';return}
  feedback.textContent=''
  preview.innerHTML=`<h3 tabindex="-1">${plan.length} ${plan.length===1?'match':'matches'}</h3>${plan.map(seasonRowHtml).join('')}<button type="button">Save season drafts</button>`
  preview.querySelector('h3')!.focus()
  preview.querySelector('button')!.onclick=()=>{
   if(!current())return
   if(store.read().length)return refresh('Your saved drafts changed. Review them first.')
   if(!store.write(plan)){feedback.textContent='Could not save on this device. Check available storage.';return}
   refresh('Drafts saved. Nothing has been shared.')
  }
 }
}
