import {coverList,coverRequest,type CoverOffer} from './practice-cover'
import {arrivalMarks,courtReadiness,practiceCover} from './practice-readiness'
import {recapText,type RecapSource} from '../../lib/practice-recap-card'
import {practiceCard} from './practice-recap-card'
import {recap,gameEditor,type Results,type ScoreEdit} from './practice-results'
import {livePractice,bindPracticeClock,captainLive} from './practice-live'
import {rotatePractice,pairOpeningRound} from './practice-rotations'
import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp} from '@capacitor/core'
import {formatCaptainPracticeDate,formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {practiceId} from '../../lib/native-player-practice-contract'
import {html} from './html'
import {loadPractices,type NativePractice} from './captain-practices-data'
import type {TeamScope} from './team-room-data'

type Person={id:string;name:string}
type Seat={round?:number;id:string;court:number;seat:number}
type Court={number:number;players:Person[]}
function repeatedPairs(rounds:Court[][],index:number){
 const pairs=(round:Court[])=>round.flatMap(c=>c.players.length===4?[c.players.slice(0,2),c.players.slice(2)]:[])
 const key=(pair:Person[])=>pair.map(p=>p.id).sort().join('/')
 const seen=new Set(rounds.slice(0,index).flatMap(pairs).map(key))
 return pairs(rounds[index]).filter(pair=>seen.has(key(pair))).map(pair=>
  '<p class="rotation-repeat">Repeat partners · '+pair.map(x=>html(x.name)).join(' &amp; ')+'</p>').join('')
}
function roundPreview(rounds:Court[][],review:boolean,swapRound:number){
 return rounds.slice(1).map((courts,i)=>`<section class="rotation-round">
  <h3>Round ${i+2}</h3>
  ${courts.map(c=>{
   const names=c.players.map(x=>html(x.name))
   return `<div><small>Court ${c.number} · ${['','','Singles','Rotation','Doubles'][names.length]}</small>
    ${names.length===4?`<span>A</span><strong>${names.slice(0,2).join(' &amp; ')}</strong><span>B</span><strong>${names.slice(2).join(' &amp; ')}</strong>`:
     `<strong class="rotation-full">${names.join(names.length===2?' vs ':' · ')}</strong>`}</div>`
  }).join('')}
  ${review?repeatedPairs(rounds,i+1):''}
  ${!review?'':swapRound===i+1?`<form data-round-swap>
   ${['first','second'].map((field,k)=>`<label>${k?'Swap with':'Swap player'}<select required name="${field}">
    <option value="">Choose player</option>
    ${courts.map(c=>c.players.map((player,j)=>`<option value="${player.id}">Court ${c.number}${c.players.length===4?(j<2?' A':' B'):''} · ${html(player.name)}</option>`).join('')).join('')}
   </select></label>`).join('')}
   <output></output>
   <button type="submit">Swap in round ${i+2}</button>
   <button type="button" class="secondary" data-cancel-swap>Cancel</button>
  </form>`:`<button class="secondary" data-edit-round="${i+1}" ${swapRound?'disabled':''}>Swap players in round ${i+2}</button>`}
 </section>`).join('')
}
function arrange(players:Person[],singles:boolean){
 const courts:Court[]=[]
 let i=0
 while(i<players.length){
  const left=players.length-i
  const count=left===3?3:singles?2:left===5?3:Math.min(4,left)
  courts.push({number:courts.length+1,players:players.slice(i,i+count)})
  i+=count
 }
 return courts
}
export function openPracticeCourts(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onPosted?:(id:string)=>void,weekly?:{ids:string[];snapshot:string}){
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-roll practice-courts'
 dialog.setAttribute('aria-label','Practice courts')
 let closed=false,busy=false,review=false,done=false,snapshot='',notice='',pick='',singles=false
 let source:RecapSource|undefined,posted='',messageId=''
 const fromReport=!!weekly
 const options={attendance:false,scores:false}
 let game:{round:number;court:number}|null=null,results:Results|undefined,archive=false
 let live:ReturnType<typeof livePractice>,today=false,ending=false,shared=false
 let stopClock=()=>{}
 let players:Person[]=[],courts:Court[]=[]
 let rounds:Court[][]=[],count=1,swapRound=0,prior=''
 let reports=new Map<string,string>()
 let arrivals:ReturnType<typeof arrivalMarks>|undefined,checkedAt=''
 const signature=()=>JSON.stringify([courts,count,Array.from(ratings)])
 const ratings=new Map<string,string>()
 const active=()=>!closed&&current()
 const dispose=()=>{closed=true;stopClock();document.removeEventListener('visibilitychange',resumeLive);dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const back=()=>{if(busy)return;if(!game&&posted&&onPosted){dispose();onPosted(posted);return}if(game){game=null;render();return}if(swapRound){swapRound=0;render();return}if(review){review=false;render()}else dispose()}
 const plan=()=>rounds.flatMap((group,r)=>group.flatMap(c=>c.players.map((player,i)=>({id:player.id,court:c.number,seat:i+1,...(rounds.length>1?{round:r+1}:{})}))))
 async function request(write=false,action='',score?:ScoreEdit){
  if(!active()||busy||write&&!review)return
  const minutes=Number(dialog.querySelector<HTMLSelectElement>('[data-minutes]')?.value||15)
  busy=true;notice='';render()
  try{
   const session=(await client.auth.getSession()).data.session
   if(!active()||session?.user.id!==owner)throw Error()
   const res=await CapacitorHttp.post({url:'https://www.tenaceiq.com/api/mobile/captain/practices/courts',
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000,
    data:{team:scope.teamName,league:scope.leagueName,flight:scope.flight,eventId:p.id,revision:p.updatedAt,...(action==='share'&&source?{messageId,options,preview:recapText(source,options)}:{}),...(action?{action,snapshot,minutes,score}:{}),...(write?{snapshot,plan:plan()}:{})}})
   if(!active()||(await client.auth.getSession()).data.session?.user.id!==owner)throw Error()
   if(res.status===409){notice='Practice details or timer changed. Reopen practice courts to refresh.';snapshot='';review=false;return}
   const body=res.data,r=body?.result
   if(res.status!==200||body?.ok!==true||body.owner!==owner||body.eventId!==p.id||!r)throw Error()
   arrivals=undefined
   if(action==='share'){
    if(!practiceId(r.posted))throw Error()
    posted=r.posted;notice='';return
   }
   if(write){
    if(!Number.isInteger(r.sent)||r.sent<0||r.sent>players.length)throw Error()
    done=true;shared=false;review=false;notice='Courts saved. '+r.sent+' new private '+(r.sent===1?'alert':'alerts')+' in Updates.'
   }else{
    if(!/^[a-f0-9]{32}$/.test(r.snapshot)||!Array.isArray(r.players)||r.players.length>250||
     r.players.some((x:Person)=>!practiceId(x.id)||typeof x.name!=='string')||!Array.isArray(r.plan))throw Error()
    players=r.live&&Array.isArray(r.assigned)?r.assigned:r.players;snapshot=r.snapshot;done=false;ending=false;shared=false
    game=null;archive=r.archive===true
    source=r;options.attendance=false;options.scores=false;messageId=crypto.randomUUID()
    results=r.scores&&r.attendance?r:undefined
    today=r.today===true;live=livePractice(r.live)
    if(archive&&!live){notice='No live rounds were recorded for this practice.';return}
    if(archive&&live)live.finished=true
    const suggestion=weekly
    weekly=undefined
    rounds=[];count=1;prior='';pick=''
    if(live&&players.length<2){courts=[];return}
    const saved:Seat[]=r.plan
    if(players.length<2){notice='You need at least two players marked In. Waitlisted players stay off court.';return}
    courts=arrange(players,false)
    const byRound=Array.from({length:6},(_,i)=>saved.filter(x=>(x.round??1)===i+1)).filter(group=>group.length)
    if(byRound.length&&byRound.every(group=>group.length===players.length&&players.every(x=>group.some(y=>y.id===x.id))&&group.every(x=>Number.isInteger(x.court)))){
     rounds=byRound.map(group=>[...new Set(group.map(x=>x.court))].map(number=>({number,players:group.filter(x=>x.court===number).sort((a,b)=>a.seat-b.seat).map(x=>players.find(y=>y.id===x.id)!)})))
     courts=rounds[0];count=rounds.length;prior=signature()
     singles=courts.every(c=>c.players.length<4)
     shared=true;notice=score?('clear' in score?'Score removed.':'Score saved.'):live?'':'Showing shared courts.'
    }else if(saved.length)notice='Sign-ups changed. Review this new draft before sharing.'
    if(suggestion&&!live&&!archive){
     const opener=snapshot===suggestion.snapshot?pairOpeningRound(courts,suggestion.ids):null
     if(!opener){
      notice=snapshot!==suggestion.snapshot?'Sign-ups or courts changed. Refresh the weekly report to try again.':'This pair needs two signed-up players and a doubles court.'
     }else{
      courts=opener.courts
      const booked=/(?:^| · )court\s*#?([1-9]\d{0,2})$/i.exec(p.facility.trim())
      if(!shared&&courts.length===1&&booked)courts[0].number=Number(booked[1])
      if(shared)rounds[0]=courts
      else{count=3;rounds=rotatePractice(courts,count,ratings)}
      prior=signature()
      shared=false
      review=true
      const names=suggestion.ids.map(id=>players.find(x=>x.id===id)!.name).join(' & ')
      notice=names+' · Round 1 · Court '+(courts.length===1?courts[0].number:opener.number)+' · Team '+opener.side+'. Draft only. Review before sharing.'
     }
    }
   }
  }catch{if(action){snapshot='';notice=action==='share'?'Post not confirmed. Check General before posting again.':score?'Score not confirmed. Reopen courts to check.':'Timer change not confirmed. Reopen practice courts to check.'}else notice=write?'Couldn’t confirm sharing. Reopen to check saved courts.':'Couldn’t load courts. Reopen to try again.'}
  finally{busy=false;if(active())render()}
 }
 function sharePanel(){
  if(!source?.live||!live?.finished||!rounds.length)return ''
  if(posted)return '<p role="status">Posted to General. Changes here won’t update the chat message.</p>'
  const preview=recapText(source,options)
  return `<details class="practice-share"><summary>Share recap in team chat</summary>
   <p>${html(scope.teamName)} · General · All teammates</p>
   <p>Names, notes and standings stay private. The post won’t change if you edit scores later.</p>
   ${source.attendance.present+source.attendance.absent?'<label>Number present<input type="checkbox" data-include="attendance"></label>':''}
   ${Object.keys(source.scores).length?'<label>Court scores<input type="checkbox" data-include="scores"></label><p>Court numbers and results may identify players.</p>':''}
   <div data-preview>${practiceCard(preview)}</div>
   <button data-post-recap>Post to General</button></details>`
 }
 function render(){
  stopClock()
  const editing=!archive&&!live&&!busy&&!review&&!done&&snapshot&&courts.length
  const checkRound=live?.round??1
  const checkCourts=live?rounds[checkRound-1]:courts
  const readyPanel=today&&!busy&&snapshot&&!archive&&!game&&!ending&&!live?.finished&&checkCourts?.length?
   `<section class="court-readiness" aria-label="Court readiness">
    <div class="court-check-title">Round ${checkRound} &middot; Attendance</div>
    <div role="status" data-arrivals></div>
    <div class="practice-cover" data-cover-result role="status" hidden></div>
    <button type="button" data-cover hidden>Find cover</button>
    <button class="secondary" data-arrival-check>${arrivals?'Refresh attendance':'Check attendance'}</button>
   </section>`:''
  const scroll=dialog.scrollTop
  const editor=game&&rounds[game.round-1]?.find(c=>c.number===game?.court)
  const summary=live&&results&&!ending&&rounds.length?recap(rounds.slice(0,live.round),results,live.finished):''
  dialog.innerHTML=`<p class="stat-eyebrow">${html(formatCaptainPracticeDate(p.date))} · ${html(formatCaptainPracticeTime(p.time))}</p>
   <h1 tabindex="-1">${done?'Courts shared':review?'Review courts':'Practice courts'}</h1>
   <p>${html(scope.teamName)} · ${html(p.facility||'Location TBD')}</p>
   <p role="status">${html(busy?(review?'Sharing courts…':'Checking sign-ups…'):notice)}</p>
   ${readyPanel}
   ${!busy&&snapshot&&archive&&!live&&results?recap([],results,true):!busy&&snapshot&&live?editor&&game?gameEditor(editor,game.round,results?.scores[game.round+'-'+game.court]):captainLive(live,rounds,ending)+sharePanel()+summary:!busy&&snapshot&&courts.length?`<p>${players.length} in · ${courts.length} ${courts.length===1?'court':'courts'} · Waitlist excluded</p>
    ${today&&done?'<button data-reopen>Open live practice</button>':today&&shared&&editing&&signature()===prior?`<section class="round-live">
     <label>Minutes per round<select data-minutes>${[5,10,15,20,25,30,45,60].map(m=>'<option '+(m===15?'selected':'')+'>'+m+'</option>').join('')}</select></label>
     <p>Starting locks the shared courts. You control when each round advances.</p>
     <button data-control="start">Start live practice</button></section>`:''}
    ${editing?`<div class="court-modes">${['Doubles','Singles'].map((label,i)=>`<button class="secondary" data-mode="${i}" aria-pressed="${singles===Boolean(i)}">${label}</button>`).join('')}</div>
    ${!singles&&players.length>=4?`<details><summary>Balance with TiQ</summary>
     <p>Enter ratings players shared with you, from 1 to 10. Ratings stay on this device for this draft.</p>
     ${players.map(x=>`<label>${html(x.name)}<input inputmode="decimal" data-score="${x.id}" placeholder="TiQ" value="${html(ratings.get(x.id)||'')}"></label>`).join('')}
     <button class="secondary" data-balance>Balance doubles</button></details>`:''}
    ${players.length>=4?`<label class="rotation-count">Rounds<select data-rounds>${[1,2,3,4,5,6].map(n=>'<option value="'+n+'" '+(count===n?'selected':'')+'>'+n+'</option>').join('')}</select></label>`:''}
    ${players.length>=4&&courts.some(c=>c.players.length===4)?'<button type="button" class="secondary" data-mix-three>Preview 3 rounds · Mix partners</button>':''}
    ${count>1?'<p>Changing round 1 or the round count regenerates later rounds. Review to adjust individual pairings.</p>':''}
    <p>Tap two players to swap. Edit court numbers to match your booking.</p>`:review?'<p>Players see their own court and side. Eligible teammates get a private alert in Updates. RSVPs stay unchanged.</p>':''}
    ${count>1?'<h3>Round 1</h3>':''}
    ${courts.map((c,i)=>`<section class="court-board">
     <header>${editing?`<label>Court <input data-number="${i}" inputmode="numeric" maxlength="3" value="${c.number||''}"></label>`:'Court '+c.number}
      <span>${['','','Singles','Rotation','Doubles'][c.players.length]}</span></header>
     ${c.players.map((x,j)=>`${c.players.length===4&&j%2===0?'<small>Team '+(j?'B':'A')+'</small>':''}
      <button class="secondary" data-swap="${x.id}" aria-pressed="${pick===x.id}" ${editing?'':'disabled'}>${html(x.name)}</button>`).join('')}
    </section>`).join('')}
    ${editing?'':roundPreview(rounds,review,swapRound)}
    ${done||swapRound?'':`<button data-publish>${review?count>1?'Share '+count+' rounds':'Share courts':'Review & share'}</button>`}`:''}
   <button class="secondary" data-back ${busy?'disabled':''}>${!game&&posted&&onPosted?'View in chat':game?'Cancel':swapRound?'Back to review':review?'Edit courts':fromReport?'Back to weekly report':'Back to practice'}</button>`
  const status=dialog.querySelector<HTMLElement>('[data-arrivals]')
  const check=dialog.querySelector<HTMLButtonElement>('[data-arrival-check]')
  const cover=dialog.querySelector<HTMLButtonElement>('[data-cover]')
  const suggestion=dialog.querySelector<HTMLElement>('[data-cover-result]')
  let roster:NativePractice['roster']|undefined
  let offers:CoverOffer[]|undefined
  const savedCourts=()=>shared&&(!!live||signature()===prior)
  const coverIntent={round:checkRound,stamp:p.updatedAt}
  const paintArrivals=()=>{
   if(cover&&suggestion&&arrivals){
    cover.hidden=!checkCourts.some(c=>c.players.some(x=>arrivals?.get(x.id)===false))
    if(check)check.hidden=!!roster&&!cover.hidden
    cover.textContent=roster?'Refresh cover':'Find cover'
    suggestion.hidden=!roster
    if(roster){
     suggestion.innerHTML=practiceCover(checkCourts,arrivals,roster,reports,savedCourts()?offers:undefined)
     const offer=suggestion.querySelector<HTMLButtonElement>('[data-offer-cover]')
     if(offer)offer.onclick=async()=>{
      if(!active()||!savedCourts()||offer.disabled||cover.disabled)return
      const {reserve,absent,court}=offer.dataset
      offer.disabled=cover.disabled=true
      offer.textContent='Sending…'
      offers=undefined
      try{
       const result=await coverRequest(client,owner,()=>active()&&cover.isConnected,p.id,{...coverIntent,action:'offer',reserve,absent,court:Number(court)})
       offers=coverList(result)
       if(active()&&cover.isConnected)paintArrivals()
      }catch{
       if(active()&&cover.isConnected)suggestion.textContent='Offer not confirmed. Refresh cover before trying again.'
      }finally{cover.disabled=false}
     }
    }
   }
   if(status&&arrivals)status.innerHTML='<small>Checked '+html(checkedAt)+'</small>'+courtReadiness(checkCourts,arrivals,reports)
  }
  paintArrivals()
  const readAttendance=async(findCover:boolean)=>{
   if(!check||!status||!cover||!suggestion)return
   if(!active()||check.disabled)return
   check.disabled=true;cover.disabled=true;arrivals=undefined;roster=undefined;suggestion.hidden=true
   status.textContent=findCover?'Checking the waitlist and attendance…':'Checking attendance…'
   try{
    const session=await client.auth.getSession()
    if(!active()||!check.isConnected||session.error||session.data.session?.user.id!==owner)throw Error()
    const response=await CapacitorHttp.request({
     method:'GET',url:'https://www.tenaceiq.com/api/mobile/captain/practices/attendance?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:scope.flight,eventId:p.id,stamp:p.updatedAt,arrivals:'1'}),
     headers:{Authorization:'Bearer '+session.data.session.access_token,'Cache-Control':'no-store'},
     webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000
    })
    const after=await client.auth.getSession()
    if(!active()||!check.isConnected)return
    const data=response.data
    if(after.error||after.data.session?.user.id!==owner||response.status!==200||data?.ok!==true||data.owner!==owner||data.eventId!==p.id)throw Error()
    const fresh=arrivalMarks(data.marks,checkCourts.flatMap(c=>c.players.map(x=>x.id)))
    if(findCover){
     const latest=await loadPractices(client,owner,()=>active()&&check.isConnected,scope,undefined,p.id)
     if(!active()||!check.isConnected)return
     const practice=latest.practices.find(x=>x.id===p.id)
     if(!practice||practice.inviteId!==p.inviteId||practice.updatedAt!==p.updatedAt||
        practice.status==='cancelled'||practice.status==='completed')throw Error()
     offers=savedCourts()?coverList(await coverRequest(client,owner,()=>active()&&check.isConnected,p.id,{...coverIntent,action:'list'})):undefined
     if(!active()||!check.isConnected)return
     roster=practice.roster
    }
    reports=new Map(data.marks.map((m:{id:string;arrival:string})=>[m.id,m.arrival]))
    arrivals=fresh
    checkedAt=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
    paintArrivals();check.textContent='Refresh attendance'
   }catch{
    check.hidden=false;cover.hidden=true
    status.textContent='Attendance unavailable. Reopen practice to refresh the roster.'
   }
   finally{check.disabled=false;cover.disabled=false}
  }
  if(check)check.onclick=()=>void readAttendance(false)
  if(cover)cover.onclick=()=>void readAttendance(true)
  dialog.querySelectorAll<HTMLInputElement>('[data-include]').forEach(box=>box.onchange=()=>{
   if(!source)return
   options[box.dataset.include==='scores'?'scores':'attendance']=box.checked
   const text=recapText(source,options)
   dialog.querySelector<HTMLElement>('[data-preview]')!.innerHTML=text.length>2400?'Too many scores for one message. Turn off court scores.':practiceCard(text)
   dialog.querySelector<HTMLButtonElement>('[data-post-recap]')!.disabled=text.length>2400
  })
  dialog.querySelector('[data-post-recap]')?.addEventListener('click',()=>void request(false,'share'))
  dialog.querySelector('[data-mix-three]')?.addEventListener('click',()=>{
   if(!editing||review||busy)return
   count=3
   preview()
  })
  dialog.querySelector<HTMLSelectElement>('[data-rounds]')?.addEventListener('change',e=>{
   count=Number((e.target as HTMLSelectElement).value);pick='';notice='';render();dialog.scrollTop=scroll
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-game]').forEach(button=>button.onclick=()=>{
   const [round,court]=button.dataset.game!.split('-').map(Number)
   game={round,court};notice='';render();dialog.scrollTop=0
  })
  const form=dialog.querySelector<HTMLFormElement>('[data-game-form]')
  if(form&&game){
   const {round,court}=game
   form.onsubmit=e=>{
    e.preventDefault()
    const fields=new FormData(form),a=Number(fields.get('a')),b=Number(fields.get('b'))
    if(!a&&!b){form.querySelector('output')!.textContent='Enter games won or leave this court unscored.';return}
    void request(false,'score',{round,court,a,b})
   }
   const clear=form.querySelector<HTMLButtonElement>('[data-clear-score]')
   if(clear)clear.onclick=()=>{
    if(clear.dataset.confirm)void request(false,'score',{round,court,clear:true})
    else{clear.dataset.confirm='yes';clear.textContent='Confirm removal'}
   }
  }
  stopClock=bindPracticeClock(dialog)
  dialog.querySelector('[data-reopen]')?.addEventListener('click',()=>void request())
  dialog.querySelectorAll<HTMLButtonElement>('[data-control]').forEach(b=>b.onclick=()=>{
   if(b.dataset.control==='start'&&signature()!==prior){notice='Review and share your changes before starting.';render();return}
   void request(false,b.dataset.control)
  })
  dialog.querySelector('[data-end-live]')?.addEventListener('click',()=>{ending=true;render()})
  dialog.querySelector('[data-end-cancel]')?.addEventListener('click',()=>{ending=false;render()})
  dialog.querySelector('[data-back]')?.addEventListener('click',back)
  dialog.querySelectorAll<HTMLInputElement>('[data-number]').forEach(el=>el.oninput=()=>{courts[Number(el.dataset.number)].number=/^[1-9]\d{0,2}$/.test(el.value)?Number(el.value):0;paintArrivals()})
  dialog.querySelectorAll<HTMLInputElement>('[data-score]').forEach(el=>el.oninput=()=>ratings.set(el.dataset.score!,el.value))
  dialog.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(el=>el.onclick=()=>{
   if(singles===(el.dataset.mode==='1'))return
   singles=!singles;courts=arrange(courts.flatMap(c=>c.players),singles);pick='';notice='Check court numbers for this format.';render()
  })
  dialog.querySelector('[data-balance]')?.addEventListener('click',()=>{
   const score=(x:Person)=>Number(ratings.get(x.id)?.replace(',','.'))
   if(!players.every(x=>score(x)>=1&&score(x)<=10)){notice='Enter a TiQ from 1 to 10 for each player.'}
   else{
    const sorted=[...players].sort((a,b)=>score(b)-score(a))
    for(const c of courts){
     const group=sorted.splice(0,c.players.length)
     c.players=group.length===4?[group[0],group[3],group[1],group[2]]:group
    }
    pick='';notice='Paired the highest and lowest TiQ on each doubles court.'
   }
   render();dialog.scrollTop=0
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-swap]').forEach(el=>el.onclick=()=>{
   const id=el.dataset.swap!
   if(pick){
    const a=players.find(x=>x.id===pick)!,b=players.find(x=>x.id===id)!
    for(const c of courts)c.players=c.players.map(x=>x===a?b:x===b?a:x)
    pick=''
   }else pick=id
   notice='';render();dialog.scrollTop=scroll
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-edit-round]').forEach(button=>button.onclick=()=>{
   swapRound=Number(button.dataset.editRound);render()
   dialog.querySelector<HTMLElement>('[data-round-swap]')?.scrollIntoView({block:'center'})
  })
  const swap=dialog.querySelector<HTMLFormElement>('[data-round-swap]')
  if(swap){
   const closeSwap=()=>{
    const round=swapRound;swapRound=0;render()
    dialog.querySelector<HTMLElement>('[data-edit-round="'+round+'"]')?.scrollIntoView({block:'center'})
   }
   swap.querySelector('[data-cancel-swap]')?.addEventListener('click',closeSwap)
   swap.onsubmit=e=>{
    e.preventDefault()
    const fields=new FormData(swap)
    const a=players.find(x=>x.id===fields.get('first')),b=players.find(x=>x.id===fields.get('second'))
    if(!a||!b||a===b){swap.querySelector('output')!.textContent='Choose two different players.';return}
    for(const c of rounds[swapRound])c.players=c.players.map(x=>x===a?b:x===b?a:x)
    closeSwap()
   }
  }
  const preview=()=>{
   if(courts.some(c=>!c.number)||new Set(courts.map(c=>c.number)).size!==courts.length)notice='Use a different number from 1 to 999 for each court.'
   else{
    if(prior!==signature()){rounds=rotatePractice(courts,count,ratings);prior=signature()}
    review=true;pick='';notice=count>1?count+' rounds · One private alert per player.':''
   }
   render();dialog.scrollTop=0
  }
  dialog.querySelector('[data-publish]')?.addEventListener('click',()=>{
   if(review)void request(true)
   else preview()
  })
  if(!editing||live)dialog.scrollTop=0
 }
 const resumeLive=()=>{if(active()&&!document.hidden&&live&&!live.finished&&!busy&&!ending&&!game)void request()}
 document.addEventListener('visibilitychange',resumeLive)
 dialog.oncancel=e=>{e.preventDefault();back()}
 document.body.append(dialog);dialog.showModal();void request()
 return {dispose,back,isOpen:()=>!closed}
}
