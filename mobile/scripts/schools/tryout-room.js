import {coachOnly,panel,select,squadLabels,squadsFor,setSquads} from './program-shell.js'
import {tryoutScores} from './tryout-scores.mjs'
import {esc} from './ui.js'

const ballots=new Map(),placements=new Map()
const levels=['Developing','Building','Consistent','Match ready']
export function tryoutRoom(d,reserves,release,refresh){
 if(!coachOnly(d))return
 const roster=[...d.roster,...reserves],staff=d.coaches.slice(0,2),skills=d.tryouts.skills
 const host=panel('Tryout Day')
 host.classList.add('academy','tryoutRoom')
 if(staff.length!==2){host.textContent='Assign a second coach before scoring.';return}
 let person=0,staffIndex=0,mode='score',message=''
 const find=q=>host.querySelector(q)
 const scores=()=>tryoutScores(roster,skills,staff,ballots)
 const currentGroups=()=>squadsFor(d,reserves)
 const groupOf=id=>currentGroups().findIndex(list=>list.some(p=>p.id===id))
 const number=n=>'#'+String(n).padStart(3,'0')
 const options=Object.fromEntries(roster.map((_,i)=>[i,number(i+1)]))
 function rowMarkup(row){
  const {number:n,player,ready,review,votes,rank,average}=row
  const comparisons=ready?skills.map((skill,j)=>'<div><span>'+esc(skill)+'</span><b>'+votes[0][j]+' / '+votes[1][j]+'</b></div>').join(''):''
  return '<details class="trialRow"><summary><span>'+number(n)+' · '+esc(player.display)+'</span><b>'+(ready?'Rank '+rank+' · '+average.toFixed(2):row.completed+' of 2 rated')+'</b>'+
    (review.length?'<small>Compare · '+review.length+' gaps</small>':'')+'</summary>'+
   (ready?'<p>'+staff.map(c=>esc(c.display)).join(' / ')+'</p><div class="comparisons">'+comparisons+'</div>'+
    (review.length?'<p>Two or more levels apart · '+esc(review.join(', '))+'</p>':'')+
    select('place'+n,'Provisional squad',{'':'Keep '+squadLabels[groupOf(player.id)],...squadLabels},placements.get(player.id)??''):'<p>Complete both evaluations for a provisional ranking.</p>')+
   '<button type="button" data-trial-edit="'+(n-1)+'">Open evaluation</button></details>'
 }
 function render(){
  const rows=scores(),m=roster[person],r=rows.find(x=>x.player===m)
  const ready=rows.filter(x=>x.ready)
  const assignments=ready.filter(t=>placements.has(t.player.id)&&placements.get(t.player.id)!==groupOf(t.player.id))
  const moves=assignments.map(t=>t.player)
  const count=rows.filter(t=>skills.every((_,i)=>t.votes[staffIndex][i])).length
  host.innerHTML='<div class="campHero"><small>Coach only · '+roster.length+' players</small><h2>Tryout Day</h2><p>'+ready.length+' complete · '+ready.filter(x=>x.review.length).length+' to compare</p></div>'+
    '<div class="campGrid">'+['score','review'].map((k,i)=>'<button type="button" data-mode="'+k+'" aria-pressed="'+(mode===k)+'">'+['Score players','Rank & place'][i]+'</button>').join('')+'</div>'+
    '<output role="status">'+esc(message)+'</output><div class="trialBody"></div>'
  message=''
  const body=find('.trialBody')
  if(mode==='confirm'){
   const n=release(moves,false)
   body.innerHTML='<h3>Review squad changes</h3>'+assignments.map(t=>'<p>'+esc(t.player.display)+' · '+squadLabels[groupOf(t.player.id)]+' → '+squadLabels[placements.get(t.player.id)]+'</p>').join('')+
    '<p>'+n+' saved lineup spots will open. No messages are sent.</p><button type="button" class="campGo" data-place>Apply '+moves.length+(moves.length===1?' move':' moves')+'</button><button type="button" data-mode="review">Back to review</button>'
   find('[data-place]').onclick=()=>{
    const groups=currentGroups().map((g,i)=>g.filter(p=>!moves.includes(p)).concat(moves.filter(p=>placements.get(p.id)===i)))
    release(moves,true)
    setSquads(groups)
    placements.clear()
    refresh()
    message='Updated '+moves.length+' player'+(moves.length===1?'':'s')+'. Review your next lineup.'
    mode='review'
    render()
   }
  }else if(mode==='review'){
   body.innerHTML='<p>Average of two complete evaluations. Ties share a rank. You decide each placement.</p>'+
    '<button class="campGo" type="button" data-mode="confirm" '+(moves.length?'':'disabled')+'>Review changes · '+moves.length+'</button>'+
    '<input type="search" aria-label="Find tryout player" placeholder="Number or name"><div class="trialList"></div>'
   const show=term=>{
    const results=rows.filter(t=>(number(t.number)+' '+t.player.display).toLowerCase().includes(term))
    find('.trialList').innerHTML=results.map(rowMarkup).join('')||'<p>No matching players.</p>'
   }
   find('input').oninput=e=>show(e.target.value.trim().toLowerCase())
   show('')
  }else{
   body.innerHTML='<div class="campGrid">'+select('evaluator','Preview scorer',staff.map(c=>c.display),staffIndex)+select('candidate','Tryout number',options,person)+'</div>'+
    '<div class="bib"><strong>'+number(person+1)+'</strong><div><b>'+esc(m.display)+'</b><p>'+count+' of '+roster.length+' scored by '+esc(staff[staffIndex].display)+'</p></div></div>'+
    '<p>1 Developing · 2 Building · 3 Consistent · 4 Match ready</p>'+
    skills.map((skill,i)=>'<div class="scoreSkill" role="group" aria-label="'+esc(skill)+'"><span>'+esc(skill)+'</span>'+levels.map((label,j)=>
     '<button type="button" data-skill="'+i+'" data-level="'+(j+1)+'" aria-label="'+esc(skill)+' · '+label+'" aria-pressed="'+(r.votes[staffIndex][i]===j+1)+'">'+(j+1)+'</button>').join('')+'</div>').join('')+
    '<button type="button" data-next-trial class="campGo">Next unrated player ›</button>'
  }
 }
 host.onchange=e=>{
  const {name,value}=e.target
  if(name==='evaluator')staffIndex=+value
  if(name==='candidate')person=+value
  if(name.startsWith('place')){
   const player=roster[+name.slice(5)-1]
   if(!player||!scores().some(x=>x.ready&&x.player===player))return
   if(value===''||groupOf(player.id)===+value)placements.delete(player.id)
   else placements.set(player.id,+value)
   const button=find('[data-mode=confirm]')
   button.textContent='Review changes · '+placements.size
   button.disabled=!placements.size
   return
  }
  render()
 }
 host.onclick=e=>{
  const button=e.target.closest('button')
  if(!button||button.hasAttribute('data-place'))return
  const {mode:tab,skill,level,trialEdit}=button.dataset
  if(tab)mode=tab
  if(trialEdit!=null){person=+trialEdit;mode='score'}
  const staffId=staff[staffIndex].id
  if(skill!=null){
   const id=roster[person].id
   if(!ballots.has(staffId))ballots.set(staffId,new Map())
   const rows=ballots.get(staffId),values=rows.get(id)??[]
   if(values[+skill]!==+level)placements.delete(id)
   values[+skill]=+level
   rows.set(id,values)
   render()
   find('[data-skill="'+skill+'"][data-level="'+level+'"]').focus({preventScroll:true})
   return
  }
  if(button.hasAttribute('data-next-trial')){
   const i=roster.map((_,j)=>(person+j+1)%roster.length).find(j=>!skills.every((_,k)=>ballots.get(staffId)?.get(roster[j].id)?.[k]))
   if(i==null)message='All scored. Switch coaches or open Rank & place.'
   else if(i===person)message='Finish the remaining skills for this player.'
   else person=i
  }
  render()
  host.closest('dialog').scrollTop=0
 }
 render()
}
