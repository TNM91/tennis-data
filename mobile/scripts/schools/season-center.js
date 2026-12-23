import {esc} from './ui.js'
import {coachOnly,panel,select,setSquads,squadLabels,squadsFor} from './program-shell.js'
import {currentLines,currentMatchShortcut} from './dual-day.js'
import {releasePicks,vacancies} from './squad-board.js'
import {seasonView} from './match-season.mjs'
import {goalFor} from './player-insights.mjs'
import {openDevelopment} from './player-development.js'
import {squadMedals} from './courtside.js'
import {placementPreview,seasonPriority,tryoutRows} from './season-center.mjs'

// Kept in the fictional workspace only. Compare against the actual squad on every visit.
const decisions=new Map()
const button=(key,label)=>'<button type="button" data-center="'+key+'">'+esc(label)+'</button>'
const count=(n,label)=>n+' '+label+(n===1?'':'s')
function record({won,lost,tied}){
 return won+lost+tied?won+'W · '+lost+'L'+(tied?' · '+tied+'T':''):'No results yet'
}
function item(key,title,detail,path){
 return '<button type="button" class="seasonItem" data-center="'+key+'">'+
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="'+path+'"/></svg>'+
  '<span><b>'+esc(title)+'</b><span>'+esc(detail)+'</span></span></button>'
}

export function seasonCenter(d,jv,live,away,section,refresh,icons){
 if(!coachOnly(d))return
 const host=panel('Season center'),dialog=host.closest('dialog')
 host.classList.add('seasonCenter')
 const people=[...d.roster,...jv]
 const groups=()=>squadsFor(d,jv)
 const rows=()=>tryoutRows(groups(),decisions)
 const focus=key=>host.querySelector('[data-center="'+key+'"]')?.focus({preventScroll:true})
 const queue=()=>people.filter(p=>goalFor(d,p.id)?.stage==='practiced')
 const stats=[d.matchDay.stats,seasonView({...d,roster:jv},1).matchDay.stats]
 function home(){
  const squads=groups(),tryouts=rows(),due=tryouts.filter(r=>!r.reviewed).length
  const open=away?[vacancies(away),vacancies(away,1)]:[]
  const ready=queue(),lines=currentLines(live)
  const next=seasonPriority({live,lines,shortcut:currentMatchShortcut(live),ready,open,due})
  const goals=people.filter(p=>goalFor(d,p.id))
  const medals=squadMedals(d).length
  const practice=section.querySelector('[data-board=builder]').textContent
  const fixture=open.some(Boolean)?open[0]+' varsity open · '+open[1]+' JV open':'Both squads filled'
  const trial=due?due+' of '+tryouts.length+' placements to review':'All placements reviewed'
  const growth=ready.length?ready.length+' ready for feedback':goals.length?count(goals.length,'player')+' with a goal':'Set a goal and assign a drill'
  host.innerHTML='<div class="seasonHero"><small>'+esc(d.season)+'</small><h2>'+esc(d.school)+'</h2>'+
   '<div class="seasonSplits">'+stats.map((s,i)=>'<div><span>'+squadLabels[i]+' · '+squads[i].length+'</span><b>'+record(s)+'</b></div>').join('')+'</div></div>'+
   '<button type="button" class="seasonLead" data-center="'+next.key+'"><small>'+(next.key==='live'?'Match Day':'Up next')+'</small><b>'+esc(next.key==='lineup'?away.title:next.title)+'</b>'+
   '<span>'+esc(next.detail)+'</span><strong>'+esc(next.action)+' ›</strong></button>'+
   '<div class="seasonList">'+
   item('overview','Program overview',section.querySelector('.programStatus').textContent,icons.lineup)+
   (tryouts.length?item('trials','Tryout Day',trial,icons.week):'')+
   item('roster','Manage roster',squads.map((g,i)=>g.length+' '+squadLabels[i]).join(' · '),icons.roster)+
   (away?item('lineup',away.title+' · Lineup',fixture,icons.lineup):'')+
   (lines.length&&next.key!=='live'?item('match','Match recap',live.title,icons.reps):'')+
   item('builder','Practice rotations',practice,icons.week)+
   item('teamDevelopment','Player development',growth,icons.teamDevelopment)+
   item('celebrate','Awards & season reports',medals?count(medals,'practice medal')+' earned':'Team report, players & certificates',icons.celebrate)+'</div>'+
   '<div class="planSettings">'+button('season','Season setup')+button('weekly','Weekly report')+'</div>'
 }
 function trials(message='',id){
  const list=rows(),done=list.filter(r=>r.reviewed).length
  const chosen=list.find(r=>r.id===id)??list.find(r=>!r.reviewed)??list[0]
  const {player,side}=chosen
  host.innerHTML='<div class="trialNav">'+button('home','‹ Season')+'<small>Tryout Day · '+done+'/'+list.length+'</small></div>'+
   '<div class="trialPicks">'+list.map((r,i)=>'<button type="button" aria-pressed="'+(r===chosen)+'" data-trial="'+i+'">'+esc(r.player.display)+'<span>'+(r.reviewed?'✓ '+squadLabels[r.side]:r.changed?'Recheck':'Review')+'</span></button>').join('')+'</div>'+
   (message?'<output role="status">'+esc(message)+'</output>':'')+
   '<div class="seasonHero trialHero"><small>Current · '+squadLabels[side]+'</small><h2>'+esc(player.display)+'</h2>'+
   '<div class="seasonSplits"><div><span>Serves in</span><b>'+chosen.serve+'/10</b></div><div><span>Deep returns</span><b>'+chosen.returns+'/10</b></div></div></div>'+
   '<p>'+esc(chosen.observation)+'</p>'+
   select('placement','Squad for upcoming play',squadLabels,side)+
   '<div class="placementImpact" aria-live="polite"></div>'+button('place','Confirm placement')+
   button('profile','View player & set a goal')+
   '<p class="trialNote">Coach only · Fictional evaluations. Live courts and earlier scores stay intact. No messages are sent.</p>'
  const input=host.querySelector('[name=placement]')
  const preview=()=>{
   const {moving,next}=placementPreview(groups(),player,+input.value)
   const n=moving?releasePicks([player],false):0
   host.querySelector('.placementImpact').innerHTML=next.map((g,i)=>g.length+' '+squadLabels[i]).join(' · ')+
    (n?'<b>'+count(n,'saved lineup spot')+' will reopen.</b>':'')
   const submit=host.querySelector('[data-center=place]')
   submit.disabled=chosen.reviewed&&!moving
   submit.textContent=submit.disabled?'Placement confirmed':(moving?'Move to ':'Keep on ')+squadLabels[+input.value]
  }
  input.onchange=preview
  preview()
  host.querySelector('[data-center=place]').onclick=()=>{
   const destination=+input.value
   const proposal=placementPreview(groups(),player,destination)
   if(!proposal)return
   if(proposal.moving){
    releasePicks([player],true)
    setSquads(proposal.next)
   }
   decisions.set(player.id,destination)
   refresh()
   const next=rows().find(r=>!r.reviewed)
   const message=player.display+' · '+squadLabels[destination]+' confirmed.'
   if(next)trials(message,next.id)
   else{
    home()
    const note=document.createElement('output')
    note.setAttribute('role','status')
    note.textContent=message+' All placements reviewed.'
    host.prepend(note)
    focus('trials')
   }
   dialog.scrollTop=0
  }
  host.querySelector('[data-center=profile]').onclick=()=>openDevelopment(d,player.id,people)
  dialog.scrollTop=0
  host.querySelector('[aria-pressed=true]').focus({preventScroll:true})
 }
 host.onclick=e=>{
  const target=e.target.closest('button')
  if(!target)return
  if(target.hasAttribute('data-trial'))return trials('',rows()[+target.dataset.trial].id)
  const key=target.dataset.center
  if(key==='home'){home();focus('trials');dialog.scrollTop=0;return}
  if(key==='trials')return trials()
  if(!key||key==='place'||key==='profile')return
  // Reuse the same controls as Home, including the exact deciding court and restart path.
  const opener=key==='live'?section.querySelector('[data-match-next]'):section.querySelector('[data-board="'+key+'"]')
  const scroll=dialog.scrollTop
  dialog.close()
  if(key==='review')openDevelopment(d,queue()[0].id,people)
  else opener?.click()
  const tool=document.querySelector('dialog[open]')
  tool?.addEventListener('close',()=>{
   // A handoff such as a practice draft or a family update takes precedence.
   if(document.querySelector('dialog[open]')||document.body.classList.contains('schoolPageOpen'))return
   const launch=document.querySelector('.coachPriorities [data-board=center]')
   if(!launch)return
   launch.click()
   const center=document.querySelector('dialog[open] .seasonCenter')
   if(!center)return
   const back=center.querySelector('[data-center="'+key+'"]')
   if(back){
    center.closest('dialog').scrollTop=scroll
    back.focus({preventScroll:true})
   }
  },{once:true})
 }
 home()
}
