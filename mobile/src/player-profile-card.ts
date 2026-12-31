import websiteUi from '../generated/website-ui.json'
import type {SupabaseClient} from '@supabase/supabase-js'
import {competitionPlacements,type CompetitionTrophy} from '../../lib/competition-trophies'
import {PLAYER_DEVELOPMENT_PLAYING_STYLES as styles} from '../../lib/player-development'
import {html} from './match-details'
import {shareArtwork} from './player-week-card'
import {exportCoachFile} from './native-coach-files'
import {loadTrainingChoices} from './training-identity'
import {loadTiqAccount} from './tiq-account-data'
import {starterResult} from './starter-tiq'
import type {TiqHistory} from '../../lib/tiq-self-assessment'

const honorLabel=(t:CompetitionTrophy)=>[competitionPlacements[t.placement],t.name,t.division].filter(Boolean).join(' · ')
const title=(value:string)=>value.replace(/^The /,'')
function ratingProgress(history:TiqHistory|null){
 const head=history?.head,prior=history?.items[1]
 if(!head||!prior||history?.items[0]?.id!==head.id||head.version!==prior.version)return null
 const delta=Number((starterResult(head.answers).score-starterResult(prior.answers).score).toFixed(1))
 return {from:prior.id,to:head.id,label:delta===0?'Steady':(delta>0?'+':'')+delta}
}

export function bindPlayerCard(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,
 trophies:CompetitionTrophy[],readAwards:()=>Promise<CompetitionTrophy[]>){
 host.innerHTML=`<button type="button" class="secondary trophy-action" aria-expanded="false"><span aria-hidden="true">${websiteUi.icons.inbox}</span><span data-action-label>My player card</span></button><div hidden></div>`
 const toggle=host.querySelector('button')!,panel=host.querySelector('div')!
 let revision=0
 toggle.onclick=async()=>{
  const version=++revision
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
  toggle.querySelector('[data-action-label]')!.textContent=panel.hidden?'My player card':'Close player card'
  panel.replaceChildren()
  const current=()=>active()&&toggle.isConnected&&!panel.hidden&&version===revision
  if(!current())return
  panel.innerHTML='<p role="status">Preparing your card…</p>'
  try{
   const [art,account]=await Promise.all([shareArtwork('playerkit-v1'),loadTiqAccount(client,owner,current).catch(()=>null)])
   if(!current())return
   const rating=account?.head?starterResult(account.head.answers).score:null
   const change=ratingProgress(account)
   let [scene]=art
   const logo=art[1]
   const designs=['playerkit-v1','bench-v2','honors-v2']
   let designIndex=0
   panel.innerHTML=`<canvas width="1080" height="1350" role="img"></canvas>
    <fieldset><legend>Personalize your card</legend>
     <div class="player-designs" role="group" aria-label="Card artwork">
      ${['Gear','Courtside','Medals'].map((label,i)=>`<button type="button" class="secondary" aria-pressed="${i===0}" data-design="${i}">${label}</button>`).join('')}
     </div>
     <label>Display name<input type="text" maxlength="24" autocomplete="off" placeholder="First name or nickname" data-name></label>
     <label>Playing style<select data-style><option value="">No style shown</option>${styles.map(s=>`<option value="${html(s.slug)}">${html(title(s.title))}</option>`).join('')}</select></label>
     <label>Preferred format<select data-format><option>Singles &amp; doubles</option><option>Singles</option><option>Doubles</option></select></label>
     ${trophies.length?`<label>Featured honor<select data-honor><option value="">No honor shown</option>${trophies.map((t,i)=>`<option value="${i}">${html(honorLabel(t))}</option>`).join('')}</select></label>`:''}
     ${rating?`<label class="player-card-choice"><input type="checkbox" data-rating> Show self-rated TiQ · ${rating}/10</label>`:
       `<p>${account?'Save a TiQ assessment to include your rating.':'TiQ unavailable. Reopen to retry.'}</p>`}
     ${change?`<label class="player-card-choice" hidden><input type="checkbox" data-change> Show change since last assessment · ${change.label}</label>`:''}
     <label class="player-card-choice"><input type="checkbox" data-invite> Add “Let’s hit”</label>
    </fieldset>
    <p>Only the image is shared. These choices won’t change your profile.</p>
    <button type="button" data-export-player>Share player card</button><p role="status"></p>`
   const canvas=panel.querySelector('canvas')!,ctx=canvas.getContext('2d')!
   const style=panel.querySelector<HTMLSelectElement>('[data-style]')!
   try{style.value=loadTrainingChoices(owner,localStorage).style}catch{/* Optional device preference. */}
   const name=panel.querySelector<HTMLInputElement>('[data-name]')!
   const format=panel.querySelector<HTMLSelectElement>('[data-format]')!
   const honor=panel.querySelector<HTMLSelectElement>('[data-honor]')
   const show=panel.querySelector<HTMLInputElement>('[data-rating]')
   const progress=panel.querySelector<HTMLInputElement>('[data-change]')
   const invite=panel.querySelector<HTMLInputElement>('[data-invite]')!
   const fieldset=panel.querySelector('fieldset')!,share=panel.querySelector<HTMLButtonElement>('[data-export-player]')!,status=panel.querySelector('p[role=status]')!
   const selected=()=>honor?.value?trophies[Number(honor.value)]:undefined
   const draw=()=>{
    const trophy=selected()
    const display=name.value.trim()||'My game'
    const identity=style.value?style.selectedOptions[0].text:''
    const score=show?.checked&&rating?rating+'/10':''
    if(progress){
     progress.closest('label')!.hidden=!show?.checked
     if(!show?.checked)progress.checked=false
    }
    const trend=progress?.checked&&score?change?.label:null
    const compact=!trophy&&!trend
    const height=compact?1080:1350
    if(canvas.height!==height)canvas.height=height
    const bg=ctx.createLinearGradient(0,340,920,1320)
    bg.addColorStop(0,'#173f80')
    bg.addColorStop(1,'#041329')
    ctx.fillStyle=bg
    ctx.fillRect(0,0,1080,canvas.height)
    const artHeight=1080*scene.height/scene.width
    ctx.drawImage(scene,0,0,1080,artHeight)
    const fade=ctx.createLinearGradient(0,artHeight*.64,0,artHeight)
    fade.addColorStop(0,'rgba(10,32,65,0)')
    fade.addColorStop(1,'#0a2041')
    ctx.fillStyle=fade
    ctx.fillRect(0,artHeight*.64,1080,canvas.height-artHeight*.64)
    ctx.drawImage(logo,60,60,345,345*logo.height/logo.width)
    const lines:string[]=[]
    const ink=(text:string,y:number,size:number,color:string,weight=750)=>{
     ctx.font=weight+' '+size+'px system-ui, sans-serif'
     while(size>44&&ctx.measureText(text).width>950)ctx.font=weight+' '+(--size)+'px system-ui, sans-serif'
     if(ctx.measureText(text).width>950){
      const letters=Array.from(text)
      while(letters.length&&ctx.measureText(letters.join('')+'…').width>950)letters.pop()
      text=letters.join('')+'…'
     }
     ctx.fillStyle=color
     ctx.fillText(text,64,y)
     lines.push(text)
    }
    ink('PLAYER CARD',462,42,'#b8f344')
    ctx.fillStyle='#b8f344'
    ctx.fillRect(64,779,116,6)
    ink(display,606,128,'white',900)
    ink(identity||format.value,703,62,'#c9e3ff')
    ctx.fillStyle='#5072a5'
    ctx.fillRect(180,780,836,3)
    let y=880
    if(identity||score){
     ink([identity?format.value:'',score?'Self-rated TiQ · '+score:''].filter(Boolean).join('   /   '),y,50,'white')
     y+=trend?79:132
    }
    if(trend){
     ink(trend+' since last assessment',y,46,'#99caff')
     y+=93
    }
    if(trophy){
     ink(competitionPlacements[trophy.placement].toUpperCase()+'   /   '+trophy.kind.toUpperCase(),y,40,'#b8f344')
     ink([trophy.name,trophy.division].filter(Boolean).join(' · '),y+77,56,'white')
    }
    ink(invite.checked?'LET’S HIT':'PLAY · CONNECT · IMPROVE',canvas.height-80,invite.checked?80:38,invite.checked?'#b8f344':'#99caff')
    canvas.setAttribute('aria-label',lines.join('. '))
   }
   const picks=fieldset.querySelectorAll<HTMLButtonElement>('[data-design]')
   picks.forEach((pick,i)=>pick.onclick=async()=>{
    if(!current()||i===designIndex||share.disabled)return
    share.disabled=true
    status.textContent='Loading artwork…'
    try{
     const [background]=await shareArtwork(designs[i])
     if(!current())return
     scene=background
     designIndex=i
     picks.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
     draw()
     status.textContent=''
    }catch{if(current())status.textContent='Couldn’t load that design. Your previous artwork is still selected.'}
    finally{if(current())share.disabled=false}
   })
   fieldset.oninput=draw
   draw()
   share.onclick=async()=>{
    if(!current()||share.disabled)return
    share.disabled=fieldset.disabled=toggle.disabled=true
    status.textContent=''
    try{
     const trophy=selected()
     if(trophy){
      const fresh=(await readAwards()).find(t=>t.id===trophy.id)
      if(!current())return
      if(!fresh||fresh.kind!==trophy.kind||honorLabel(fresh)!==honorLabel(trophy)){
       honor!.selectedOptions[0].disabled=true
       honor!.value=''
       draw()
       status.textContent='Your honor changed. Refresh Trophy Case or review the card without it.'
       return
      }
     }
     if(show?.checked){
      const fresh=await loadTiqAccount(client,owner,current)
      if(!current())return
      const latest=ratingProgress(fresh)
      if(!fresh.head||starterResult(fresh.head.answers).score!==rating||
       (progress?.checked&&(!latest||latest.from!==change?.from||latest.to!==change.to||latest.label!==change.label))){
       show.checked=false
       show.disabled=true
       draw()
       status.textContent='Your TiQ changed. Reopen the card to include your latest rating.'
       return
      }
     }
     const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
     if(!blob)throw Error('Graphic unavailable')
     await exportCoachFile(owner,current,blob,'TenAceIQ-player.png')
    }catch(error){
     if(current()&&!(error instanceof Error&&error.name==='AbortError'))status.textContent='Couldn’t confirm or share your card. Try again.'
    }finally{share.disabled=fieldset.disabled=toggle.disabled=false}
   }
  }catch{if(current())panel.textContent='Couldn’t open your card. Close and reopen to retry.'}
 }
}
