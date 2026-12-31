import type {SupabaseClient} from '@supabase/supabase-js'
import './league-subs.css'
import {Clipboard} from '@capacitor/clipboard'
import {leagueSubUrl,subToken,type SubAction,type SubInbox,type SubPerson,type SubPlace,type SubPreview,type SubRequest,type SubSlot} from '../../lib/league-sub-contract'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import {canPickPlayers,canTextPlayer,pickPlayers,inviteText,shareInvitation} from './team-contacts'

const failures:Record<string,string>={
 adult:'League sub invitations are for adults. Check your age settings in Your account.',
 missing:'This invitation is no longer available to this account.',
 stale:'The court or invitation changed. Refresh to see the current lineup.',
 pending:'Someone already asked for cover. Refresh to see the request.',
 unavailable:'That player is unavailable. Choose another player.',
 rate_limited:'Give the player time to reply. Try again later.',
 busy:'Another league court overlaps this match. Your place hasn’t changed.',
 eligibility:'The coordinator needs to check this player’s league entry or display name first.',
 unauthorized:'Sign in again to open League subs.',
}
type Reply=Partial<SubInbox>&{ok:boolean;owner:string;code:string;people?:SubPerson[];preview?:SubPreview;token?:string;id?:string}
export async function leagueSubCall(client:SupabaseClient,owner:string,active:()=>boolean,send:ScenarioSend,data:SubAction){
 const session=await scenarioOwner(client,owner,active)
 const r=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/subs',method:'POST',
  headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
  data,disableRedirects:true,webFetchExtra:{cache:'no-store'},responseType:'json',connectTimeout:12000,readTimeout:30000})
 await scenarioOwner(client,owner,active)
 const body=r.data as Reply
 if(r.status!==200||body?.ok!==true||body.owner!==owner)throw new SubError(failures[body?.code]||'Couldn’t check League subs. Refresh before trying again.')
 return body
}
class SubError extends Error{}
const summary=(p:SubPlace)=>{
 const date=new Intl.DateTimeFormat('en-US',{timeZone:p.zone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(p.starts))
 const court=p.court&&(/^court\b/i.test(p.court)?p.court:'Court '+p.court)
 const venue=[p.venue,!p.venue?.toLowerCase().endsWith(court.toLowerCase())&&court].filter(Boolean).join(' · ')
 return `<div class="ls-match"><small>${html(p.title)}</small><strong>${html(date)}</strong>
 <span>${html(venue)}</span></div>`
}
const button=(action:string,label:string,style='plain')=>`<button type="button" class="ls-${style}" data-sub="${html(action)}">${html(label)}</button>`
const prompt=(text:string)=>`<label class="ls-check"><input type="checkbox" data-opt-in><span>${text}</span></label>`
const choices=(key:string)=>`<p>Your name will appear on the match if the coordinator approves. This covers one match.</p>
 ${prompt('Let the coordinator add me to this league’s sub list for future matches.')}
 <div class="ls-actions">${button('yes:'+key,'I can play','main')}${button('no:'+key,'Decline')}</div>`
const waiting=(r:SubRequest)=>r.state==='invited'||r.state==='review'
function requestCard(r:SubRequest){
 const key=r.id,review=r.manager&&r.state==='review',reply=r.recipient&&r.state==='invited'
 const state={approved:'Confirmed',review:'Coordinator review',invited:'Awaiting reply',cancelled:'Cancelled',declined:'Declined',changed:'Match changed'}[r.state]
 const name=r.recipient?(reply?r.from+' invited you':r.state==='approved'?'You’re on court':'Your reply'):r.to||'Private link'
 const line=r.place.player&&(!reply||r.place.player!==r.from)?'Covering for '+r.place.player:''
 return `<article class="ls-card"><div class="ls-kicker">${reply?'Your invitation':state}</div>
  <h3>${html(name)}</h3>${line?`<p>${html(line)}</p>`:''}${summary(r.place)}
  ${reply?choices(key):review?`
   <p>Check eligibility before confirming. This updates ${r.place.weekly?'all three sets on this court':'this match and score access'}. Season entries stay the same.</p>
   ${r.volunteer?prompt('Add this volunteer to the league sub list.'):''}
   <div class="ls-actions">${button('approve:'+key,'Approve sub','main')}${button('deny:'+key,'Decline')}</div>`
  :waiting(r)?`<p>${r.recipient?'Wait for approval before heading to court.':'The original player keeps the spot until approval.'}</p>
   ${button('cancel:'+key,r.recipient?'Withdraw offer':r.channel==='link'&&r.state==='invited'?'Revoke link':'Cancel request')}`
  :''}</article>`
}

export function openLeagueSubs(client:SupabaseClient,owner:string,current:()=>boolean,send:ScenarioSend,
 options:{league?:string;match?:string;token?:string;trigger?:HTMLElement},closed:(changed:boolean)=>void){
 const el=document.createElement('dialog')
 el.className='ls-sheet'
 el.setAttribute('aria-label','League subs')
 el.innerHTML=`<header><button type="button" data-sub="back" aria-label="Back">${nativeActionIcon('back')}</button>
 <h2>League subs</h2>${button('close','Close')}</header><div class="ls-scroll"><div role="status" aria-live="polite"></div><div data-body></div></div>`
 const main=el.querySelector<HTMLElement>('[data-body]')!,status=el.querySelector<HTMLElement>('[role=status]')!
 let disposed=false,busy=false,changed=false,mode='home',scope=options.league,match=options.match
 let inbox:SubInbox={slots:[],requests:[],pool:[]},slot:SubSlot|undefined,people:SubPerson[]=[],choice:SubPerson|undefined
 let token=options.token||'',url='',linkId='',pickedPhone=''
 const active=()=>!disposed&&current()
 const api=(data:SubAction)=>leagueSubCall(client,owner,active,send,data)
 const dispose=()=>{disposed=true;token=url=pickedPhone='';el.remove()}
 const finish=()=>{if(disposed)return;dispose();if(current()){closed(changed);options.trigger?.focus({preventScroll:true})}}
 const message=(text:string)=>{status.textContent=text;status.parentElement!.scrollTop=0}
 const paint=(page:string,content:string,note='')=>{
  if(!active())return
  mode=page;main.innerHTML=content;message(note)
  el.querySelector<HTMLButtonElement>('[data-sub=back]')!.hidden=page==='home'
  const title=main.querySelector<HTMLElement>('h3')
  if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
 }
 const run=async(work:()=>Promise<void>)=>{
  if(busy||!active())return
  busy=true;el.setAttribute('aria-busy','true');status.textContent=''
  try{await work()}catch(e){
   if(active()){
    if(!main.childElementCount)paint('home','<h3>League subs</h3>'+button('refresh','Refresh'))
    message(e instanceof SubError?e.message:'Couldn’t complete that step. Refresh before trying again.')
   }
  }finally{busy=false;el.removeAttribute('aria-busy')}
 }
 const list=()=>{
  const requests=inbox.requests.filter(r=>!match||r.place.match===match)
  const live=requests.filter(waiting)
  const needs=live.filter(r=>r.manager&&r.state==='review'||r.recipient&&r.state==='invited')
  const pending=live.filter(r=>!needs.includes(r))
  const previous=requests.filter(r=>!waiting(r))
  const slots=inbox.slots.filter(s=>(!match||s.match===match)&&!live.some(r=>r.place.match===s.match&&r.place.seat===s.seat))
  const courts=new Map<string,SubSlot[]>()
  for(const spot of slots){
   const id=spot.match+'-'+spot.court
   if(!courts.has(id))courts.set(id,[])
   courts.get(id)!.push(spot)
  }
  const group=(label:string,rows:SubRequest[])=>rows.length?`<section><h3>${label}</h3>${rows.map(requestCard).join('')}</section>`:''
  return `<div class="ls-hero"><div class="ls-kicker">Match day</div><h3>${needs.length?'Your move':match?'Match cover':inbox.slots.some(s=>s.manager)?'Manage subs':'Find a sub'}</h3></div>
   <div class="ls-bar">${button('paste','Open invite link')}${button('refresh','Refresh')}</div>
   ${group('Needs your reply',needs)}${group('In progress',pending)}
   ${slots.length?`<section><h3>${match?(slots.length>1?'Court assignment':'Your match'):'Upcoming matches'}</h3>${Array.from(courts.values()).map(spots=>`
    <article class="ls-card">${summary(spots[0])}
     ${spots.length>1?'<small>Who needs a sub?</small>':''}
     ${spots.map(s=>button('slot:'+inbox.slots.indexOf(s),s.manager?(spots.length>1?s.player:'Find a sub for '+s.player):'Find a sub',spots.length>1?'plain':'main')).join('')}</article>`).join('')}</section>`:
   !live.length?`<p class="ls-empty">${match?'No open spots for this match.':'Upcoming singles and weekly doubles appear here when your league entry is linked. Team matches use Team chat → Match Day.'}</p>`:''}
   ${match||scope?button('all','All leagues & invitations'):''}
   ${inbox.pool.length&&!match?`<section><h3>League sub list</h3>${inbox.pool.map((p,i)=>`<div class="ls-person"><span><strong>${html(p.self?'You':p.name)}</strong><small>${html(p.title)}</small></span>${button('remove:'+i,p.self?'Leave':'Remove')}</div>`).join('')}</section>`:''}
   ${previous.length?`<details ${match||previous.some(r=>r.state==='approved'&&Date.parse(r.place.starts)>Date.now())?'open':''}><summary>Recent decisions · ${previous.length}</summary>${previous.map(requestCard).join('')}</details>`:''}`
 }
 const reload=async(note='')=>{
  token=url=pickedPhone=linkId=''
  const data=await api({action:'inbox',...(scope?{league:scope}:{})})
  if(!data.slots||!data.requests||!data.pool)throw Error()
  inbox={slots:data.slots,requests:data.requests,pool:data.pool}
  paint('home',list(),note)
 }
 const showPreview=async()=>{
  const data=await api({action:'preview',token})
  if(!data.preview)throw Error()
  paint('preview',`<article class="ls-card"><div class="ls-kicker">Sub invitation</div><h3>${html(data.preview.from)} invited you</h3>${summary(data.preview.place)}${choices('link')}</article>`)
 }
 const position=()=>({league:slot!.league,match:slot!.match,seat:slot!.seat,revision:slot!.revision})
 const picker=()=>{
  const list=(kind:SubPerson['channel'],label:string,empty:string)=>{
   const rows=people.filter(p=>p.channel===kind)
   return `<section><h3>${label}</h3>${rows.length?rows.map(p=>`<button type="button" class="ls-person" data-sub="player:${people.indexOf(p)}">
    <span aria-hidden="true" class="ls-avatar">${html(p.name.trim()[0]?.toUpperCase())}</span><strong>${html(p.name)}</strong><span aria-hidden="true">›</span></button>`).join(''):`<p>${empty}</p>`}</section>`
  }
  paint('picker',`<h3>Who can cover?</h3>${summary(slot!)}
    <div class="ls-actions">${canTextPlayer()&&canPickPlayers()?button('phone','Phone contact'):''}${button('link','Share a link','main')}</div>
    <p>Invite one player. They’ll reply before the coordinator confirms.</p>
    ${people.length>7?'<input type="search" data-filter placeholder="Search players" aria-label="Search players">':''}
    ${slot!.manager?list('pool','League sub list','Approved volunteers will appear here.'):''}
    ${list('contact','My Players','No available contacts. You can share a private link.')}
    ${list('league','League players','No other eligible players are free for this time.')}`)
  const search=main.querySelector<HTMLInputElement>('[data-filter]')
  if(search)search.oninput=()=>main.querySelectorAll<HTMLElement>('.ls-person').forEach(row=>{row.hidden=!(row.textContent||"").toLowerCase().includes(search.value.trim().toLowerCase())})
 }
 const back=()=>{
  if(busy)return true
  if(mode==='home')finish()
  else if(mode==='confirm'||mode==='phone')picker()
  else void run(()=>reload())
  return true
 }
 function confirm(person?:SubPerson,phone='',name=''){
  choice=person;pickedPhone=phone
  paint('confirm',`<h3>${html(person?'Invite '+person.name+'?':phone?'Text '+name+'?':'Share a private link?')}</h3>
    ${summary(slot!)}<p>${person?'They’ll see the request in TenAceIQ.':'Anyone with this one-use link can review the time and location. Send it to one trusted adult. You can revoke it before approval.'}</p>
    ${button('send',person?'Send invitation':phone?'Create text invite':'Create invite link','main')}${button('back','Choose someone else')}`)
 }
 async function share(){
  if(pickedPhone)await inviteText(pickedPhone,url,'availability')
  else await shareInvitation('availability',{title:'Can you sub?',url})
 }
 const act=async(action:string,key:string,opt:boolean)=>{
  if(action==='refresh')return reload()
  if(action==='all'){scope=match=undefined;return reload()}
  if(action==='paste')return paint('paste',`<h3>Open an invitation</h3><label>Paste the full TenAceIQ link<input type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.tenaceiq.com/…" data-link></label>${button('review','Review match','main')}`)
  if(action==='review'){
   token=subToken(main.querySelector<HTMLInputElement>('[data-link]')!.value.trim())||''
   if(!token)return message('Paste the complete League subs link from your invitation.')
   return showPreview()
  }
  if(action==='slot'){
   slot=inbox.slots[Number(key)]
   people=(await api({action:'options',...position()})).people||[]
   return picker()
  }
  if(action==='phone'){
   const entries=await pickPlayers()
   if(!active()||!entries.length)return
   const contact=entries[0]
   if(entries.length!==1||!contact.phones.length)return message('Select one contact with a phone number.')
   if(contact.phones.length===1)return confirm(undefined,contact.phones[0],contact.player||'this player')
   paint('phone',`<h3>Which number?</h3>${contact.phones.map((number,i)=>button('number:'+i,number)).join('')}`)
   main.querySelectorAll<HTMLButtonElement>('[data-sub^="number:"]').forEach((b,i)=>b.onclick=e=>{
    e.stopPropagation();confirm(undefined,contact.phones[i],contact.player||'this player')
   })
   return
  }
  if(action==='player')return confirm(people[Number(key)])
  if(action==='link')return confirm()
  if(action==='send'){
   const result=await api(choice?{action:'ask',...position(),channel:choice.channel,target:choice.id}:{action:'ask',...position(),channel:'link'})
   changed=true
   if(choice)return reload('Invitation sent. Your court stays the same until approval.')
   if(!result.token||!result.id||!active())throw Error()
   url=leagueSubUrl+'#'+result.token;linkId=result.id
   paint('share',`<h3>Private link ready</h3>${summary(slot!)}<p>Send this link to one person. Once you leave, you can revoke it from In progress.</p>
    ${button('share',pickedPhone?'Open Messages':'Share link','main')}${button('copy','Copy link')}${button('refresh','Done')}${button('cancel:'+linkId,'Revoke link')}`)
   return
  }
  if(action==='share')return share()
  if(action==='copy'){await Clipboard.write({string:url});message('Link copied.');return}
  if(action==='cancel'||action==='remove'){
   const pool=action==='remove'?inbox.pool[Number(key)]:undefined
   const label=pool?(pool.self?'Leave the sub list?':'Remove '+pool.name+'?'):'Close this request?'
   paint('check',`<h3>${html(label)}</h3><p>${pool?'Already approved matches stay in place.':'This ends the invitation. The original player keeps the spot.'}</p>${button(pool?'leave:'+key:'stop:'+key,pool?'Confirm removal':'Close request','main')}${button('refresh','Keep it')}`)
   return
  }
  let note='Request closed.'
  if(action==='yes'||action==='no'){
   const yes=action==='yes'
   await api({action:'reply',...(key==='link'?{token}:{id:key}),yes,volunteer:yes&&opt})
   note=yes?'Offer sent. Wait for coordinator approval.':'Invitation declined.'
  }else if(action==='approve'||action==='deny'){
   const yes=action==='approve'
   await api({action:'decide',id:key,yes,pool:yes&&opt})
   note=yes?'Sub approved. The court is updated.':'Request declined. The original player keeps the spot.'
  }else if(action==='stop')await api({action:'cancel',id:key})
  else if(action==='leave'){
   const item=inbox.pool[Number(key)]
   await api({action:'remove',league:item.league,member:item.member})
   note='Sub list updated.'
  }else return
  changed=true
  await reload(note)
 }
 el.onclick=e=>{
  const target=(e.target as Element).closest<HTMLButtonElement>('[data-sub]')
  if(!target||!active())return
  const [action,key]=target.dataset.sub!.split(':')
  if(action==='close'){finish();return}
  if(action==='back'){back();return}
  const opt=target.closest('article')?.querySelector<HTMLInputElement>('[data-opt-in]')?.checked===true
  void run(()=>act(action,key,opt))
 }
 el.oncancel=e=>{e.preventDefault();back()}
 document.body.append(el);el.showModal()
 void run(async()=>{
  if(token)return showPreview()
  await reload()
  if(!active()||!match)return
  const index=inbox.slots.findIndex(s=>s.match===match&&!s.manager)
  if(index!==-1&&!inbox.requests.some(r=>r.place.match===match&&waiting(r)))await act('slot',String(index),false)
 })
 return {dispose,back,isOpen:()=>!disposed}
}
