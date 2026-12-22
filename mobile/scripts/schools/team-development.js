import {teamDevelopment} from './team-development.mjs'
import {coachHistory,coachNotes} from './courtside.js'
import {esc} from './ui.js'
import {openDevelopment} from './player-development.js'
import {squadsFor} from './program-shell.js'

export function openTeamDevelopment(d,people,blocked,build){
 if(!d.supervised||d.me.role!=='coach')return
 const notes=[...coachHistory(d).flat(),...coachNotes(d).reverse()]
 const squads=[people,...squadsFor(d,people.slice(d.roster.length)).slice(0,2)]
 const labels=['All players','Varsity','JV']
 const reports=squads.map(rows=>teamDevelopment(rows,d.records,d.development.levels,notes))
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard teamDevelopment'
 dialog.setAttribute('aria-label','Team development')
 const names=rows=>esc(rows.map(p=>p.display).join(', '))
 function show(index){
  const {groups,unrated}=reports[index]
  dialog.innerHTML='<header><small>'+esc(d.season)+' · Coach</small><button type="button" data-close>Close</button></header>'+
   '<h2>Team development</h2><div class="squadCoverage">'+reports.slice(1).map(({rated,groups},i)=>
    '<section><small>'+labels[i+1]+'</small><strong>'+rated.length+' / '+squads[i+1].length+'</strong>evaluated<p>'+esc(groups.length?'Focus · '+groups[0].skill:rated.length?'No open needs':'No ratings yet')+'</p></section>').join('')+'</div>'+
   '<div class="squadSwitch">'+labels.map((label,i)=>'<button type="button" data-squad="'+i+'" aria-pressed="'+(i===index)+'">'+label+'</button>').join('')+'</div>'+
   '<button class="openPlayer" type="button" '+(!squads[index].length?'disabled':'')+'>Player goals &amp; progress →</button>'+
   '<p>Groups use each player’s latest skill ratings. Players who need more reps come first.</p>'+
   (blocked?'<p role="status">'+esc(blocked)+'</p>':'')+
   groups.map(({skill,players,station,urgent},i)=>{
    const drill=d.drills.find(x=>x.id===station)
    const count=players.length
    const needsPartner=Math.floor(count/Math.ceil(count/4))<Math.max(2,drill.players)
    return '<article><small>'+esc(skill)+' · '+count+(count===1?' player':' players')+'</small><h3>'+esc(drill.title)+'</h3>'+
     '<p>'+names(players)+'</p>'+(urgent.length?'<p>Needs reps · '+names(urgent)+'</p>':'')+
     (needsPartner?'<p>Choose practice partners before starting.</p>':'')+
     (blocked?'':'<button type="button" data-group="'+i+'">'+(needsPartner?'Choose partners':'Plan group practice')+'</button>')+'</article>'
   }).join('')+
   (!groups.length?'<p>'+(unrated.length===squads[index].length?'Rate players during practice to see suggested groups.':'No rated skills need extra reps.')+'</p>':'')+
   (unrated.length?'<details><summary>Still to evaluate · '+unrated.length+'</summary><p>'+names(unrated)+'</p></details>':'')
  dialog.scrollTop=0
  dialog.onclick=e=>{
   if(e.target.matches('.openPlayer'))return openDevelopment(d,squads[index][0].id,squads[index])
   const {squad,group,close}=e.target.dataset
   if(close!==undefined)dialog.close()
   if(squad!==undefined){show(+squad);dialog.querySelector('[aria-pressed=true]').focus({preventScroll:true})}
   if(group!==undefined&&!blocked){dialog.close();build(groups[+group])}
  }
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 show(0)
 dialog.showModal()
}
