import {esc,banner} from './ui.js'
import {action,coachOnly,numbers,panel,select,setSquads,squadLabels,squadsFor} from './program-shell.js'
import {identity} from './school-spirit.js'
import {allocateSquads,seasonDates} from './season-plans.mjs'
import {lineupSettings,planSeasonMatch} from './squad-board.js'
import {practiceDefaults,seasonPractice} from './week-planner.js'
import {minimumPlayers,capacity,standard} from './smart-lineup.mjs'
import {scoring} from './dual-score.mjs'
import {combinedRoster,maxPlayers,maxCourts} from './school-roster.mjs'

const dayLabel=date=>new Date(date+'T00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})
const choices=(label,values)=>'<div class="planSettings">'+select('singles'+label,'Singles',numbers(8),values.singles)+select('doubles'+label,'Doubles',numbers(8),values.doubles)+'</div>'+
 select('scoring'+label,'Scoring',scoring,values.scoring)+'<label class="check"><input type="checkbox" name="both'+label+'" '+(values.both?'checked':'')+'>Players can play both formats</label>'
const fields=t=>'<div class="seasonStep" data-step="'+t+'" hidden></div>'
export function seasonSetup(d,jv,away,finish){
 if(!coachOnly(d))return
 const host=panel('Season setup'),dialog=host.closest('dialog')
 const groups=squadsFor(d,jv)
 const current=away?lineupSettings(away):[standard,standard]
 const schedule=practiceDefaults(d)
 const dates=seasonDates(d.schoolDay)
 const stages=['School','Squads','Match format','Practice','Review']
 let page=0,profile,preview
 const count=groups[0].length+groups[1].length
 const total=Math.max(2,count)
 const find=q=>host.querySelector(q)
 const step=i=>find('[data-step="'+i+'"]')
 const input=k=>find('[name="'+k+'"]')
 const number=k=>+input(k).value
 const rules=()=>[0,1].map(i=>({singles:number('singles'+i),doubles:number('doubles'+i),both:input('both'+i).checked,scoring:input('scoring'+i).value}))
 const scheduleValue=()=>({days:dates.filter(day=>input(day).checked),weeks:number('weeks'),time:input('start').value,minutes:number('duration'),courts:number('courts')})
 host.innerHTML='<div class="setupMeter"><small></small><div>'+stages.map(()=>'<i></i>').join('')+'</div></div>'+
  stages.map((_,i)=>fields(i)).join('')+'<div class="stepNav">'+action('prev','Back')+action('forward','Continue')+'</div>'
 identity(d,p=>{profile=p;show(1)},step(0))
 step(1).innerHTML='<h2>Size your squads</h2><p>Choose the active team for upcoming matches and practice. The other players stay available as alternates.</p>'+
  '<div class="planSettings">'+select('active','Active players',numbers(maxPlayers,2),total)+select('varsity','Varsity',numbers(total,1),Math.max(1,groups[0].length))+'</div><p>Try up to '+maxPlayers+' players. Extra places use numbered demo athletes.</p><div class="seasonCounts"></div>'
 step(2).innerHTML='<h2>Set match formats</h2><p>One point per court. Your choices apply to the upcoming dual. Completed and live matches stay as they are.</p>'+
  current.map((rule,i)=>'<section class="formatGroup"><small>'+squadLabels[i]+'</small>'+choices(i,rule)+'<p role="status"></p></section>').join('')
 step(3).innerHTML='<h2>Practice schedule</h2><p>Pick your first week. Repeat those days as private calendar drafts.</p><div class="practiceDays">'+
  dates.map(day=>'<label class="check"><input type="checkbox" name="'+day+'" '+(schedule.days.includes(day)?'checked':'')+'>'+dayLabel(day)+'</label>').join('')+'</div>'+
  '<div class="planSettings">'+select('weeks','Schedule for',{1:'1 week',2:'2 weeks',3:'3 weeks',4:'4 weeks'},schedule.weeks??1)+
  '<label>Start time · CT<input name="start" type="time" value="'+schedule.time+'"></label></div><div class="planSettings">'+
  select('duration','Minutes',{60:60,75:75,90:90,120:120},schedule.minutes)+select('courts','Courts',numbers(maxCourts,1),schedule.courts)+'</div><p class="scheduleStatus"></p>'
 const next=find('[data-program=forward]')
 function validate(){
  const size=number('active')
  if(page===1){
   const varsity=Math.min(number('varsity'),size)
   input('varsity').innerHTML=Array.from({length:size},(_,i)=>'<option '+(i+1===varsity?'selected':'')+'>'+(i+1)+'</option>').join('')
   const extras=combinedRoster(d,size).slice(groups.flat().length)
   preview=allocateSquads([groups[0],groups[1],[...groups[2],...extras]],size,varsity)
   find('.seasonCounts').innerHTML=preview.map((group,i)=>'<details><summary>'+squadLabels[i]+' · '+group.length+'</summary><p>'+esc(group.map(m=>m.display).join(' · ')||'No players')+'</p></details>').join('')
  }
  next.disabled=false
  if(page===2)rules().forEach((rule,i)=>{
   const el=step(2).querySelectorAll('.formatGroup p')[i]
   const short=minimumPlayers(rule)-preview[i].length
   if(!capacity(rule))next.disabled=true
   el.textContent=!capacity(rule)?'Add at least one court.':minimumPlayers(rule)+' players minimum · '+(!preview[i].length?'No active squad':short>0?short+' short':'Enough players')
  })
  if(page===3){
   const week=scheduleValue()
   next.disabled=!!week.days.length&&!week.time
   find('.scheduleStatus').textContent=next.disabled?'Choose a start time.':week.days.length*week.weeks+' dates selected · Manually edited plans stay as they are.'
  }
 }
 function review(){
  const week=scheduleValue()
  const {drafts,kept,conflicts}=seasonPractice(d,preview,week)
  const releases=away?planSeasonMatch(away,preview,rules()):0
  const changed=preview.flatMap((g,i)=>g.filter(p=>!groups[i].includes(p)).map(p=>p.display+' → '+squadLabels[i]))
  step(4).innerHTML='<h2>Review your season</h2><div class="seasonCrest"></div>'+
   rules().map((rule,i)=>'<section class="formatGroup"><small>'+squadLabels[i]+' · '+preview[i].length+' players</small><h3>'+rule.singles+' singles · '+rule.doubles+' doubles</h3><p>'+scoring[rule.scoring]+' · '+(rule.both?'Can play both':'One line each')+'</p></section>').join('')+
   (changed.length?'<details><summary>Roster changes · '+changed.length+'</summary><p>'+esc(changed.join(' · '))+'</p></details>':'')+
   (releases?'<p class="setupWarning">'+releases+' saved lineup spots will reopen.</p>':'')+
   '<div><small>Practice drafts · '+drafts.size+'</small><p>'+esc(week.days.map(dayLabel).join(' · ')||'No dates selected')+'</p>'+
   (week.days.length?'<p>'+week.weeks+' week'+(week.weeks===1?'':'s')+' · '+week.time+' CT · '+week.minutes+' min · '+week.courts+' courts</p>':'')+
   '<p>'+kept+' edited plans kept. Other setup drafts will be replaced.</p></div>'+
   conflicts.map(c=>'<p class="setupWarning">'+dayLabel(c.date)+' · '+c.reason+'</p>').join('')+
   '<p>Applies only to this demo. No invitations or messages will be sent.</p>'
  banner(find('.seasonCrest'),d,profile,true)
 }
 function show(i){
  page=i
  stages.forEach((_,index)=>{step(index).hidden=index!==i})
  find('.setupMeter small').textContent='Step '+(i+1)+' of '+stages.length+' · '+stages[i]
  host.querySelectorAll('.setupMeter i').forEach((el,n)=>el.classList.toggle('done',n<=i))
  find('.stepNav').hidden=i===0
  next.textContent=i===4?'Apply to demo':i===3?'Review setup':'Continue'
  validate()
  if(i===4)review()
  dialog.scrollTop=0
  const heading=step(i).querySelector('h2')
  heading.tabIndex=-1
  heading.focus({preventScroll:true})
 }
 host.onchange=validate
 find('[data-program=prev]').onclick=()=>show(page-1)
 next.onclick=()=>{
  if(page<4)return show(page+1)
  if(away)planSeasonMatch(away,preview,rules(),d)
  setSquads(preview)
  seasonPractice(d,preview,scheduleValue(),true)
  dialog.close()
  finish({...profile,rosterSize:preview.flat().length,practiceCourts:number('courts')})
 }
 show(0)
}
