import {esc} from './ui.js'

// Fictional walkthrough only. The director service owns actual approvals.
let step=0
const stages=['Annual plan','Staff','Roster','Family','Ready']
export function setupTour(coach,athlete,family){
 if(coach.me.role!=='coach'||!coach.supervised)return
 const trigger=document.createElement('button')
 trigger.type='button'
 trigger.className='setupLaunch'
 const update=()=>{trigger.textContent=step===4?'Review school setup  ✓':step?'Resume school setup  ·  '+step+'/4':'School setup  ·  Director demo  ›'}
 update()
 document.querySelector('#intro .signed').append(trigger)
 trigger.onclick=()=>{
  const modal=document.createElement('dialog')
  modal.className='directorTour'
  modal.setAttribute('aria-labelledby','setupTitle')
  document.body.append(modal)
  const line=(name,status)=>'<div class="tourLine"><b>'+esc(name)+'</b><span>'+esc(status)+'</span></div>'
  const check=label=>'<label><input type="checkbox">'+esc(label)+'</label>'
  const child=athlete.me.display
  const linked=family.child===child&&family.me.child===athlete.me.id&&coach.roster.some(m=>m.id===athlete.me.id)
  const staff=coach.coaches.map(m=>line(m.display,'Varsity coach')).join('')
  const roster=coach.roster.map(m=>line(m.display,m.id===athlete.me.id?'Review family':'Linked')).join('')
  const pages=[
   ['One school, one plan','<div class="tourPrice"><strong>$50</strong> / year</div><p>Varsity and JV share one tennis program. Coaches, athletes and guardians are included.</p>'+
    line(coach.school,'Verified school')+line('River Lane','Verified director')+
    '<p>Preview only. No payment, renewal or access changes.</p>','Preview annual plan'],
   ['Review staff','<p>The district checks each appointment independently. The director reviews clearance before anyone can join the squad.</p>'+
    line('Blair Lee','Safety lead')+line('Kit Rowan','Alternate')+staff+
    check('Review the district checks for both safety contacts and two coaches.'),'Confirm demo staff'],
   ['Review varsity','<p>'+coach.roster.length+' fictional athletes. Check enrollment and age before inviting anyone. Access stays on hold until a guardian is approved.</p>'+
    '<details><summary>Varsity roster · '+coach.roster.length+'</summary>'+roster+'</details>'+
    line(child,'Invitation pending')+check('Review the sample enrollment and age 13+ check for '+child+'.'),'Preview athlete invitation'],
   ['Link a guardian','<p>'+esc(child)+' accepted the invitation. Verify the relationship against school records before inviting a guardian.</p>'+
    line(child,'Awaiting approval')+line(family.me.display,'Guardian')+
    check('Review the school record linking this guardian to '+child+'.'),'Preview guardian invitation'],
   ['Ready for practice','<p>The sample guardian accepted and gave permission. The director approved the guardian first, then the athlete.</p>'+
    line('Varsity',coach.roster.length+' athletes')+line(family.me.display,'Guardian approved')+line(child,'Athlete approved')+
    '<p>Try the Guardian view to see the schedule and shared progress.</p>','Return to team']
  ]
  function show(){
   const [title,body,action]=pages[step]
   modal.innerHTML='<header><small>Director demo · '+step+'/4</small><button type="button" data-close>Close</button></header>'+
    '<progress max="4" value="'+step+'" aria-label="School setup"></progress><small>'+stages[step]+'</small>'+
    '<h2 id="setupTitle" tabindex="-1">'+title+'</h2>'+body+
    '<button type="button" data-next>'+action+'</button>'+
    (step?'<button type="button" data-reset>Restart walkthrough</button>':'')+
    '<p class="demoNote">Fictional records only. No invitations are sent.</p>'
   const input=modal.querySelector('input'),next=modal.querySelector('[data-next]')
   const validate=()=>{next.disabled=!!input&&!input.checked||step===3&&!linked||step===1&&coach.coaches.length<2}
   validate()
   if(input)input.onchange=validate
   next.onclick=()=>{
    if(step===4)return modal.close()
    step++
    show()
   }
   modal.querySelector('[data-close]').onclick=()=>modal.close()
   if(step)modal.querySelector('[data-reset]').onclick=()=>{step=0;show()}
   modal.querySelector('h2').focus({preventScroll:true})
   modal.scrollTop=0
  }
  modal.onclose=()=>{modal.remove();update();trigger.focus({preventScroll:true})}
  show()
  modal.showModal()
 }
}
