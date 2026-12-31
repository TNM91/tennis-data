import websiteUi from '../generated/website-ui.json'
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
import type {ReviewCard} from './tiq-match-review'
import {seasonLog,seasonWrapped,type SeasonStat} from './tiq-season-wrapped'
import {renderSeason,wrappedCard,type SeasonPractice,type SeasonPlan} from './tiq-season-view'

type Results=Awaited<ReturnType<typeof loadPersonalMatches>>
type TrophyData={trophies:CompetitionTrophy[]|null;medals:unknown}
type Stat=SeasonStat
type Period={key:string;label:string;month?:string}
type Comparison={label:string;before:string;after:string;change:string;up:boolean}

export function comparisonWindow(key:string,now:Date){
 const [year,month]=key.split('-').map(Number)
 const previous=new Date(year,month-2,1)
 const before=localCalendarDate(previous).slice(0,7)
 const partial=localCalendarDate(now).slice(0,7)===key&&now.getDate()<new Date(year,month,0).getDate()
 const through=partial?Math.min(now.getDate(),new Date(year,month-1,0).getDate()):31
 const short=(date:Date)=>date.toLocaleDateString('en-US',{month:'short'})
 const range=partial?(through===1?'Day 1':'Days 1–'+through):'Full months'
 return {before,through,caption:short(previous)+' → '+short(new Date(year,month-1,1))+' · '+range}
}

export function recapPeriods(now:Date):Period[]{
 const periods:Period[]=[0,1].map(offset=>({key:String(now.getFullYear()-offset),label:'Season · '+(now.getFullYear()-offset)}))
 for(let offset=0;offset<12;offset++){
  const date=new Date(now.getFullYear(),now.getMonth()-offset,1)
  const month=date.toLocaleDateString('en-US',{month:'long'})
  periods.push({key:localCalendarDate(date).slice(0,7),label:month+' '+date.getFullYear(),month})
 }
 return periods
}

export function seasonStats(owner:string,now:Date,sessions:TrainingSession[]|undefined,results:{matches:ReviewCard[];more:boolean}|null,history:TiqHistory|null,data:TrophyData,period=String(now.getFullYear()),through=31){
 const today=localCalendarDate(now)
 const inSeason=(date:string)=>date.startsWith(period+'-')&&date<=today&&Number(date.slice(-2))<=through
 const stats:Stat[]=[]
 const days=new Set<number>()
 for(const session of sessions??[]){
  const when=new Date(session.completedAt)
  if(session.playerUserId===owner&&when<=now&&inSeason(localCalendarDate(when)))
   days.add(Date.UTC(when.getFullYear(),when.getMonth(),when.getDate())/86400000)
 }
 if(days.size){
  const dates=[...days]
  const best=Math.max(...dates.map(day=>dates.filter(d=>d>=day&&d<day+7).length))
  stats.push({label:'Practice days',value:String(days.size),detail:'Best stretch · '+best+' of 7 days'+(sessions?.length===80?' · Last 80 sessions':'')})
 }
 const matches=results?.matches.filter(row=>inSeason(row.match_date))??[]
 const wins=matches.filter(m=>m.outcome==='Won').length
 if(matches.length){
  stats.push({label:'Match record',value:wins+'W · '+(matches.length-wins)+'L',detail:results?.more?'From loaded scorecards · Partial history':'From my loaded scorecards'})
 }
 const honors=data.trophies?.filter(t=>inSeason(t.awardedOn))??[]
 const medals=Array.isArray(data.medals)?data.medals.slice(0,50).filter(row=>{
  if(!isCoachMedal(row?.medal)||typeof row.awardedAt!=='string')return false
  const date=new Date(row.awardedAt)
  return date<=now&&inSeason(localCalendarDate(date))
 }).length:0
 if(honors.length||medals){
  const parts=[honors.length?honors.length+' competition '+(honors.length===1?'honor':'honors'):'',medals?medals+' coach '+(medals===1?'medal':'medals'):''].filter(Boolean)
  stats.push({label:'Awards earned',value:String(honors.length+medals),detail:parts.join(' · ')})
 }
 const entries=history?.owner===owner&&history.student===null?history.items.filter(entry=>inSeason(entry.date)):[]
 const scores=entries.map(entry=>estimateTiqScore(tiqSkills.map(skill=>entry.answers[skill.id])))
 const rating=scores.length?{label:'Self-rated TiQ',value:scores.length===1?scores[0]+'/10':scores.at(-1)+' → '+scores[0],
  detail:scores.length===1?'Latest account assessment':history?.next?'Recent assessments · First to latest':'First to latest assessment'}:null
 return {stats,rating,days:days.size,wins,matches:matches.length,score:scores[0],entries,awards:honors.length+medals}
}

function monthComparison(key:string,now:Date,owner:string,sessions:TrainingSession[]|undefined,results:Results|null,history:TiqHistory|null,selected:Stat[]){
 const {before,through,caption}=comparisonWindow(key,now)
 const stats=(period:string)=>seasonStats(owner,now,sessions,results,history,{trophies:null,medals:null},period,through)
 const prior=stats(before),current=stats(key)
 const show=(label:string)=>selected.some(row=>row.label===label)
 const rows:Comparison[]=[]
 const add=(label:string,a:number,b:number,unit:string,left=String(a),right=String(b))=>{
  const delta=b-a
  rows.push({label,before:left,after:right,up:delta>0,change:delta===0?'Even':(delta>0?'+':'−')+Math.abs(delta)+unit})
 }
 // A capped history that starts inside the comparison window could undercount either month.
 const start=before+'-01'
 if(show('Practice days')&&prior.days&&current.days&&sessions&&
   (sessions.length<80||sessions.some(s=>s.playerUserId===owner&&localCalendarDate(new Date(s.completedAt))<start))){
  add('Practice days',prior.days,current.days,'')
 }
 if(show('Match record')&&prior.matches&&current.matches&&results&&
   (!results.more||results.matches.some(m=>m.match_date<start))){
  const a=Math.round(100*prior.wins/prior.matches),b=Math.round(100*current.wins/current.matches)
  add('Win rate',a,b,' pts',a+'% ('+prior.wins+'/'+prior.matches+')',b+'% ('+current.wins+'/'+current.matches+')')
 }
 if(show('Self-rated TiQ')&&prior.score!=null&&current.score!=null)add('Latest TiQ',prior.score,current.score,'')
 if(!rows.length)return ''
 return `<div class="recap-compare-heading"><h4>Monthly change</h4><small>Private</small></div>
  <p>${caption}</p>
  <ul>${rows.map(row=>`<li><strong>${row.label}</strong><span>${row.before} → ${row.after}</span>
    <b data-up="${row.up}">${row.change}</b></li>`).join('')}</ul>`
}

async function artwork(src:string){
 const image=new Image()
 image.src=src
 await image.decode()
 return image
}

function drawCard(period:Period,rows:Stat[],bench:HTMLImageElement,logo:HTMLImageElement){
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
 ink(period.month?.toUpperCase()??'MY SEASON',60,496,72,850,'#fff',680)
 ink(period.key.slice(0,4),1020,496,72,800,'#b5f342',280,true)
 rows.forEach(({label,value,detail},i)=>{
  const top=564+i*184
  ctx.fillStyle='#426292'
  ctx.fillRect(60,top,960,2)
  ink(label,60,top+84,49,700,'#fff',550)
  ink(value,1020,top+84,62,800,'#b5f342',394,true)
  ink(detail,60,top+143,34,500,'#c2d9fb',960)
 })
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',period.label+'. '+rows.map(row=>[row.label,row.value,row.detail].join(', ')).join('. '))
 return canvas
}

export function bindSeasonRecap(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,practice:Promise<TrainingSession[]|undefined>,
 data:TrophyData,cards:()=>readonly ReviewCard[],openPractice:SeasonPractice,openPlan?:SeasonPlan){
 host.innerHTML=`<button class="secondary trophy-action" type="button" data-recap-toggle aria-expanded="false" aria-controls="season-preview"><span aria-hidden="true">${websiteUi.icons.progress}</span><span data-action-label>Season Wrapped &amp; monthly recaps</span></button><div id="season-preview" hidden></div>`
 const toggle=host.querySelector('button')!,panel=host.querySelector<HTMLElement>('#season-preview')!
 let revision=0
 toggle.onclick=async()=>{
  if(!active())return
  const request=++revision
  const current=()=>active()&&toggle.isConnected&&revision===request&&!panel.hidden
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
  toggle.querySelector('[data-action-label]')!.textContent=panel.hidden?'Season Wrapped & monthly recaps':'Close recap'
  panel.replaceChildren()
  if(panel.hidden)return
  panel.innerHTML='<p role="status">Preparing your season…</p>'
  try{
   const [sessions,initial,history,bench,logo,banners]=await Promise.all([practice,
    loadPersonalMatches(client,owner,current).catch(()=>null),loadTiqAccount(client,owner,current).catch(()=>null),
    artwork('brand/tennis/bench-v2.webp'),artwork('brand/web/header-logo-transparent.png'),artwork('brand/tennis/pennants-v2.webp')])
   if(!current())return
   let results=initial
   const now=new Date(),periods=recapPeriods(now)
   const missing=[!sessions?'practice':'',!results?'matches':'',!history?'TiQ':'',!data.trophies||!Array.isArray(data.medals)?'awards':''].filter(Boolean)
   const warning=missing.length?'Unavailable · '+missing.join(', ')+'. Refresh Trophy Case to retry.':''
   panel.innerHTML=`<div data-recap-period><select aria-label="Recap period"></select></div>
    <button type="button" class="secondary" data-wrap-older hidden>Load older matches</button><div data-wrap-story></div>
    <fieldset><legend>Show on my card</legend><div data-recap-options></div></fieldset>
    <div data-card></div><p role="status"></p><button type="button" data-recap-share>Share season card</button>
    <p data-recap-note></p><div role="region" data-recap-comparison aria-label="Monthly change" hidden></div>`
   const options=panel.querySelector('fieldset')!,grid=options.querySelector('div')!
   const card=panel.querySelector<HTMLElement>('[data-card]')!,message=panel.querySelector<HTMLElement>('[role=status]')!,share=panel.querySelector<HTMLButtonElement>('[data-recap-share]')!
   const story=panel.querySelector<HTMLElement>('[data-wrap-story]')!,older=panel.querySelector<HTMLButtonElement>('[data-wrap-older]')!
   const note=panel.querySelector('[data-recap-note]')!
   const comparison=panel.querySelector<HTMLElement>('[data-recap-comparison]')!
   const picker=panel.querySelector('select')!
   for(const period of periods)picker.add(new Option(period.label,period.key))
   const excluded=new Set<string>()
   const pair=new Set<string>()
   let choices:{input:HTMLInputElement;stat:Stat}[]=[]
   const paint=()=>{
    const period=periods[picker.selectedIndex]
    share.textContent=period.month?'Share monthly card':'Share season card'
    const rows=choices.filter(({input})=>input.checked).map(({stat})=>stat)
    comparison.innerHTML=period.month?monthComparison(period.key,now,owner,sessions,results,history,rows):''
    comparison.hidden=!comparison.childElementCount
    message.textContent=warning
    card.replaceChildren()
    note.textContent=rows.length?'Only the image above is shared.':''
    if(rows.some(row=>row.label==='Awards earned'))note.textContent+=' Awards count up to 30 competition honors and 50 coach medals with confirmed award dates.'
    share.disabled=!rows.length
    if(!rows.length){
     share.onclick=null
     const empty=choices.length?'Choose at least one stat to preview your card.':
      'No activity in your loaded history for '+period.label+'. Try another period.'
     message.textContent=[empty,warning].filter(Boolean).join(' ')
     return
    }
    const canvas=period.month?drawCard(period,rows,bench,logo):wrappedCard(period.key,rows,banners)
    card.append(canvas)
    share.onclick=async()=>{
     if(!current()||!canvas.isConnected||share.disabled)return
     older.disabled=toggle.disabled=share.disabled=options.disabled=picker.disabled=true
     try{
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!blob)throw Error('Image unavailable')
      await exportCoachFile(owner,current,blob,'TenAceIQ-'+(period.month?'month':'season')+'-'+period.key+'.png')
     }catch(error){
      if(current()&&!(error instanceof Error&&error.name==='AbortError'))message.textContent='Couldn’t share your card. Try again.'
     }finally{if(current())older.disabled=toggle.disabled=share.disabled=options.disabled=picker.disabled=false}
    }
   }
   const selectPeriod=(loadingMore=false)=>{
    const period=periods[picker.selectedIndex]
    const log=seasonLog(results?.matches??[],cards())
    const start=period.key+(period.month?'-01':'-01-01')
    const partial=!!results?.more&&results.matches.at(-1)!.match_date>=start
    older.hidden=!partial
    const {stats,rating,entries,awards}=seasonStats(owner,now,sessions,period.month?results:{matches:log,more:partial||!results},history,data,period.key)
    story.replaceChildren()
    story.hidden=!!period.month
    let deciders:Stat|undefined
    if(!period.month){
     const season=seasonWrapped(owner,period.key,now,log,sessions??[],entries,awards)
     const limits=[partial?'Partial match history':null,sessions?.length===80?'Last 80 practices':null,
      history?.next?'Recent assessments':null,missing.length?'Unavailable · '+missing.join(', '):null].filter((v):v is string=>!!v)
     if(season.days||stats.length||rating)renderSeason(story,period.key,season,limits,pair,(button,pick)=>{
      if(current()&&button.isConnected&&!picker.disabled)openPractice(button,pick)
     },openPlan?(button,skill)=>{
      if(current()&&button.isConnected&&!picker.disabled)openPlan(button,skill)
     }:undefined)
     deciders=season.deciders
     if(deciders)stats.push(deciders)
    }
    const optedIn=new Set(loadingMore?choices.filter(c=>c.input.checked).map(c=>c.stat.label):[])
    grid.replaceChildren()
    choices=(rating?[...stats,rating]:stats).map(stat=>{
     const label=document.createElement('label'),input=document.createElement('input')
     input.type='checkbox'
     input.checked=stat===rating||stat===deciders?optedIn.has(stat.label):!excluded.has(stat.label)
     input.onchange=()=>{
      if(input.checked)excluded.delete(stat.label)
      else excluded.add(stat.label)
      paint()
     }
     label.append(input,stat.label)
     grid.append(label)
     return {input,stat}
    })
    options.hidden=!choices.length
    paint()
   }
   picker.onchange=()=>{pair.clear();selectPeriod()}
   older.onclick=async()=>{
    if(!current()||older.disabled||!results?.more)return
    const after=results.matches.at(-1)
    if(!after)return
    older.disabled=picker.disabled=options.disabled=share.disabled=true
    older.textContent='Loading matches…'
    try{
     const page=await loadPersonalMatches(client,owner,current,after)
     if(!current())return
     results={matches:[...results.matches,...page.matches],more:page.more}
     selectPeriod(true)
     if(older.hidden)picker.focus({preventScroll:true})
    }catch{if(current())message.textContent='Couldn’t load older matches. Your current recap is still available.'}
    finally{
     if(current()){
      older.disabled=picker.disabled=options.disabled=false
      share.disabled=!card.childElementCount
      older.textContent='Load older matches'
     }
    }
   }
   selectPeriod()
  }catch{if(current())panel.textContent='Couldn’t prepare your card. Close the recap and try again.'}
 }
}
