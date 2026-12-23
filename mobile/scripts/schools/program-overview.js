import {esc} from './ui.js'
import {coachOnly,panel,select,squadLabels,squadsFor} from './program-shell.js'
import {playerSessions} from './courtside.js'
import {openDevelopment} from './player-development.js'
import {coverage,developmentRows,practiceProposal,programWeek} from './program-coverage.mjs'

// Local to this fictional school. No permissions, bookings or invitations are created.
const plans=new Map()
const date=e=>new Date(e.starts+'Z').toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})
const btn=(action,content,extra='')=>'<button type="button" data-overview="'+action+'" '+extra+'>'+content+'</button>'
const tab=(key,title,selected)=>btn(key,title,'aria-pressed="'+selected+'"')
const choice=(id,label)=>'<option value="'+esc(id)+'">'+esc(label)+'</option>'
const count=(n,word)=>n+' '+word+(n===1?'':'s')
function savedPlan(d,e,groups){
 const plan=plans.get(e.id)
 const info=coverage(d,e,groups,plan)
 return info&&!info.issues.length?info:null
}
export function rotationCurrent(d,groups,practice){
 const event=programWeek(d).find(e=>e.id===practice.id)
 return !!event&&plans.get(event.id)===practice.saved&&!!savedPlan(d,event,groups)
}
export function coverageLabel(d,groups){
 const events=programWeek(d)
 const due=events.filter(e=>!savedPlan(d,e,groups)).length
 return due?count(due,'practice')+' to staff':events.length?'Practice coverage ready':'Staff & player progress'
}

export function programOverview(d,jv,refresh,blocked,start){
 if(!coachOnly(d))return
 const host=panel('Program overview'),dialog=host.closest('dialog')
 host.classList.add('programOverview')
 const groups=()=>squadsFor(d,jv)
 let filter='all',side=-1
 function draw(html,focus,top=0){
  host.innerHTML=html
  dialog.scrollTop=top
  if(focus)(host.querySelector(focus)??host.querySelector('button'))?.focus({preventScroll:true})
 }
 function header(g,players){
  return '<div class="seasonHero programHero"><small>'+esc(d.season)+'</small><h2>'+esc(d.school)+'</h2><div class="squadTotals">'+
   g.map((a,i)=>'<span><b>'+a.length+'</b> '+squadLabels[i]+'</span>').join('')+'</div></div>'+
   '<div class="programSwitch">'+tab('coverage','Coverage',!players)+tab('growth','Development',players)+'</div>'
 }
 function overview(message='',focus){
  const g=groups(),events=programWeek(d)
  const due=events.find(e=>!savedPlan(d,e,g))
  const rows=events.map((e,i)=>{
   const info=savedPlan(d,e,g)
   const body=info?info.sides.map((s,n)=>s.players.length?'<div class="coachLine"><b>'+squadLabels[n]+'</b><span>'+esc(s.coach.display)+' · '+count(s.courts.length,'court')+'</span></div>':'').join(''):''
   const label=info?'View plan':plans.has(e.id)?'Review changes':'Assign staff & courts'
   return '<article class="practiceSlot"><small>'+esc(date(e))+'</small><h3>'+esc(e.title)+'</h3><p>'+esc(e.venue)+' · '+e.minutes+' min</p>'+body+
    btn('edit',label+' <span aria-hidden="true">›</span>','data-practice="'+i+'" aria-label="'+esc(label+' for '+e.title)+'"'+(e===due?' class="planAction"':''))+'</article>'
  })
  draw(header(g,false)+'<div class="coverageHeading"><h3>Next 7 days</h3><span>Central time</span></div>'+
   (message?'<output role="status">'+esc(message)+'</output>':'')+
   (rows.join('')||'<p>No practices scheduled this week.</p>')+'<p class="coverageNote">Coach plans stay in this demo. No courts are booked or messages sent.</p>',focus)
  host.onclick=ev=>{
   const b=ev.target.closest('button')
   if(b?.dataset.overview==='growth')growth()
   if(b?.dataset.overview==='edit')editor(events[+b.dataset.practice],+b.dataset.practice)
  }
 }
 function editor(e,index){
  const plan=practiceProposal(d,e,groups(),plans.get(e.id))
  const back=message=>overview(message,'[data-practice="'+index+'"]')
  const athletes=()=>coverage(d,e,groups(),plan)
  function form(focus,top=0){
   const info=athletes()
   if(!info)return back('Schedule or roster changed. Review this practice again.')
   const {sides,courts,split,min,max,issues}=info
   const ready=!issues.length&&JSON.stringify(plans.get(e.id))===JSON.stringify(plan)
   const staff=sides.map((s,i)=>{
    if(!s.players.length)return ''
    const n=s.players.length
    const label=squadLabels[i]+' · '+count(n,'player')
    return '<label>'+label+'<select name="coach'+i+'">'+choice('','Choose coach')+d.coaches.map(c=>choice(c.id,c.display)).join('')+'</select></label>'
   }).join('')
   const map=courts.map(c=>{
    const squad=sides.findIndex(s=>s.courts.includes(c)),name=squad<0?'Closed':squadLabels[squad]
    return btn('court','<span class="mapCourt" aria-hidden="true"></span><b>'+c+'</b><small>'+name+'</small>',
     'data-court="'+c+'" data-side="'+squad+'" aria-pressed="'+(squad>=0)+'" aria-label="Court '+c+', '+name+'. Tap to '+(squad<0?'open':'close')+'"')
   }).join('')
   const options=Object.fromEntries(Array.from({length:Math.max(0,max-min+1)},(_,i)=>[i+min,'Varsity '+(i+min)+' · JV '+(max-i-min+1)]))
   const balance=min===1&&max>1&&sides[1].players.length?select('split','Court split',options,split):''
   const rotations=sides.map((s,i)=>s.waiting?'<p>'+squadLabels[i]+' · Rotate at least '+s.waiting+' off court each round.</p>':'').join('')
   const stop=blocked()
   const launch=sides.map((s,i)=>s.players.length<2?'':btn('run',squadLabels[i]+' rotations','data-squad="'+i+'"')).join('')
   draw(btn('back','‹ All practices')+'<div class="coverageTitle"><small>'+esc(date(e))+' CT</small><h2>'+esc(e.title)+'</h2><p>'+esc(e.venue)+' · '+e.minutes+' min</p></div>'+
    '<div class="staffPick">'+staff+'</div><div class="coverageHeading"><h3>Open courts</h3><span>Tap to change</span></div>'+
    '<div class="courtMap">'+map+'</div>'+balance+
    '<div class="coverageInfo" role="status">'+(issues.length?'<p class="coverageError">'+esc(issues.join(' '))+'</p>':rotations||'<p>Room for all players on court.</p>')+'</div>'+
    (ready?'<small role="status">Coverage saved</small>'+(stop?'<p>'+esc(stop)+'</p>':launch?'<div class="staffPick">'+launch+'</div>':'<p>Rotations need at least two players in a squad.</p>'):btn('save','Save coverage','class="planAction"'+(issues.length?' disabled':'')))+
    '<p class="coverageNote">Counts include players awaiting a reply. Check attendance before starting rotations.</p>',focus,top)
   sides.forEach((s,i)=>{if(s.players.length)host.querySelector('[name=coach'+i+']').value=s.coach?.id??''})
  }
  host.onchange=ev=>{
   const {name,value}=ev.target
   if(name==='split')plan.split=+value
   else if(name==='coach0'||name==='coach1')plan.staff[+name.at(-1)]=value
   else return
   form('[name='+name+']',dialog.scrollTop)
  }
  host.onclick=ev=>{
   const b=ev.target.closest('button')
   if(!b)return
   const key=b.dataset.overview
   if(key==='back'){host.onchange=null;return back()}
   if(key==='court'){
    const c=+b.dataset.court
    plan.closed=plan.closed.includes(c)?plan.closed.filter(n=>n!==c):[...plan.closed,c]
    plan.split=null
    return form('[data-court="'+c+'"]',dialog.scrollTop)
   }
   if(key==='save'&&athletes()?.issues.length===0){
    plans.set(e.id,structuredClone(plan))
    refresh()
    return form('[data-overview=run]',dialog.scrollTop)
   }
   if(key==='run'&&!blocked()){
    const side=+b.dataset.squad,s=savedPlan(d,e,groups())?.sides[side]
    if(!s||s.players.length<2)return
    dialog.close()
    start({coveragePlan:{id:e.id,saved:plans.get(e.id)},side,players:s.players,open:s.courts,minutes:e.minutes,
    skill:e.title+' · '+squadLabels[side]+' · '+s.coach.display,station:e.title.toLowerCase().includes('serve')?'serve-target-call':'crosscourt-consistency'})
   }
  }
  form()
 }
 function growth(focus='[data-overview=growth]',top=0){
  const g=groups(),all=developmentRows(d,g,playerSessions)
  const scoped=all.filter(r=>side===-1||r.side===side)
  const filters={all:'All players',needs:'Follow up',improved:'Improving',unrated:'No rating',rated:'Rated'}
  const shown=scoped.filter(r=>filter==='all'||(filter==='unrated'?!r.rated:r[filter]))
  const cards=shown.map(r=>btn('profile','<span><b>'+esc(r.player.display)+'</b><small>'+squadLabels[r.side]+' · '+esc(r.detail)+'</small></span><span aria-hidden="true">›</span>',
   'data-athlete="'+esc(r.player.id)+'"'+(r.needs?' class="followUp"':''))).join('')
  const totals=['needs','improved','unrated']
  draw(header(g,true)+'<div class="staffPick">'+select('squad','Squad',{'-1':'All squads',...squadLabels},side)+select('focus','Progress',filters,filter)+'</div>'+
   '<div class="growthCounts">'+totals.map(k=>btn('filter','<b>'+scoped.filter(r=>k==='unrated'?!r.rated:r[k]).length+'</b>'+filters[k],
    'data-filter="'+k+'" aria-pressed="'+(filter===k)+'"')).join('')+'</div>'+
   '<div class="coverageHeading"><h3>'+count(shown.length,'player')+'</h3><span>Coach only</span></div><div class="growthList">'+
   (cards||'<p>No players match these filters.</p>')+'</div>',focus,top)
  host.onchange=ev=>{
   if(ev.target.name==='squad')side=+ev.target.value
   else filter=ev.target.value
   growth('[name='+ev.target.name+']')
  }
  host.onclick=ev=>{
   const b=ev.target.closest('button')
   if(b?.dataset.overview==='filter'){
    const key=b.dataset.filter
    filter=filter===key?'all':key
    return growth('[data-filter="'+key+'"]',dialog.scrollTop)
   }
   if(b?.dataset.overview==='coverage'){host.onchange=null;overview('','[data-overview=coverage]')}
   if(b?.dataset.athlete){
    const y=dialog.scrollTop,id=b.dataset.athlete
    openDevelopment(d,id,shown.map(r=>r.player),()=>growth('[data-athlete="'+id+'"]',y))
   }
  }
 }
 overview()
}
