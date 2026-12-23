import {action,panel,coachOnly} from './program-shell.js'
import {esc} from './ui.js'
import {dualTotal} from './dual-score.mjs'

const days=[
 ['Mon','Practice','Only 19 players arrive','Choose “19 arrived” and build rotations. Try closing a court and rebalancing the groups.','builder','Plan practice'],
 ['Tue','Player growth','Give Taylor a target','Open Player goals & progress. Choose Taylor West, set a Serve goal and assign the drill.','teamDevelopment','Review players'],
 ['Wed','Lineup','Nine lines, six courts','In Match format, choose 6 singles + 3 doubles. Apply, fill varsity and save the draft.','lineup','Build lineup'],
 ['Thu','Family updates','Practice moves indoors','Choose Venue change for a practice and move it to the indoor tennis center. Confirm the update as both Athlete and Guardian.','news','Move practice'],
 ['Fri','Match Day','Close out a tied dual','Open the deciding varsity court. Enter games live or tap Enter final score and try 6–4, 6–3.','match','Open Match Day']
]
// Derive progress from the current sample data, including edits and undone scores.
function milestones(d,{practice,goal,rules,vacant,courts}){
 const players=practice?.ids.length
 const nine=rules?.singles===6&&rules.doubles===3
 const note=d.notices.find(n=>n.preview&&d.events.some(e=>e.id===n.event&&e.rev===n.revision&&
  !e.cancelled&&e.kind==='Practice'&&e.venue==='Indoor tennis center'))
 const waiting=note?['athlete','guardian'].filter(role=>!note.tracking?.some(g=>g.role===role&&g.total>0&&!g.waiting.length)):[]
 const match=dualTotal(courts)
 const pause=d.events.some(e=>e.kind==='Dual'&&e.rainDelay&&!e.cancelled)
 return [
  {done:players===19,detail:players?players+' players · '+practice.courts+' courts':'Build a rotation for 19 players'},
  {done:goal?.skill==='Serve',detail:goal?goal.skill+' · '+({assigned:'Assigned',practiced:'Ready to review',reviewed:'Reviewed'})[goal.stage]:'Assign Taylor a serve goal'},
  {done:nine&&vacant===0,detail:!rules?'No upcoming dual':!nine?'Set the nine-line format':vacant?vacant+' varsity spots open':'All nine varsity lines filled'},
  {done:!!note&&!waiting.length,detail:!note?'Move a practice indoors':waiting.length?'Waiting for '+waiting.join(' and '):'Athlete and guardian confirmed',notice:note?.id,waiting},
  {done:match.final,detail:courts.length?'Varsity '+match.score+' · '+(match.final?'Final':pause?'Rain delay':match.label):'No live dual'}
 ]
}
let step=0,started=false
// Only the local role switcher can return to the guide. Show no coach details in family views.
export function weekReturn(page,tab){
 if(!started||!(step===1&&tab==='Drills'||step===3&&tab==='Updates'))return
 const back=document.createElement('button')
 back.type='button'
 back.className='weekReturn'
 back.textContent='Back to guided week · Coach'
 back.onclick=()=>{
  document.querySelector('#roles [value=coach]').click()
  document.querySelector('.weekLaunch')?.click()
 }
 page.querySelector('h2').after(back)
}
export function coachWeek(d,section,read){
 if(!coachOnly(d))return
 const launch=document.createElement('button')
 launch.className='weekLaunch'
 launch.type='button'
 const label=()=>{
  const count=milestones(d,read()).filter(r=>r.done).length
  launch.innerHTML='<span><small>'+(started?'Guided week · '+count+' of 5 complete':'Extended walkthrough')+'</small><b>'+(started?(days[step]?.[1]??'Week recap'):'A week with your team')+'</b></span><strong>'+(started?'Continue':'Start')+' ›</strong>'
 }
 label()
 section.querySelector('.coachDate').after(launch)
 launch.onclick=()=>{
  started=true
  const host=panel('Coaching week')
  host.classList.add('weekGuide')
  function draw(){
   const day=days[step]
   const end=!day
   const progress=milestones(d,read())
   const count=progress.filter(r=>r.done).length
   const current=progress[step]
   const [abbr,category,title,body,key,button]=day??['Recap','Wrap up',count+' of 5 complete','Tap any day to review it.','weekly','Open weekly report']
   const target=section.querySelector('[data-board="'+key+'"]')
   const summary=progress.map((r,i)=>'<button type="button" data-program="day" data-step="'+i+'"><span>'+days[i][0]+'</span><span><b>'+days[i][1]+'</b>'+esc(r.detail)+'</span><strong aria-label="'+(r.done?'Complete':'Open')+'">'+(r.done?'✓':'›')+'</strong></button>').join('')
   const review=step===3&&current.notice&&current.waiting.length
   const practice=step===1&&current.done&&read().goal.stage==='assigned'
   host.innerHTML='<div class="guideTrack">'+days.map(([name],i)=>action('day',name,'data-step="'+i+'" aria-pressed="'+(step===i)+'" aria-label="'+name+' · '+(progress[i].done?'Complete':'Open')+'"')).join('')+'</div>'+
    '<section class="guideDay day'+step+'"><small>'+abbr+' · '+category+'</small><h2>'+title+'</h2></section>'+
    (end?'<div class="weekResults">'+summary+'</div>':'<div class="weekTask"><small>'+(current.done?'✓ Complete':'Next step')+'</small><b>'+esc(current.detail)+'</b>'+
     (!current.done&&!review?'<p>'+esc(body)+'</p>':'')+'</div>')+
    (practice?action('athlete','Try the drill as Taylor'):'')+
    (review?action('confirmRole','Review as '+current.waiting[0]):target?action('try',current?.done?'Review '+category.toLowerCase():button):'<p>No upcoming dual. Reload the demo to reset the sample schedule.</p>')+
    (end?action('honors','Open season celebration'):'')+
    (!end?'<div class="planSettings">'+action('back','Back',step?'':'disabled')+action('next',step===4?'Week recap':'Next day')+'</div>':'')+
    (!end&&step!==4?action('overview','Week recap · '+count+' of 5 complete'):'')+
    '<p class="weekHint">Sample week · Progress lasts until you reload.</p>'
   host.closest('dialog').scrollTop=0
   label()
  }
  host.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const key=b.dataset.program
   if(key==='athlete'){
    host.closest('dialog').close()
    document.querySelector('#roles [value=athlete]').click()
    document.querySelector('.schoolDock [value=Drills]').click()
    document.querySelector('.schoolPage [data-goal-view]')?.click()
    return
   }
   if(key==='confirmRole'){
    const {waiting,notice}=milestones(d,read())[3]
    if(!notice||!waiting.length)return draw()
    host.closest('dialog').close()
    document.querySelector('#roles [value='+waiting[0]+']').click()
    document.querySelector('.schoolDock [value=Updates]').click()
    const confirm=[...document.querySelectorAll('.schoolPage [data-confirm]')].find(n=>n.dataset.confirm===notice)
    confirm?.focus({preventScroll:true})
    confirm?.closest('article').scrollIntoView({block:'center'})
    return
   }
   if(key==='try'||key==='honors'){
    const tool=key==='honors'?'celebrate':days[step]?.[4]??'weekly'
    host.closest('dialog').close()
    section.querySelector('[data-board="'+tool+'"]')?.click()
    return
   }
   if(key==='day')step=+b.dataset.step
   if(key==='overview')step=days.length
   if(key==='next')step=(step+1)%(days.length+1)
   if(key==='back')step=Math.max(0,step-1)
   draw()
   const heading=host.querySelector('h2')
   heading.tabIndex=-1
   heading.focus({preventScroll:true})
  }
  draw()
 }
 return label
}
