import {action,panel,coachOnly} from './program-shell.js'
import {esc} from './ui.js'

const days=[
 ['Mon','Practice','Only 19 players arrive','Build a rotation for six courts. Adjust attendance to 19 and rebalance the groups.','builder','Plan practice','Can everyone keep playing if one court closes?'],
 ['Tue','Player growth','Give Taylor a target','Open player goals, select Taylor West and assign a serve drill. Switch to Athlete to try it, then return to Coach.','teamDevelopment','Review players','What does Taylor see after you assign the goal?'],
 ['Wed','Lineup','Nine lines, six courts','Choose 6 singles + 3 doubles in Match format. Allow both formats and fill the open spots. Rehearse to see the queue.','lineup','Build lineup','Which doubles players need to finish singles first?'],
 ['Thu','Family updates','Practice moves indoors','Choose Venue change for practice. Review the new location, then try confirming it as Athlete and Guardian.','news','Move practice','Can you tell which family member still needs to reply?'],
 ['Fri','Match Day','Close out a tied dual','Open all court scores. Tap the deciding line and enter a game. Pause for rain, then bring the team indoors and finish the match.','match','Open Match Day','Do the players and games stay in place after the break?']
]
let step=0,started=false
export function coachWeek(d,section){
 if(!coachOnly(d))return
 const launch=document.createElement('button')
 launch.className='weekLaunch'
 launch.type='button'
 const label=()=>{
  launch.innerHTML='<span><small>Guided demo</small><b>'+(started?'Continue · '+(days[step]?.[1]??'Weekly recap'):'A week with your team')+'</b></span><strong>'+(started?step+' / 5':'Start')+' ›</strong>'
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
   const [abbr,category,title,body,key,button,prompt]=day??['Recap','Wrap up','From practice to match point','Review the week’s attendance, performances and next priorities. Open Season celebration to recognize your players.','weekly','Open weekly report','Which decision would you want help with next week?']
   const target=section.querySelector('[data-board="'+key+'"]')
   host.innerHTML='<div class="guideTrack">'+days.map(([name],i)=>action('day',name,'data-step="'+i+'" aria-pressed="'+(step===i)+'"')).join('')+'</div>'+
    '<section class="guideDay day'+step+'"><small>'+abbr+' · '+category+'</small><h2>'+title+'</h2></section>'+
    '<p>'+esc(body)+'</p><div class="subImpact"><small>Try it</small><p>'+esc(prompt)+'</p></div>'+
    (target?action('try',button):'<p>No upcoming dual. Reload the demo to reset the sample schedule.</p>')+
    (end?action('honors','Open season celebration'):'')+
    '<div class="planSettings">'+action('back','Back',step?'':'disabled')+action('next',end?'Restart guide':step===4?'Recap':'Next day')+'</div>'+
    '<p class="weekHint">Sample week · Return to Coach home to continue. Restarting the guide keeps your demo edits.</p>'
   host.closest('dialog').scrollTop=0
   label()
  }
  host.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const key=b.dataset.program
   if(key==='try'||key==='honors'){
    const tool=key==='honors'?'celebrate':days[step]?.[4]??'weekly'
    if(step<days.length)step++
    label()
    host.closest('dialog').close()
    section.querySelector('[data-board="'+tool+'"]')?.click()
    return
   }
   if(key==='day')step=+b.dataset.step
   if(key==='next')step=(step+1)%(days.length+1)
   if(key==='back')step=Math.max(0,step-1)
   draw()
   host.querySelector(key==='day'?'[data-program=day][aria-pressed=true]':'[data-program="'+key+'"]')?.focus({preventScroll:true})
  }
  draw()
 }
}
