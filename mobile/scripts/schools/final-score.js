import {esc} from './ui.js'
import {action,panel,squadLabels} from './program-shell.js'
import {reportedScore,scoring,setWinner,tiebreakAt} from './dual-score.mjs'

const games=sets=>sets.map(set=>set.join('–')).join('  ')
const teams=['Us','Them']

export function finalScorePanel(line,mode,restore,apply){
 const host=panel('Final score')
 const dialog=host.closest('dialog')
 const limit=tiebreakAt(mode),best=mode==='best'
 const size=best?3:1
 const sets=Array.from({length:size},(_,i)=>{
  const score=line.score?.sets[i]
  return setWinner(score,limit)==null?[null,null]:[...score]
 })
 let active=Math.max(0,sets.flat().indexOf(null))
 const initial=reportedScore(sets.slice(0,line.score?.sets.length??0),mode)
 const old=line.result==='Pending'?line.history.length?'Live · '+line.games:'':line.result+(line.games?' · '+line.games:'')
 const rows=teams.map((team,side)=>'<span>'+team+'</span>'+sets.map((_,i)=>'<button type="button" data-cell="'+(i*2+side)+'"></button>').join('')).join('')
 host.classList.add('scoreEntry')
 host.innerHTML='<section class="scoreEntryHeader"><small>'+squadLabels[line.side]+' · '+line.title+'</small><h2>'+line.names+'</h2><p>'+scoring[mode]+(old?' · '+esc(old):'')+'</p></section>'+
  '<div class="setMatrix'+(best?'':' singleSet')+'"><span></span>'+sets.map((_,i)=>'<small>Set '+(i+1)+'</small>').join('')+rows+'</div>'+
  '<output role="status" aria-live="polite"></output>'+
  '<div role="group" aria-label="Games in set" class="gamePad'+(limit===8?' proSet':'')+'">'+Array.from({length:limit+2},(_,n)=>'<button type="button" data-games="'+n+'">'+n+'</button>').join('')+'</div>'+
  '<div class="scoreActions">'+action('clearSet','Clear set')+action('save','Save final')+'</div>'+
  (restore?'<details class="restoreFinal"><summary>Undo final score</summary><p>'+esc(restore)+'</p>'+action('restoreScore','Restore previous score')+'</details>':'')
 const cells=[...host.querySelectorAll('[data-cell]')]
 const save=host.querySelector('[data-program=save]')
 const status=host.querySelector('output')
 const split=()=>best&&setWinner(sets[0],limit)!=null&&setWinner(sets[1],limit)!=null&&setWinner(sets[0],limit)!==setWinner(sets[1],limit)
 const length=()=>best?split()?3:2:1
 function draw(){
  const count=length()
  if(count<3&&best)sets[2]=[null,null]
  if(active>=count*2)active=0
  for(const cell of cells){
   const index=+cell.dataset.cell,i=Math.floor(index/2),side=index%2
   const value=sets[i][side]
   cell.disabled=i>=count
   cell.textContent=value??'–'
   cell.setAttribute('aria-pressed',String(active===index))
   cell.setAttribute('aria-label',teams[side]+', set '+(i+1)+', '+(value??'empty'))
   cell.classList.toggle('wonSet',setWinner(sets[i],limit)===side)
  }
  const current=sets.slice(0,count)
  const final=reportedScore(current,mode)
  const bad=current.findIndex(s=>!s.includes(null)&&setWinner(s,limit)==null)
  save.disabled=!final||!!initial&&games(final.sets)===games(initial.sets)
  status.className=bad>=0?'invalidSet':final?'scoreReady':''
  if(bad>=0)status.textContent='Set '+(bad+1)+' is unfinished or invalid. Finish at '+limit+' by two or more, '+(limit+1)+'–'+(limit-1)+' or '+(limit+1)+'–'+limit+'.'
  else if(final)status.textContent=(final.result==='Won'?'We win':'They win')+' · '+games(final.sets)
  else status.textContent='Set '+(Math.floor(active/2)+1)+' · Enter games for '+teams[active%2].toLowerCase()
 }
 function enter(n){
  const i=Math.floor(active/2)
  sets[i][active%2]=n
  if(active%2===0)active++
  else if(setWinner(sets[i],limit)==null)active=i*2
  else if(i+1<length())active=(i+1)*2
  else active=i*2
  draw()
 }
 host.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  if(/^[0-9]$/.test(e.key)&&Number(e.key)<=limit+1){
   e.preventDefault()
   enter(Number(e.key))
  }
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  if(b.hasAttribute('data-cell')){active=+b.dataset.cell;draw();return}
  if(b.hasAttribute('data-games'))return enter(+b.dataset.games)
  if(b.dataset.program==='clearSet'){
   active-=active%2
   sets[active/2]=[null,null]
   draw()
   return
  }
  if(b.dataset.program==='restoreScore'&&restore){dialog.close();apply(null)}
  if(b===save){
   const score=reportedScore(sets.slice(0,length()),mode)
   if(!score)return
   dialog.close()
   apply(score)
  }
 }
 draw()
}
