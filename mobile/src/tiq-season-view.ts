import {html} from './html'
import type {GoalDrill} from './monthly-goal'
import {partnerRecord,type SeasonWrapped,type SeasonStat} from './tiq-season-wrapped'

export type SeasonPractice=(trigger:HTMLButtonElement,drill:GoalDrill)=>void
export type SeasonPlan=(trigger:HTMLButtonElement,skill?:import('../../lib/tiq-assessment-skills').TiqSkillId)=>void
const plural=(n:number)=>n===1?'day':'days'
const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
function rhythm(season:SeasonWrapped){
 const {months,peakDays,peak}=season
 if(!peak)return ''
 const summary=months.map((days,i)=>days?monthNames[i]+' '+days:'').filter(Boolean).join(', ')
 return `<div class="wrap-rhythm">
  <div role="img" aria-label="Active days by month. ${summary}">
   ${months.map((days,i)=>{
    const height=days?Math.max(5,Math.round(60*days/peakDays)):2
    return `<span aria-hidden="true" data-peak="${days===peakDays}">
     <svg viewBox="0 0 12 60" preserveAspectRatio="none"><rect y="${60-height}" width="12" height="${height}" rx="3"/></svg>${monthNames[i][0]}</span>`
   }).join('')}
  </div><p>${peak} · ${peakDays} active ${plural(peakDays)}${months.filter(d=>d===peakDays).length>1?' · Joint peak':' · Peak month'}</p>
 </div>`
}

function pairPicker(host:HTMLDetailsElement,season:SeasonWrapped,selected:Set<string>){
 const options=host.querySelector<HTMLElement>('[data-wrap-options]')!
 const result=host.querySelector<HTMLElement>('[data-pair-result]')!
 const clear=host.querySelector<HTMLButtonElement>('button')!
 function show(){
  const pair=partnerRecord(season.doubles,selected)
  clear.hidden=!pair
  result.textContent=pair?pair.record+' · '+pair.count+(pair.count===1?' match':' matches')+
   (pair.deciders?' · '+pair.closed+'/'+pair.deciders+' deciders won':''):'Choose matches to see your record together.'
 }
 host.open=selected.size>0
 season.doubles.forEach(match=>{
  const date=new Date(match.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
  const label=document.createElement('label'),input=document.createElement('input')
  input.type='checkbox'
  input.checked=selected.has(match.id)
  input.onchange=()=>{
   if(input.checked)selected.add(match.id)
   else selected.delete(match.id)
   show()
  }
  const detail=document.createElement('span')
  detail.textContent=date+' · '+match.outcome+' · '+match.score.replace(/-/g,'‑')
  label.append(input,detail)
  options.append(label)
 })
 clear.onclick=()=>{
  selected.clear()
  for(const input of options.querySelectorAll('input'))input.checked=false
  show()
  options.querySelector('input')?.focus()
 }
 show()
}

export function renderSeason(host:HTMLElement,year:string,season:SeasonWrapped,limits:string[],pair:Set<string>,openPractice:SeasonPractice,openPlan?:SeasonPlan){
 const {days,formats,next,doubles,highlights}=season
 host.innerHTML=`<div role="region" class="wrap-story" aria-label="Season Wrapped">
  <div class="wrap-cover"><span>${html(year)} · Private</span><h4>Season<br>Wrapped</h4></div>
  ${limits.length?`<p class="wrap-limits">${html(limits.join(' · '))}</p>`:''}
  ${days?`<div class="wrap-data"><div class="wrap-total"><strong>${days}</strong><div>Active ${plural(days)}<small>Practice and match days combined</small></div></div>
    ${rhythm(season)}
    ${formats.length?`<dl>${formats.map(row=>`<div><dt>${row.format}</dt><dd>${row.record}</dd></div>`).join('')}</dl>`:''}</div>`:''}
  ${highlights.length?`<ol>${highlights.map(row=>`<li><small>${html(row.label)}</small><strong>${html(row.title)}</strong><p>${html(row.detail.replace(/(\d)-(?=\d)/g,'$1‑'))}</p></li>`).join('')}</ol>`:''}
  ${doubles.length?`<details data-wrap-pair><summary>Doubles with a partner</summary>
   <p>Pick the matches you played with one partner. Your selection stays in this recap and off your card.</p>
   <div data-wrap-options></div><strong aria-live="polite" data-pair-result></strong>
   <button class="secondary" type="button">Clear selection</button></details>`:''}
  ${next||openPlan?`<div class="wrap-next"><small>Next season’s focus</small><strong>${next?html(next.skill.skill):'Choose your next skill'}</strong>
   ${next?`<p>${html(next.why)} ${html(next.skill.target)}</p>`:''}
   ${openPlan?'<button type="button" data-wrap-plan>Plan four weeks</button>':''}
   ${next?`<button type="button" class="secondary" data-wrap-drill>Open ${html(next.skill.drill.title)}</button>`:''}</div>`:''}
 </div>`
 if(doubles.length)pairPicker(host.querySelector<HTMLDetailsElement>('[data-wrap-pair]')!,season,pair)
 const drill=host.querySelector<HTMLButtonElement>('[data-wrap-drill]')
 const plan=host.querySelector<HTMLButtonElement>('[data-wrap-plan]')
 if(plan&&openPlan)plan.onclick=()=>openPlan(plan,next?.skill.id)
 if(drill&&next)drill.onclick=()=>openPractice(drill,{cardId:next.skill.drill.id,title:next.skill.drill.title,pressure:false,cue:next.skill.target})
}

// Only selected aggregates reach the export surface. Never pass the private
// story, raw match rows or the partner selection into the renderer.
export function wrappedCard(year:string,rows:SeasonStat[],art:HTMLImageElement){
 const canvas=document.createElement('canvas')
 canvas.width=1080
 canvas.height=744+rows.length*172
 const ctx=canvas.getContext('2d')!
 const bg=ctx.createLinearGradient(0,320,810,canvas.height)
 bg.addColorStop(0,'#143f82');bg.addColorStop(.55,'#092550');bg.addColorStop(1,'#041020')
 ctx.fillStyle=bg
 ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(art,0,0,1080,1080*art.naturalHeight/art.naturalWidth)
 const ink=(text:string,x:number,y:number,size:number,weight:number,color:string,width:number,align:CanvasTextAlign='left')=>{
  ctx.fillStyle=color
  ctx.textAlign=align
  do{ctx.font=weight+' '+size--+'px system-ui, sans-serif'}while(ctx.measureText(text).width>width&&size>24)
  ctx.fillText(text,x,y,width)
 }
 ink(year,56,224,166,900,'#bcf548',430)
 ink('SEASON WRAPPED',58,483,84,850,'#fff',960)
 ctx.fillStyle='#bdf653'
 ctx.fillRect(62,533,112,9)
 ink('MY TENNIS YEAR',204,551,36,750,'#bbdcff',760)
 rows.forEach((row,i)=>{
  const y=618+i*172
  ctx.fillStyle='#41628a';ctx.fillRect(62,y,956,2)
  ink(row.label,62,y+82,48,700,'white',490)
  ink(row.value,1018,y+82,67,800,'#c1f855',444,'right')
  ink(row.detail,62,y+135,35,500,'#c5daf8',950)
 })
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label','Season Wrapped '+year+'. '+rows.map(row=>[row.label,row.value,row.detail].join(', ')).join('. '))
 return canvas
}
