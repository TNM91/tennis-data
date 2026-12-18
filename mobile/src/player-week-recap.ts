import {Share} from '@capacitor/share'
import type {SupabaseClient} from '@supabase/supabase-js'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {localCalendarDate} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {html} from './match-details'
import {loadPersonalMatches} from './personal-match-data'
import {starterResult} from './starter-tiq'
import {loadTiqAccount} from './tiq-account-data'
import {loadTrainingCoachWork,trainingCoachFeedback} from './training-inbox-data'
import {challengeStore} from './weekly-challenge'
import {weekArtwork,weekCard,type WeekStat} from './player-week-card'
import {exportCoachFile} from './native-coach-files'

const label=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

export function bindPlayerWeekRecap(dialog:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,history:TrainingSession[]){
 const fold=dialog.querySelector<HTMLDetailsElement>('[data-player-week]')
 const body=fold?.querySelector<HTMLElement>('[data-week-content]')
 if(!fold||!body)return
 const current=()=>active()&&fold.isConnected
 let loading=false,loaded=false
 fold.ontoggle=async()=>{
  if(!fold.open||loading||loaded||!current())return
  loading=true
  body.textContent='Checking your week…'
  const now=new Date(),start=getWeeklyLevelUpPlanWeekStart(now),today=localCalendarDate(now)
  const within=(date:string)=>date>=start&&date<=today
  const sessions=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime()&&within(localCalendarDate(new Date(row.completedAt))))
  const minutes=Math.round(sessions.reduce((sum,row)=>sum+row.elapsedSeconds,0)/60)
  const [log,tiq,work]=await Promise.all([
   loadPersonalMatches(client,owner,current).catch(()=>null),
   loadTiqAccount(client,owner,current).catch(()=>null),
   loadTrainingCoachWork(client,owner,current).catch(()=>null)
  ])
  if(!current())return
  loading=false
  loaded=Boolean(log&&tiq&&work)
  const matches=log?.matches.filter(row=>within(row.match_date))??[]
  const wins=matches.filter(row=>row.outcome==='Won').length
  const partial=log?.more&&within(log.matches.at(-1)!.match_date)
  const record=log?(partial?'Latest ':'')+wins+'W · '+(matches.length-wins)+'L':'Unavailable'
  const assessments=tiq?.items.filter(item=>item.date<=today)??[]
  const latest=assessments[0],prior=assessments.find(item=>item.date<start)
  const rating=latest&&within(latest.date)?'Self-rated TiQ · '+(prior?starterResult(prior.answers).score+' → ':'')+starterResult(latest.answers).score+'/10':''
  const feedback=work&&trainingCoachFeedback({...work,assignments:work.assignments.filter(a=>
   work.links.some(link=>link.id===a.studentLinkId&&link.status==='active'))})
  const cue=feedback&&feedback.sortTime<=now.getTime()&&within(localCalendarDate(new Date(feedback.sortTime)))?
   feedback.review.nextFocus||feedback.review.note:''
  const earned=challengeStore(owner).read().wins.has(start)
  const range=start===today?label(today):label(start)+' – '+label(today)
  const count=sessions.length+(sessions.length===1?' session':' sessions')
  const training=count+' · '+minutes+' min'
  const limited=history.length>=80&&sessions.length===history.length
  const shareable=matches.length||sessions.length||earned||rating
  const unavailable=[!log&&'Match log',!tiq&&'TiQ',!work&&'Coach feedback'].filter(Boolean)
  body.innerHTML=`<small class="stat-eyebrow">${range}</small>
   <div class="player-week-stats"><span>Match log<b>${record}</b></span><span>${count}<b>${minutes}&nbsp;min</b></span></div>
   ${limited||partial?'<p>Only the latest loaded records are counted.</p>':''}
   ${earned?'<strong>Court Star earned</strong>':''}
   ${rating?`<p>${rating}</p>`:''}
   ${cue?`<p class="player-week-cue"><b>Private coach cue</b>${html(cue)}</p>`:''}
   ${unavailable.length?`<p>Unavailable · ${unavailable.join(', ')}. Reopen to retry.</p>`:''}
   ${shareable?`<details class="player-week-preview"><summary>Preview &amp; share</summary>
    ${rating?'<label><input type="checkbox"> Include my TiQ</label>':''}
    <div data-week-card></div>
    <button type="button" data-share-card hidden>Share weekly graphic</button>
    <details class="player-week-text"><summary>Share as text</summary><p data-preview></p>
    <button type="button" class="secondary" data-share-text>Share my week</button></details><small role="status"></small>
   </details>`:!cue&&loaded?'<p>Log a match or save a drill to start your recap.</p>':''}`
  const preview=body.querySelector<HTMLElement>('[data-preview]')
  if(!preview)return
  const include=body.querySelector<HTMLInputElement>('input')
  const button=body.querySelector<HTMLButtonElement>('[data-share-text]')!
  const graphic=body.querySelector<HTMLButtonElement>('[data-share-card]')!
  const slot=body.querySelector<HTMLElement>('[data-week-card]')!
  const panel=body.querySelector<HTMLDetailsElement>('.player-week-preview')!
  const status=panel.querySelector<HTMLElement>('[role=status]')!
  let art:Awaited<ReturnType<typeof weekArtwork>>|undefined
  let pending=false
  const update=()=>{
   const lines=[matches.length?'Match log · '+record:'',sessions.length?(limited?'Latest ':'')+training:'',
    earned?'Court Star earned':'',include?.checked?rating:''].filter(Boolean)
   preview.textContent=lines.length?['My tennis week · '+range,...lines,'TenAceIQ'].join('\n'):'Select TiQ to include your assessment.'
   button.disabled=!lines.length
   graphic.hidden=true
   slot.replaceChildren()
   if(!lines.length){slot.textContent=preview.textContent;return}
   if(!art)return
   const stats:WeekStat[]=[]
   if(matches.length)stats.push({label:partial?'Latest matches':'Match record',value:wins+'W · '+(matches.length-wins)+'L'})
   if(sessions.length)stats.push({label:limited?'Latest sessions':'Sessions',value:String(sessions.length)},{label:'Practice',value:minutes+' min'})
   if(include?.checked&&rating)stats.push({label:'Self-rated TiQ',value:rating.split(' · ')[1]})
   if(earned)stats.push({label:'Court Star',value:'Earned'})
   slot.append(weekCard(art,range,stats))
   graphic.hidden=false
  }
  panel.ontoggle=async()=>{
   if(!panel.open||art||pending)return
   pending=true
   try{
    art=await weekArtwork()
    if(current()&&panel.isConnected)update()
   }catch{
    if(current())status.textContent='Graphic unavailable. You can still share as text.'
   }finally{pending=false}
  }
  if(include)include.onchange=update
  update()
  const share=async(image:boolean)=>{
   if(!current()||button.disabled)return
   status.textContent=''
   button.disabled=graphic.disabled=true
   if(include)include.disabled=true
   try{
    if(image){
     const card=slot.querySelector('canvas')
     if(!card)return
     const blob=await new Promise<Blob|null>(resolve=>card.toBlob(resolve,'image/png'))
     if(!blob)throw Error('Image unavailable')
     await exportCoachFile(owner,()=>current()&&card.isConnected,blob,'TenAceIQ-week-'+start+'.png')
    }else await Share.share({text:preview.textContent!})
   }
   catch(error){
    if(current()&&!(error instanceof Error&&/cancel|abort/i.test(error.name+' '+error.message)))
     status.textContent=image?'Couldn’t share the graphic. Try sharing as text.':'Sharing unavailable. Select and copy the preview above.'
   }finally{
    if(include)include.disabled=false
    button.disabled=graphic.disabled=false
   }
  }
  button.onclick=()=>share(false)
  graphic.onclick=()=>share(true)
 }
}
