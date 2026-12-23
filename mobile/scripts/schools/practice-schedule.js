import {coachOnly,panel,select,numbers,squadsFor} from './program-shell.js'
import {esc} from './ui.js'
import {schedules} from './practice-schedule.mjs'
import {combinedRoster} from './school-roster.mjs'

export const clock=n=>((Math.floor(n/60)%12)||12)+':'+String(n%60).padStart(2,'0')+(n%1440<720?' am':' pm')
const range=b=>b.minimum===b.maximum?b.minimum:b.minimum+'–'+b.maximum
export const blockLabel=b=>b.name+' · '+clock(b.at)+' – '+clock(b.end)
export function comparePlans(d,s,players,choose){
 if(!coachOnly(d)||!s.courts||players.length<2)return
 const host=panel('Practice scheduling')
 host.classList.add('academy')
 const squads=squadsFor(d,combinedRoster(d).slice(d.roster.length))
 let courts=s.courts
 const slots=Object.fromEntries(Array.from({length:41},(_,i)=>[360+i*15,clock(360+i*15)]))
 host.innerHTML='<div class="campHero"><small>'+players.length+' players · '+s.courts+' courts</small><h2>Practice options</h2><p>'+s.minutes+' min per session · 10 min between</p></div>'+
  '<div class="campGrid">'+select('startAt','Start time',slots,900)+select('slots','Sessions available',numbers(3,1),2)+
  select('staff','Staff available',numbers(12,1),d.coaches.length)+select('span','Courts per coach',numbers(6,1),4)+'</div>'+
  '<p>Plan one extra lead for players waiting off court. Confirm coverage with your school. Staff above '+d.coaches.length+' are planning slots only.</p>'+
  '<div class="scheduleOptions"></div><div class="scheduleDetail"></div>'
 const find=q=>host.querySelector(q)
 const val=name=>+find('[name='+name+']').value
 let key,options,plan,settings
 function render(){
  settings={start:val('startAt'),slots:val('slots'),staff:val('staff'),span:val('span')}
  options=schedules(players,courts,s.minutes,squads,settings)
  find('.campHero small').textContent=players.length+' players · '+courts+' courts'
  const best=options.find(x=>x.recommended)
  let fit=courts
  if(!best)while(--fit>0&&!schedules(players,fit,s.minutes,squads,settings).some(p=>p.recommended)){}
  plan=options.find(x=>x.key===key)??best??options[0]
  find('.scheduleOptions').innerHTML='<small>On court per player</small>'+options.map(x=>
   '<button type="button" class="planPick" data-option="'+x.key+'" aria-pressed="'+(plan===x)+'"><span><b>'+x.title+'</b><span>'+x.blocks.length+' × '+s.minutes+' min · '+x.required+' staff</span></span><strong>'+range(x)+' min</strong>'+
    (x.issue||x.recommended?'<small>'+esc(x.issue||'Best fit')+'</small>':'')+'</button>').join('')+
   (!best?'<p role="status">No option fits yet. Adjust time or staffing, or use fewer courts.</p>':'')+
   (!best&&fit>0?'<button type="button" data-fit="'+fit+'">Try '+fit+' courts with this staff</button>':'')+
   (courts<s.courts?'<button type="button" data-fit="'+s.courts+'">Restore all '+s.courts+' courts</button>':'')
  find('.scheduleDetail').innerHTML='<h3>'+plan.title+'</h3>'+plan.blocks.map((b,i)=>
   '<section class="blockCard"><b>'+blockLabel(b)+'</b><p>'+b.players.length+' players · '+(b.issue??(range(b)+' min each · '+b.load+'% of court capacity'))+'</p>'+
   (!b.issue?'<p>'+b.active+' courts'+(b.off?' + supervised stations':'')+' · '+b.required+' staff</p>':'')+
   '<details><summary>Players</summary><p>'+esc(b.players.map(p=>p.display).join(' · '))+'</p></details>'+
   (plan.issue?'':'<button class="campGo" type="button" data-build-block="'+i+'">Build '+esc(b.name)+' rotations</button>')+'</section>').join('')+
   '<p>Capacity counts four places per court during drills. Warm-up and cool-down take 15 minutes per session.</p>'
 }
 host.onchange=()=>{key=null;render()}
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.fit){
   courts=+b.dataset.fit
   key=null
   render()
   find('.scheduleOptions').scrollIntoView({block:'start'})
   return
  }
  if(b.dataset.option){
   key=b.dataset.option
   render()
   find('[data-option="'+key+'"]').focus({preventScroll:true})
   find('.scheduleDetail').scrollIntoView({block:'nearest'})
  }
  if(b.dataset.buildBlock!=null&&!plan.issue){
   host.closest('dialog').close()
   choose({blocks:plan.blocks.map(b=>({name:b.name,at:b.at,end:b.end,ids:b.players.map(m=>m.id)})),index:+b.dataset.buildBlock,courts,...settings})
  }
 }
 render()
}
