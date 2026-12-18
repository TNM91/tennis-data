import type {SupabaseClient} from '@supabase/supabase-js'
import {estimateTiqScore,type TiqHistory} from '../../lib/tiq-self-assessment'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {isCoachMedal} from '../../lib/coach-medals'
import type {CompetitionTrophy} from '../../lib/competition-trophies'
import {localCalendarDate} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {loadPersonalMatches} from './personal-match-data'
import {loadTiqAccount} from './tiq-account-data'
import {exportCoachFile} from './native-coach-files'

type Results=Awaited<ReturnType<typeof loadPersonalMatches>>
type TrophyData={trophies:CompetitionTrophy[]|null;medals:unknown}
type Stat={label:string;value:string;detail:string}

export function seasonStats(owner:string,now:Date,sessions:TrainingSession[]|undefined,results:Results|null,history:TiqHistory|null,data:TrophyData){
 const today=localCalendarDate(now),start=today.slice(0,4)+'-01-01'
 const inSeason=(date:string)=>date>=start&&date<=today
 const stats:Stat[]=[]
 const days=new Set<number>()
 for(const session of sessions??[]){
  const when=new Date(session.completedAt)
  if(session.playerUserId===owner&&when<=now&&when.getFullYear()===now.getFullYear())
   days.add(Date.UTC(when.getFullYear(),when.getMonth(),when.getDate())/86400000)
 }
 if(days.size){
  const dates=[...days]
  const best=Math.max(...dates.map(day=>dates.filter(d=>d>=day&&d<day+7).length))
  stats.push({label:'Practice days',value:String(days.size),detail:'Best stretch · '+best+' of 7 days'+(sessions?.length===80?' · Last 80 sessions':'')})
 }
 const matches=results?.matches.filter(row=>inSeason(row.match_date))??[]
 if(matches.length){
  const wins=matches.filter(m=>m.outcome==='Won').length
  stats.push({label:'Match record',value:wins+'W · '+(matches.length-wins)+'L',detail:results?.more?'From last 20 scorecards':'From my saved scorecards'})
 }
 const honors=data.trophies?.filter(t=>inSeason(t.awardedOn))??[]
 const medals=Array.isArray(data.medals)?data.medals.slice(0,50).filter(row=>{
  if(!isCoachMedal(row?.medal)||typeof row.awardedAt!=='string')return false
  const date=new Date(row.awardedAt)
  return date<=now&&date.getFullYear()===now.getFullYear()
 }).length:0
 if(honors.length||medals){
  const parts=[honors.length?honors.length+' competition '+(honors.length===1?'honor':'honors'):'',medals?medals+' coach '+(medals===1?'medal':'medals'):''].filter(Boolean)
  stats.push({label:'Awards earned',value:String(honors.length+medals),detail:parts.join(' · ')})
 }
 const entries=history?.owner===owner&&history.student===null?history.items.filter(entry=>inSeason(entry.date)):[]
 const scores=entries.map(entry=>estimateTiqScore(tiqSkills.map(skill=>entry.answers[skill.id])))
 const rating=scores.length?{label:'Self-rated TiQ',value:scores.length===1?scores[0]+'/10':scores.at(-1)+' → '+scores[0],
  detail:scores.length===1?'Latest account assessment':history?.next?'Recent assessments · First to latest':'First to latest assessment'}:null
 return {stats,rating}
}

async function artwork(src:string){
 const image=new Image()
 image.src=src
 await image.decode()
 return image
}

function drawCard(year:number,rows:Stat[],bench:HTMLImageElement,logo:HTMLImageElement){
 const canvas=document.createElement('canvas')
 canvas.width=1080
 canvas.height=620+rows.length*184
 const ctx=canvas.getContext('2d')!
 const background=ctx.createLinearGradient(0,360,1080,canvas.height)
 background.addColorStop(0,'#133a74')
 background.addColorStop(1,'#041122')
 ctx.fillStyle=background
 ctx.fillRect(0,0,1080,canvas.height)
 ctx.drawImage(bench,0,0,1080,1080*bench.height/bench.width)
 ctx.drawImage(logo,54,66,316,316*logo.height/logo.width)
 const ink=(text:string,x:number,y:number,size:number,weight:number,color:string,width:number,right=false)=>{
  ctx.fillStyle=color
  ctx.font=weight+' '+size+'px system-ui, sans-serif'
  ctx.textAlign=right?'right':'left'
  ctx.fillText(text,x,y,width)
 }
 ink('MY SEASON',60,496,72,850,'#fff',680)
 ink(String(year),1020,496,72,800,'#b5f342',280,true)
 rows.forEach(({label,value,detail},i)=>{
  const top=564+i*184
  ctx.fillStyle='#426292'
  ctx.fillRect(60,top,960,2)
  ink(label,60,top+84,49,700,'#fff',550)
  ink(value,1020,top+84,62,800,'#b5f342',394,true)
  ink(detail,60,top+143,34,500,'#c2d9fb',960)
 })
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',year+' season. '+rows.map(row=>[row.label,row.value,row.detail].join(', ')).join('. '))
 return canvas
}

export function bindSeasonRecap(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,practice:Promise<TrainingSession[]|undefined>,data:TrophyData){
 host.innerHTML='<button class="secondary" type="button" data-recap-toggle aria-expanded="false" aria-controls="season-preview">Preview season recap</button><div id="season-preview" hidden></div>'
 const toggle=host.querySelector('button')!,panel=host.querySelector<HTMLElement>('#season-preview')!
 let revision=0
 toggle.onclick=async()=>{
  if(!active())return
  const request=++revision
  const current=()=>active()&&toggle.isConnected&&revision===request&&!panel.hidden
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
  toggle.textContent=panel.hidden?'Preview season recap':'Close season recap'
  panel.replaceChildren()
  if(panel.hidden)return
  panel.innerHTML='<p role="status">Preparing your season…</p>'
  try{
   const [sessions,results,history,bench,logo]=await Promise.all([practice,
    loadPersonalMatches(client,owner,current).catch(()=>null),loadTiqAccount(client,owner,current).catch(()=>null),
    artwork('brand/tennis/bench-v1.webp'),artwork('brand/web/header-logo-transparent.png')])
   if(!current())return
   const now=new Date(),{stats,rating}=seasonStats(owner,now,sessions,results,history,data)
   const missing=[!sessions?'practice':'',!results?'matches':'',!history?'TiQ':'',!data.trophies||!Array.isArray(data.medals)?'awards':''].filter(Boolean)
   const warning=missing.length?'Unavailable · '+missing.join(', ')+'. Refresh Trophy Case to retry.':''
   if(!stats.length&&!rating){
    panel.textContent=warning||'Save a match, practice or TiQ assessment this year to start your recap.'
    return
   }
   panel.innerHTML='<div data-card></div><p role="status"></p><label><input type="checkbox"> Include my self-rated TiQ</label><button type="button">Share season card</button><p>Only the image above is shared. Awards count up to 30 competition honors and 50 coach medals with confirmed award dates.</p>'
   const card=panel.querySelector<HTMLElement>('[data-card]')!,message=panel.querySelector('p')!,check=panel.querySelector('input')!,share=panel.querySelector('button')!
   if(!rating)panel.querySelector('label')!.remove()
   const paint=()=>{
    const rows=rating&&check.checked?[...stats,rating]:stats
    message.textContent=warning
    card.replaceChildren()
    share.disabled=!rows.length
    if(!rows.length){card.textContent='Include your TiQ to preview your first season card.';return}
    const canvas=drawCard(now.getFullYear(),rows,bench,logo)
    card.append(canvas)
    share.onclick=async()=>{
     if(!current()||!canvas.isConnected||share.disabled)return
     toggle.disabled=share.disabled=check.disabled=true
     try{
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!blob)throw Error('Image unavailable')
      await exportCoachFile(owner,current,blob,'TenAceIQ-season-'+now.getFullYear()+'.png')
     }catch(error){
      if(current()&&!(error instanceof Error&&error.name==='AbortError'))message.textContent='Couldn’t share your card. Try again.'
     }finally{if(current())toggle.disabled=share.disabled=check.disabled=false}
    }
   }
   check.onchange=paint
   paint()
  }catch{if(current())panel.textContent='Couldn’t prepare your card. Close the recap and try again.'}
 }
}
