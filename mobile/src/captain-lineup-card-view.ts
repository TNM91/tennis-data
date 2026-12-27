import {exportCoachFile} from './native-coach-files'
import type {LineupCard} from './captain-lineup-card'
import type {CaptainRecap} from '../../lib/captain-score-check'
import type {TeamRecord} from '../../lib/team-results-contract'
import {recapHighlights} from './recap-highlights'

export function drawResultCard(recap:CaptainRecap,record:TeamRecord|undefined,full:boolean,corrected:boolean){
 const moments=full?recapHighlights(recap.courts):[]
 const season=record?'Team record · '+record.wins+'W   '+record.losses+'L'+(record.ties?'   '+record.ties+'T':''):''
 return drawCard({team:recap.title,opponent:'',day:recap.date,place:season,
  courts:full?recap.courts.map((c,i)=>({
   label:c.label+'   /   '+(moments.find(m=>m.index===i)?.title??(c.won?'Won':'Lost')),names:c.score
  })):[]},{outcome:recap.outcome,tally:recap.tally,corrected})
}

async function drawCard(card:LineupCard,result?:{outcome:string;tally:string;corrected:boolean}){
 const art=new Image()
 art.src=result?'./brand/tennis/pennants-v2.webp':'./brand/tennis/captain-v4.webp'
 await art.decode()
 await document.fonts.ready
 const canvas=document.createElement('canvas')
 const ctx=canvas.getContext('2d')!
 const width=1080,pad=60
 const ice='#a2d9ff',white='#f6fbff',lime='#c2f755'
 const ink:{text:string;x:number;y:number;font:string;color:string}[]=[]
 const rules:number[]=[]
 let y=86
 function line(text:string,size:number,weight:number,color:string,space=width-pad*2,x=pad){
  const font=weight+' '+size+'px system-ui, sans-serif'
  ctx.font=font
  const write=(value:string)=>{
   ink.push({text:value,x,y,font,color})
   y+=Math.ceil(size*1.34)
  }
  let row=''
  for(const word of text.trim().split(/\s+/)){
   const candidate=row?row+' '+word:word
   if(ctx.measureText(candidate).width<=space){row=candidate;continue}
   if(row)write(row)
   row=''
   for(const letter of word){
    if(row&&ctx.measureText(row+letter).width>space){write(row);row=''}
    row+=letter
   }
  }
  if(row)write(row)
 }
 line(result?(result.corrected?'UPDATED':'FINAL')+'  /  '+result.outcome.toUpperCase():'MATCH DAY',36,760,lime,480)
 line(result?.tally??'Lineup',104,800,white,490)
 y=407
 line(card.team,68,770,white)
 if(!result)line('vs '+card.opponent,49,650,ice)
 y+=14
 line(card.day,46,630,white)
 line(card.place,46,550,ice)
 y+=18
 for(const court of card.courts){
  rules.push(y)
  y+=34
  line(court.label.toUpperCase(),35,730,lime)
  line(court.names,55,730,white)
  y+=28
 }
 rules.push(y)
 y+=40
 line(result?'TenAceIQ  /  Team results':'Check Next match in TenAceIQ for updates.',40,600,ice)
 const height=y+45,scale=Math.min(1,8192/height)
 canvas.width=Math.ceil(width*scale)
 canvas.height=Math.ceil(height*scale)
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',ink.map(i=>i.text).join(' · '))
 ctx.scale(scale,scale)
 const bg=ctx.createLinearGradient(0,360,width,height)
 bg.addColorStop(0,'#0f2d55');bg.addColorStop(.65,'#081c37');bg.addColorStop(1,'#061327')
 ctx.fillStyle=bg
 ctx.fillRect(0,0,width,height)
 ctx.drawImage(art,0,0,width,width*art.height/art.width)
 ctx.fillStyle='#44698f'
 for(const top of rules)ctx.fillRect(pad,top,width-pad*2,2)
 ctx.textBaseline='top'
 for(const item of ink){
  ctx.font=item.font
  ctx.fillStyle=item.color
  ctx.fillText(item.text,item.x,item.y)
 }
 return canvas
}

export function openLineupCard(owner:string,current:()=>boolean,read:()=>Promise<LineupCard|undefined>,done:()=>void){
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog captain-courtside prep-share'
 dialog.setAttribute('aria-label','Team lineup card')
 dialog.innerHTML=`<div class="prep-share-head"><h2 tabindex="-1">Team lineup card</h2>
  <button type="button" class="secondary" data-prep-close>Close</button></div>
  <div data-prep-image></div>
  <p data-prep-privacy hidden>Shares match details and published player names. Only send this copy to your team.</p>
  <p role="status" tabindex="-1">Checking published courts…</p>
  <button type="button" data-prep-export disabled>Share image</button>`
 const closeButton=dialog.querySelector<HTMLButtonElement>('[data-prep-close]')!
 const share=dialog.querySelector<HTMLButtonElement>('[data-prep-export]')!
 const status=dialog.querySelector<HTMLElement>('[role=status]')!
 const preview=dialog.querySelector<HTMLElement>('[data-prep-image]')!
 const privacy=dialog.querySelector<HTMLElement>('[data-prep-privacy]')!
 const active=()=>current()&&dialog.isConnected&&dialog.open
 const dispose=()=>{dialog.remove()}
 const close=()=>{dispose();done()}
 const unavailable=(text:string)=>{
  preview.replaceChildren();privacy.hidden=true;share.hidden=true
  status.textContent=text
  status.focus()
 }
 closeButton.onclick=close
 dialog.oncancel=e=>{e.preventDefault();close()}
 document.body.append(dialog)
 dialog.showModal()
 dialog.querySelector('h2')?.focus()
 async function prepare(){
  const card=await read()
  if(!active())return
  if(!card){unavailable('Review the latest match, player availability and change requests before sharing.');return}
  const canvas=await drawCard(card)
  const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!active())return
  if(!png){unavailable('Couldn’t prepare the lineup image. Try again.');return}
  preview.append(canvas)
  privacy.hidden=false
  share.disabled=false
  status.textContent=''
  share.onclick=async()=>{
   if(!active()||share.disabled)return
   share.disabled=true
   status.textContent='Rechecking published courts…'
   try{
    const latest=await read()
    if(!active())return
    if(!latest||JSON.stringify(card)!==JSON.stringify(latest)){
     unavailable('The match or lineup changed. Reload Next match before sharing.')
     return
    }
    status.textContent=''
    await exportCoachFile(owner,active,png,'TenAceIQ-lineup.png')
   }catch(error){
    if(active()&&!/cancel|abort/i.test(String(error)))status.textContent='Couldn’t verify or share this lineup. Try again.'
   }finally{if(active()&&!share.hidden)share.disabled=false}
  }
 }
 void prepare().catch(()=>{if(active())unavailable('Couldn’t prepare the published lineup. Reload Next match and try again.')})
 return {close,dispose}
}
