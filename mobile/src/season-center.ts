import type {SeasonDesk,SeasonMember,SeasonAnswer,HubChange} from '../../lib/team-season-hub'
import type {SeasonRow} from '../../lib/team-season-contract'
import {teamReplyLabels,type TeamMatchChoice} from '../../lib/team-match-replies-contract'
import {maxTeamLineupCourts} from '../../lib/team-match-lineup-contract'
import type {seasonLaunch} from './season-launch'
import {html} from './html'
import websiteUi from '../generated/website-ui.json'
import type {lineupPreview} from './season-lineup'
import type {SeasonHandoff} from './season-handoff'
import {nextMatchTime} from './team-match-time'
import {rosterGroups,prepareDate} from './season-prep'
import {matchLineupMessage} from './team-match-lineup'
import {formatCalendarDay} from '../../lib/calendar-date'

export type SeasonTools={
 sharePreview?:{team:string;open:(text:string,done:()=>void)=>void}
 start?:'schedule'|'answers'
 openImport?:(done:(published:boolean,reviewDate?:string,start?:'schedule'|'answers')=>void)=>void
 request:(change:HubChange)=>Promise<{desk?:SeasonDesk;saved?:number;stamp?:string|null;url?:string}>
 singles?:number
 editPlan:(plan:SeasonHandoff)=>void
 invites:Pick<ReturnType<typeof seasonLaunch>,'canInvite'|'invite'|'lineupDetails'|'activatePlan'>
}
type View='home'|'dashboard'|'roster'|'lineup'|'answers'|'feed'
type Group='all'|'joined'|'invited'|'unsent'
const choices:TeamMatchChoice[]=['in','maybe','out']
const plural=(n:number,word:string)=>n+' '+word+(n===1?'':word.endsWith('match')?'es':'s')
const short=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'})
const date=(r:SeasonRow)=>short.format(new Date(r.match.date+'T12:00:00Z'))
const names=(members:SeasonMember[])=>members.map(m=>html(m.name)).join(', ')
const label=(row:SeasonRow)=>html(date(row)+' · '+row.match.opponent)
const details=(row:SeasonRow)=>{
 const {side,facility}=row.match
 return html([side==='home'?'Home':side==='away'?'Away':'',nextMatchTime(row.match)||'Time TBD',facility].filter(Boolean).join(' · '))
}
const btn=(action:string,text:string,attr='',primary=false)=>`<button type="button" class="${primary?'hub-primary':'secondary'}" data-hub="${action}" ${attr}>${html(text)}</button>`
const option=(id:string,text:string,selected=false)=>`<option value="${html(id)}" ${selected?'selected':''}>${html(text)}</option>`
const hero=(title:string,copy:string)=>`<div class="hub-hero"><small>Match prep</small><strong>${html(title)}</strong><span>${html(copy)}</span></div>`
const groupLabels={all:'All contacts',unsent:'Not invited',invited:'Invited',joined:'Joined'}

const importButton=`<button type="button" class="secondary hub-import" data-hub="import" aria-haspopup="dialog">
 <span aria-hidden="true">${websiteUi.icons.imports}</span><span>Import roster &amp; schedule<small>Excel or CSV</small></span></button>`

function dashboard(desk:SeasonDesk,target:number,upload:string){
 const {contacts,rows,members}=desk
 const {joined,invited,unsent}=rosterGroups(desk)
 const upcoming=rows.map(row=>{
  const {short,available,awaiting}=prepareDate(desk,row.id,target,target%2)
  return {row,short,available,awaiting}
 })
 const gaps=upcoming.filter(d=>d.short)
 return `${hero('Captain center',plural(members.length,'team member')+' · '+plural(rows.length,'match'))}
 <div class="hub-section">
 <strong>Roster connections</strong>
 ${contacts.length?`<div class="hub-meter"><meter min="0" max="${contacts.length}" value="${joined.length}" aria-label="Connected players"></meter>
 <b>${joined.length}/${contacts.length}</b></div><span>${unsent.length} not invited · ${invited.length} invited · ${joined.length} joined</span>`:'<span>Import a roster to connect players already on your team.</span>'}
 ${upload}
 ${btn('roster','Review roster')}</div>
 <div class="hub-section"><strong>${!rows.length?'No upcoming team dates':!target?'Set a lineup size':gaps.length?plural(gaps.length,'date')+' short':'All dates covered'}</strong>
 ${rows.length?`<span>${target?target+' players per match · Only In counts.':'Choose players per match to see shortages.'}</span>${btn('lineup','Prepare lineups')}`:''}</div>
 ${upcoming.map(({row,short,available,awaiting})=>`<button type="button" class="secondary hub-fixture" data-hub="lineup" data-id="${row.id}">
 <small class="${short?'hub-warning':''}">${html(date(row))} · ${short?short+' short':available.length+' in'}</small>
 <strong>${html(row.match.opponent)}</strong><span>${details(row)}</span>
 <span>${available.length} in · ${awaiting.length} awaiting ›</span></button>`).join('')}`
}

function roster(desk:SeasonDesk,group:Group,filter:string,selected:string,invite:boolean,upload:string){
 const groups=rosterGroups(desk)
 const rows=group==='all'?desk.contacts:groups[group]
 const contacts=rows.filter(c=>c.player.toLowerCase().includes(filter.trim().toLowerCase()))
 const byId=new Map(desk.members.map(m=>[m.id,m]))
 const memberLabel=(m:SeasonMember)=>desk.members.some(other=>other.id!==m.id&&other.name===m.name)?m.name+' · '+m.id.slice(-4):m.name
 return `<strong>Roster connections</strong>
 <span>Match each imported player to a teammate. Connecting won’t change team access.</span>
 ${upload}
 <label>Show<select data-group>${(Object.keys(groupLabels) as Group[]).map(g=>option(g,groupLabels[g]+' ('+(g==='all'?desk.contacts:groups[g]).length+')',g===group)).join('')}</select></label>
 ${desk.contacts.length>6?`<input type="search" data-search aria-label="Search roster" placeholder="Find a player" value="${html(filter)}">`:''}
 ${contacts.length?'':'<span>No contacts in this view.</span>'}
 ${contacts.map(c=>{
  const member=c.memberId?byId.get(c.memberId):undefined
  const matches=member?[]:groups.suggestions(c)
  const best=matches.length===1?matches[0]:undefined
  const open=c.id===selected
  return `<div class="hub-person" data-contact="${c.id}">
  ${btn('person',c.player,`aria-expanded="${open}"`)}
  <span>${member?'Joined · '+html(memberLabel(member)):c.invited?'Invited':'Not invited'}${matches.length?' · '+plural(matches.length,'possible match'):''}</span>
  ${open?member?btn('disconnect','Disconnect roster entry'):`
   ${groups.available.length?`<label>Team member<select data-member>${option('','Choose a teammate',!best)}${[...matches,...groups.available.filter(m=>!matches.includes(m))].map(m=>option(m.id,(matches.includes(m)?'Suggested · ':'')+memberLabel(m),m===best)).join('')}</select></label>
   ${btn('connect','Confirm connection',best?'':'disabled',true)}`:'<span>No unlinked teammates yet.</span>'}
   ${invite?`<div class="hub-grid">${btn('share','Share invite')}${c.hasEmail?btn('email','Draft email'):''}</div>`:''}
   <span>Mark invited after sending the link.</span>${btn('invited',c.invited?'Undo invited':'Mark invited')}`:''}
  </div>`
 }).join('')}
 ${groups.available.length?`<details><summary>Already on the team (${groups.available.length})</summary><span>These members have no roster connection yet.</span><p>${names(groups.available)}</p></details>`:''}`
}

function lineup(desk:SeasonDesk,selected:string,target:number,singles:number,rotate:boolean,preview?:ReturnType<typeof lineupPreview>,canShare=false){
 const row=selected?desk.rows.find(r=>r.id===selected):desk.rows[0]
 if(!preview)return '<span>Refresh to check the latest replies.</span>'
 if(!row)return '<span>Match unavailable. Return to Captain center to choose another date.</span>'
 const plan=preview(row.id,target,singles,rotate)
 return `<strong>Lineup preview</strong>
 <label>Match date<select data-date>${desk.rows.map(r=>option(r.id,date(r)+' '+r.match.date.slice(0,4),r===row)).join('')}</select></label>
 <label>Players per match<select data-size>${option('0','Choose',!target)}${Array.from({length:maxTeamLineupCourts*2},(_,i)=>option(String(i+1),String(i+1),target===i+1)).join('')}</select></label>
 ${plan.html}
 ${canShare&&plan.pairings?btn('share-preview','Share with co-captain'):''}
 ${btn('match','Open match & reminders',`data-id="${row.id}"`)}`
}

function availability(rows:SeasonRow[],draft:Map<string,TeamMatchChoice>){
 const open=rows.filter(r=>!r.choice&&!draft.has(r.id)).length
 return `<strong>Season availability</strong><span>${open?plural(open,'date')+' to answer':'All dates answered'} · Review before saving.</span>
 ${open>1?btn('fill','Mark unanswered dates In'):''}
 ${rows.map(row=>`<div class="hub-section" data-row="${row.id}"><strong>${label(row)}</strong>
 <span>${details(row)}</span>
 <div class="season-choices" role="group" aria-label="${label(row)}">${choices.map(c=>btn('choice',teamReplyLabels[c],`data-choice="${c}" aria-pressed="${c===(draft.get(row.id)??row.choice)}"`)).join('')}</div></div>`).join('')}
 <div class="hub-save">${btn('save',draft.size?'Save '+plural(draft.size,'date'):'Save replies',draft.size?'':'disabled',true)}${draft.size?btn('clear','Reset changes'):''}</div>`
}

function calendar(stamp:string|null,url:string){
 return `<strong>Sync calendar</strong><span>Subscribe once to get new dates, court changes and cancellations. Refresh timing depends on your calendar app.</span>
 <div class="hub-section"><small>${stamp?'Private link active':'Team schedule'}</small>
 <span>Anyone with this link can see team match details. Keep it private.</span>
 ${url?`<input aria-label="Private calendar URL" data-url readonly value="${html(url)}">${btn('copy','Copy private link','',true)}
 <span>Save this link before closing. It’s only shown once.</span>`:stamp?'<span>Need the URL again? Replace the link and subscribe again.</span>':btn('rotate','Create private link','',true)}
 <span>Apple Calendar · Add a subscription calendar and paste the link.</span>
 <span>Google Calendar · On the web, choose Other calendars → From URL.</span></div>
 ${stamp?`<span>Replacing or revoking stops future updates from the old link.</span>${btn('rotate','Replace link')}${btn('revoke','Revoke link')}`:''}`
}

export function mountSeasonCenter(list:HTMLElement,captain:boolean,tools:SeasonTools,reload:()=>void,openMatch:(id:string)=>void){
 const host=document.createElement('div')
 const upload=captain&&tools.openImport?importButton:''
 host.className='season-center'
 list.before(host)
 let rows:SeasonRow[]=[],desk:SeasonDesk|undefined
 let preview:ReturnType<typeof lineupPreview>|undefined,rotate=false
 let view:View='home',group:Group='all',filter='',selected='',matchId='',target=0,singles=tools.singles??0
 let stamp:string|null=null,url='',busy=false,epoch=0,previewSize=0
 const draft=new Map<string,TeamMatchChoice>()
 const q=<T extends HTMLElement=HTMLElement>(selector:string)=>host.querySelector<T>(selector)
 function say(message:string){
  const status=q('[role=status]')
  if(status)status.textContent=message
 }
 function paint(message=''){
  list.hidden=view!=='home'
  const home=`${captain?`<button type="button" data-hub="dashboard" class="secondary hub-hero"><small>Season tools</small><strong>Captain center ›</strong><span>Roster, invites & lineups</span></button>`:''}
   ${upload}
   <div class="hub-grid">${rows.length?btn('answers','My replies'+(rows.some(r=>!r.choice)?' ('+rows.filter(r=>!r.choice).length+')':'')):''}${btn('feed','Sync calendar')}</div>`
  const content=view==='home'?home:view==='feed'?calendar(stamp,url):view==='answers'?availability(rows,draft):
   !desk?'':view==='dashboard'?dashboard(desk,target,upload):view==='roster'?roster(desk,group,filter,selected,tools.invites.canInvite,upload):
    lineup(desk,matchId,previewSize,singles,rotate,preview,!!tools.sharePreview)
  host.innerHTML=`${view==='home'?'':`<div class="hub-grid">${btn('back',view==='roster'||view==='lineup'?'‹ Captain center':'‹ Team season')}${view==='dashboard'||view==='roster'||view==='lineup'?btn('refresh','Refresh'):''}</div>`}
   <span role="status" aria-live="polite">${html(message)}</span>${content}`
 }
 function focus(selector:string){
  const el=q(selector)
  el?.focus({preventScroll:true})
  if(el&&(el.getBoundingClientRect().top<60||el.getBoundingClientRect().bottom>innerHeight-65))el.scrollIntoView({block:'center'})
 }
 function navigate(next:View){
  view=next;paint()
  focus(next==='home'?'button':'[data-hub=back]')
 }
 function confirmButton(button:HTMLButtonElement,question:string){
  if(button.dataset.confirm==='yes')return true
  button.dataset.confirm='yes';button.textContent=question;return false
 }
 async function run(action:(current:()=>boolean)=>Promise<void>){
  const token=epoch
  const current=()=>token===epoch&&host.isConnected
  if(busy||!current())return
  busy=true
  const enabled=host.querySelectorAll<HTMLInputElement>('button:enabled,select:enabled,input:enabled:not([readonly])')
  enabled.forEach(el=>el.disabled=true)
  host.setAttribute('aria-busy','true')
  say('Checking team…')
  try{await action(current)}
  catch{
   if(current()){
    say(view==='answers'?'Couldn’t confirm your changes. Return to Team season and reopen it to check the latest dates.':'Couldn’t confirm. Reopen Team season and check your access or connection.')
    q('[role=status]')?.scrollIntoView({block:'center'})
   }
  }finally{
   if(current()){
    enabled.forEach(el=>el.disabled=false)
    host.removeAttribute('aria-busy');busy=false
   }
  }
 }
 host.oninput=event=>{
  const input=event.target
  if(!(input instanceof HTMLInputElement)||!input.matches('[data-search]'))return
  filter=input.value;selected=''
  const pos=input.selectionStart
  paint();q('input')?.focus({preventScroll:true})
  q<HTMLInputElement>('input')?.setSelectionRange(pos,pos)
 }
 host.onchange=event=>{
  const el=event.target
  if(!(el instanceof HTMLSelectElement)||busy)return
  if(el.matches('[data-member]')){
   q<HTMLButtonElement>('[data-hub=connect]')!.disabled=!el.value
   return
  }
  if(el.matches('[data-group]')){group=el.value as Group;selected=''}
  if(el.matches('[data-size]'))previewSize=Number(el.value)
  if(el.matches('[data-singles]'))singles=Number(el.value)
  if(el.matches('[data-doubles]'))singles=previewSize-2*Number(el.value)
  if(el.matches('[data-date]'))matchId=el.value
  const key=Object.keys(el.dataset)[0]
  paint();focus('[data-'+key+']')
 }
 host.onclick=event=>{
  const b=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-hub]'):null
  if(!b||busy||b.disabled)return
  const action=b.dataset.hub,id=b.dataset.id
  if(action==='share-preview'&&captain&&view==='lineup'&&preview&&tools.sharePreview&&desk){
   const share=tools.sharePreview
   const row=desk.rows.find(r=>r.id===matchId)
   const picks=preview(matchId,previewSize,singles,rotate).pairings
   if(!row||!picks)return
   const names=(snapshot:SeasonDesk)=>picks.flatMap(c=>c.players.map(id=>snapshot.members.find(m=>m.id===id)?.name))
   const reviewed=names(desk)
   void run(async current=>{
    const fresh=await tools.invites.lineupDetails(row)
    if(!current())return
    const latest=fresh.preview(matchId,previewSize,singles,rotate).pairings
    if(JSON.stringify(latest)!==JSON.stringify(picks)||names(fresh.desk).some((name,index)=>name!==reviewed[index])){
     desk=fresh.desk;preview=fresh.preview
     paint('Availability changed. Review the new lineup before sharing.');focus('[data-date]');return
    }
    const label=share.team+' vs '+row.match.opponent+' on '+formatCalendarDay(row.match.date)+' '+nextMatchTime(row.match)
    const replies=new Map(fresh.desk.replies.filter(r=>r.matchId===matchId).map(r=>[r.memberId,r.choice]))
    const players=fresh.desk.members.filter(member=>replies.get(member.id)==='in').map(member=>({...member,choice:'in' as const}))
    try{
     const message=matchLineupMessage(picks,players,label.trim(),true)
     say('');share.open(message,()=>focus('[data-hub=share-preview]'))
    }catch{say('Check the lineup size and players before sharing.')}
   })
   return
  }
  if(action==='carry-lineup'&&captain&&view==='lineup'&&preview){
   const plan=preview(matchId,previewSize,singles,rotate).draft
   if(!plan)return
   void run(async current=>{
    const moved=await tools.invites.activatePlan(plan).catch(()=>null)
    if(!current())return
    if(moved){tools.editPlan(plan);return}
    preview=undefined
    paint(moved===false?'Match details or availability changed. Refresh your preview.':
     'Couldn’t confirm the move. Reload Next match to check the schedule.')
    focus('[data-hub=refresh]')
   })
   return
  }
  if(action==='strategy'){
   rotate=b.dataset.strategy==='rotate'
   paint();focus('[data-strategy][aria-pressed=true]')
   return
  }
  const contactId=b.closest<HTMLElement>('[data-contact]')?.dataset.contact
  const contact=desk?.contacts.find(c=>c.id===contactId)
  const personButton='[data-contact="'+contactId+'"] [data-hub=person]'
  if(action==='back'){
   if(draft.size&&!confirmButton(b,'Discard changes?'))return
   draft.clear();url='';selected=''
   navigate(view==='roster'||view==='lineup'?'dashboard':'home')
  }
  if(action==='import'&&captain&&tools.openImport){
   const openedAt=epoch
   tools.openImport((published,reviewDate,start)=>{
    if(epoch!==openedAt||!host.isConnected)return
    if(start){tools.start=start;reload();return}
    if(reviewDate){navigate('home');openMatch(reviewDate);return}
    if(published){success='Schedule updated.';reload();return}
    if(view==='home'){focus('[data-hub=import]');return}
    // Private contacts can change without a schedule being published.
    void run(async current=>{
     const result=await tools.request({kind:'desk'})
     if(!current())return
     desk=result.desk;selected='';paint()
     focus('[data-hub=import]')
    })
   })
   return
  }
  if(action==='lineup'||(action==='refresh'&&view==='lineup'))void run(async current=>{
   const result=await tools.invites.lineupDetails().catch(()=>null)
   if(!current())return
   if(!result){
    if(view!=='lineup')throw Error('Could not load lineup.')
    preview=undefined;paint('Couldn’t load the lineup.');focus('[data-hub=refresh]')
    return
   }
   desk=result.desk;preview=result.preview
   if(action==='lineup'){
    previewSize=target;matchId=id||desk.rows[0]?.id||'';rotate=false
   }
   navigate('lineup')
  })
  else if(action==='dashboard'||action==='refresh')void run(async current=>{
   const result=await tools.request({kind:'desk'})
   if(!current())return
   desk=result.desk;selected=''
   navigate(action==='dashboard'?'dashboard':view)
  })
  if(action==='roster'){filter='';group='all';navigate('roster')}
  if(action==='person'){selected=selected===contactId?'':contactId!;paint();focus(personButton)}
  if(contact&&contactId){
   if(action==='email'||action==='share')void run(async current=>{
    await tools.invites.invite(contactId,action)
    if(current()){paint('Mark invited once you’ve sent the link.');focus('[data-hub=invited]')}
   })
   if(action==='invited'||action==='connect'||action==='disconnect'){
    if(action==='disconnect'&&!confirmButton(b,'Disconnect? They stay on the team.'))return
    const memberId=contact.memberId??q<HTMLSelectElement>('[data-member]')?.value
    if(action!=='invited'&&!memberId)return
    void run(async current=>{
     const response=await tools.request(action==='invited'?{kind:'invite-status',contactId,invited:!contact.invited}:
      {kind:action,contactId,memberId:memberId!})
     if(!current())return
     desk=response.desk;selected=''
     paint(action==='connect'?'Connected to '+contact.player+'.':action==='disconnect'?'Connection removed.':'Invitation status updated.')
     focus(q(personButton)?personButton:'[data-group]')
    })
   }
  }
  if(action==='match'&&id){
   navigate('home');openMatch(id)
  }
  if(action==='answers')navigate('answers')
  if(action==='choice'){
   const match=b.closest<HTMLElement>('[data-row]')!.dataset.row!
   const choice=b.dataset.choice as TeamMatchChoice
   if(rows.find(r=>r.id===match)?.choice===choice)draft.delete(match)
   else draft.set(match,choice)
   paint();focus('[data-row="'+match+'"] [data-choice="'+choice+'"]')
  }
  if(action==='fill'){
   for(const r of rows)if(!r.choice&&!draft.has(r.id))draft.set(r.id,'in')
   paint();focus('[data-hub=back]')
  }
  if(action==='clear'){draft.clear();paint();focus('[data-hub=back]')}
  if(action==='save'&&draft.size)void run(async current=>{
   const answers:SeasonAnswer[]=rows.filter(r=>draft.has(r.id)).map(r=>({id:r.id,previous:r.choice,expected:r.match,choice:draft.get(r.id)!}))
   const result=await tools.request({kind:'answers',answers})
   if(!current()||result.saved!==answers.length)return
   success=answers.length+(answers.length===1?' reply':' replies')+' saved.'
   reset();reload()
  })
  if(action==='feed'||action==='rotate'||action==='revoke'){
   if(action!=='feed'&&stamp&&!confirmButton(b,action==='rotate'?'Replace and disable old link?':'Stop calendar updates?'))return
   void run(async current=>{
    const result=await tools.request(action==='feed'?{kind:'feed'}:{kind:action,stamp})
    if(!current())return
    stamp=result.stamp??null;url=result.url??''
    navigate('feed')
    if(action==='revoke')say('Link revoked.')
   })
  }
  if(action==='copy'&&url){
   const field=q<HTMLInputElement>('[data-url]')!
   field.select()
   void run(async current=>{
    try{await navigator.clipboard.writeText(url);if(current()){say('Private link copied.');b.textContent='Copied'}}
    catch{if(current()){field.disabled=false;field.focus();field.select();say('Select Copy to save the link.')}}
   })
  }
 }
 let success=''
 function reset(){
  epoch++;busy=false;host.removeAttribute('aria-busy')
  host.replaceChildren();list.hidden=false
  view='home';selected='';desk=undefined;preview=undefined;url='';stamp=null;draft.clear()
 }
 return {reset,answers:()=>navigate('answers'),refresh(next:SeasonRow[],needed:number){
  rows=next;target=needed;paint(success);success=''
 }}
}
