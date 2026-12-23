import {coachOnly,panel,select} from './program-shell.js'
import {coverageFor} from './practice-schedule.mjs'
import {esc,drillGuide} from './ui.js'
import {playerButton,evaluatePlayer} from './courtside.js'

// An in-person handoff on the coach's demo device. No separate login or shared roster.
export function stationView(d,saved,round,refresh){
 if(!coachOnly(d)||!round)return
 const host=panel('Court staff')
 host.classList.add('academy')
 const staff=saved.schedule?.staff??d.coaches.length
 const team=Array.from({length:staff},(_,i)=>d.coaches[i]??{id:'slot'+i,display:'Open staff slot '+(i+1),open:true})
 const active=round.stations.filter(g=>g.court)
 const waiting=round.stations.filter(g=>!g.court).flatMap(g=>g.players)
 const numbers=active.map(g=>saved.open[g.court-1])
 const span=saved.schedule?.span??4
 const coverage=coverageFor(numbers,team,waiting.length>0,span)
 const values=Object.fromEntries(team.map(c=>[c.id,c.display]))
 const slots=numbers.map(n=>({key:'court'+n,label:'Court '+n,owner:coverage.assignments.find(a=>a.courts.includes(n))?.id}))
 if(waiting.length)slots.push({key:'zone',label:'Off court',owner:coverage.assignments.find(a=>a.zone)?.id})
 saved.owners??=new Map()
 for(const item of slots){
  if(!saved.owners.has(item.key))saved.owners.set(item.key,item.owner??'')
 }
 let current=team.find(c=>c.id!==d.me.id&&!c.open)??team[0]
 const owner=item=>saved.owners.get(item.key)
 const assigned=c=>slots.filter(s=>owner(s)===c.id)
 function drillPicker(g){
  if(saved.target)return ''
  const choices=Object.fromEntries(d.drills.filter(x=>x.players<=g.players.length).map(x=>[x.id,x.title]))
  return select('drill'+g.court,'Drill for this rotation',choices,g.drill)
 }
 function draw(){
  const missing=slots.filter(s=>!d.coaches.some(c=>c.id===owner(s)))
  const over=team.filter(c=>assigned(c).filter(s=>s.key!=='zone').length>span||
   assigned(c).some(s=>s.key==='zone')&&assigned(c).length>1)
  host.innerHTML='<div class="campHero"><small>Practice · '+round.minutes+' min rotation</small><h2>Coach handoff</h2><p>Review coverage, then open a coach’s stations.</p></div>'+
   '<output role="status">'+(missing.length?'Staff needed · '+missing.map(s=>s.label).join(', '):'All stations assigned')+
   (over.length?'<br>Check coverage · '+esc(over.map(c=>c.display).join(', ')):'')+'</output>'+
   '<details class="blockCard"><summary>Assign courts & stations</summary><p>Plan up to '+span+' courts per coach. Keep one person with the off-court group.</p>'+
   slots.map(s=>select(s.key,s.label,{'':'Unassigned',...values},owner(s))).join('')+'</details>'+
   select('staffView','Preview as',Object.fromEntries(team.filter(c=>!c.open).map(c=>[c.id,c.display])),current.id)+
   '<button type="button" class="campGo" data-staff-open>Open my stations · '+assigned(current).length+'</button>'
  host.querySelector('details').open=!!missing.length||!!over.length
 }
 function stations(){
  const mine=assigned(current)
  host.innerHTML='<button type="button" data-staff-back>‹ Staff coverage</button><h2>'+esc(current.display)+'</h2>'+
   (mine.length?'':'<p>No stations assigned for this rotation.</p>')+
   mine.map(s=>{
    if(s.key==='zone')return '<section class="blockCard"><small>Off court · '+waiting.length+' players</small><h3>Split-step rhythm</h3><p>Lead the group through split steps and recovery. Check players before switching courts.</p><details><summary>Group list</summary><p>'+esc(waiting.map(m=>m.display).join(' · '))+'</p></details></section>'
    const g=active[numbers.findIndex(n=>'court'+n===s.key)]
    const drill=d.drills.find(x=>x.id===g.drill)
    return '<section class="courtStation"><small>'+s.label+'</small>'+drillGuide(drill)+drillPicker(g)+'<div>'+g.players.map(p=>playerButton(d,p,drill)).join('')+'</div></section>'
   }).join('')
  host.closest('dialog').scrollTop=0
 }
 host.onchange=e=>{
  const {name,value}=e.target
  if(name.startsWith('drill')){
   const g=active.find((g,i)=>'drill'+g.court===name&&saved.owners.get('court'+numbers[i])===current.id)
   if(!g||saved.target||!d.drills.some(x=>x.id===value&&x.players<=g.players.length))return
   saved.drillOverrides??=new Map()
   saved.drillOverrides.set(round.start+'-'+g.court,value)
   g.drill=value
   refresh()
   stations()
   host.querySelector('[name='+name+']').focus()
   return
  }
  if(name==='staffView'){current=team.find(c=>!c.open&&c.id===value)??current;draw();return}
  if(!slots.some(s=>s.key===name)||value&&!Object.hasOwn(values,value))return
  saved.owners.set(name,value)
  draw()
  host.querySelector('details').open=true
  host.querySelector('[name='+name+']').focus({preventScroll:true})
 }
 host.onclick=e=>{
  if(e.target.closest('[data-staff-open]'))return stations()
  if(e.target.closest('[data-staff-back]'))return draw()
  const b=e.target.closest('.courtPlayer')
  if(!b)return
  const group=active.find((g,i)=>saved.owners.get('court'+numbers[i])===current.id&&g.players.some(p=>p.id===b.dataset.player))
  if(!group)return
  evaluatePlayer(d,group.players.find(p=>p.id===b.dataset.player),d.drills.find(x=>x.id===group.drill),()=>{stations();refresh()})
 }
 draw()
}
