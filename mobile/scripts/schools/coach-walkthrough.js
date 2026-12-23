import {panel,coachOnly} from './program-shell.js'

const days=[
 ['Mon','Practice','Build a practice','Try 125 players on 10 courts. Compare practice schedules with four staff, then build rotations and open Court staff & drills.','auto','Plan practice','How much court time should each player get?'],
 ['Tue','Availability','A starter is out','Pick an absent player and compare the two lineups. Try fewer appearances for Plan B. Use B to preview the change.','simulate','Compare lineups','Which doubles pair would you keep together?'],
 ['Wed','Match Day','Coach the dual','Open the deciding court. Record the result and check the varsity and JV scores.','match','Open Match Day','What do you need to see between points?'],
 ['Thu','Player growth','Review a player','Open Player passport to check a skill trend, a goal and the next drill. What would you work on at practice?','report','View player report','What would you share with the athlete?'],
 ['Fri','Recognition','Celebrate the team','Choose Team honors banner in the season collection. Then use the weekly report to plan next week.','celebrate','Open season collection','What achievement should families see?']
]
// The workshop follows sample scenarios. Visiting one never implies it was completed.
let step=0,started=false
export function coachWalkthrough(d,section){
 if(!coachOnly(d))return
 const launch=document.createElement('button')
 launch.type='button'
 launch.className='tourLaunch'
 launch.setAttribute('aria-haspopup','dialog')
 const target=key=>section.querySelector('[data-board="'+key+'"]')
 const label=()=>{
  launch.innerHTML='<span><small>Coach demo · 5 min</small><b>'+(started?(days[step]?.[2]??'Coach wrap-up'):'Five days on court')+'</b></span><strong>'+(started?'Resume':'Start')+' ›</strong>'
 }
 label()
 section.querySelector('.coachQuick').after(launch)
 const extended=section.querySelector('.weekLaunch')
 section.querySelector('.programTools').before(extended)
 launch.onclick=()=>{
  started=true
  const host=panel('Coach demo')
  const dialog=host.closest('dialog')
  host.classList.add('coachTour')
  const button=(key,text)=>'<button type="button" data-tour="'+key+'">'+text+'</button>'
  function draw(){
   const day=days[step]
   const [,topic,title,task,key,cta,question]=day??[]
   host.innerHTML='<div class="guideTrack" role="group" aria-label="Choose a scenario">'+days.map(([name],i)=>
    '<button type="button" data-scenario="'+i+'" aria-pressed="'+(i===step)+'">'+name+'</button>').join('')+'</div>'+
    '<section class="guideDay day'+step+'" aria-live="polite"><small>'+(day?topic+' · '+(step+1)+' / 5':'Coach wrap-up')+'</small><h2>'+(title||'Your first week')+'</h2></section>'+
    (day?'<p>'+task+'</p>'+(target(key)?button(key,cta):'<p>Reload the demo to restore the sample matches.</p>')+
     (step===4?button('weekly','Plan next week'):'')+
     '<div class="tourPrompt"><small>Ask the coach</small><b>'+question+'</b></div>'+
     '<div class="planSettings">'+button('back',step?'Back':'Home')+button('next',step===4?'Wrap up':'Next day')+'</div>':
     '<div class="tourPrompt"><small>Ask the coach</small><b>Which task would you use tomorrow?</b><p>What would still require your spreadsheet?</p></div>'+
     '<p>Open Tryout Day or Court time from Home. Tap the pencil to customize your school. Switch to Guardian to see the family’s week.</p>'+
     button('home','Back to home')+button('again','Replay the tour'))+
    '<p class="tourFoot">Fictional team · Close each tool to return here.</p>'
   label()
   dialog.scrollTop=0
  }
  host.onclick=e=>{
   const control=e.target.closest('button')
   if(!control)return
   const key=control.dataset.tour
   if(control.hasAttribute('data-scenario'))step=Number(control.dataset.scenario)
   else if(key==='next')step++
   else if(key==='again')step=0
   else if(key==='back'&&step)step--
   else if(key==='back'||key==='home'){
    if(key==='home'){started=false;step=0;label()}
    dialog.close()
    return
   }else{
    const tool=target(key)
    if(!tool)return
    dialog.close()
    tool.click()
    const child=document.querySelector('dialog[open]')
    child?.addEventListener('close',()=>{
     // Saving the deciding court rebuilds the coach home with new totals.
     if(document.querySelector('dialog[open]')||document.body.classList.contains('schoolPageOpen'))return
     document.querySelector('.coachPriorities .tourLaunch')?.click()
    },{once:true})
    return
   }
   draw()
   host.querySelector('[aria-pressed=true], [data-tour=home]')?.focus({preventScroll:true})
  }
  draw()
 }
}
