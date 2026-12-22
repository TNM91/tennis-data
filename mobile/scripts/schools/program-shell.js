import {esc} from './ui.js'

export const coachOnly=d=>d.supervised&&d.me.role==='coach'
export const squadLabels=['Varsity','JV','Alternates']
const moves=new Map()
export function setSquads(groups){
 groups.forEach((g,i)=>g.forEach(p=>moves.set(p.id,i)))
}
export function squadsFor(d,jv){
 const groups=squadLabels.map(()=>[])
 for(const [side,people] of [d.roster,jv].entries()){
  for(const m of people)groups[moves.get(m.id)??side].push(m)
 }
 return groups
}
export function panel(title){
 const el=document.createElement('dialog')
 el.className='practiceBoard programPanel'
 el.setAttribute('aria-label',title)
 el.innerHTML='<header><small>Schools · '+esc(title)+'</small><button type="button">Close</button></header><div class="programBody"></div>'
 el.querySelector('button').onclick=()=>el.close()
 el.onclose=()=>el.remove()
 document.body.append(el)
 el.showModal()
 return el.querySelector('.programBody')
}
export const action=(key,label,extra='')=>'<button type="button" data-program="'+key+'" '+extra+'>'+esc(label)+'</button>'
export const select=(key,label,options,current)=>'<label>'+esc(label)+'<select name="'+key+'">'+Object.entries(options).map(([value,text])=>
 '<option value="'+esc(value)+'" '+(String(current)===value?'selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>'
export const numbers=(max,min=0)=>Object.fromEntries(Array.from({length:max-min+1},(_,i)=>[min+i,min+i]))

export function rosterManager(d,jv,release,refresh){
 if(!coachOnly(d))return
 const host=panel('Roster')
 const picked=new Set()
 const all=[...d.roster,...jv]
 let filter=-1,groups
 host.innerHTML='<h2>Manage squads</h2><p>Moves apply to the next lineup and practice groups. Live courts, replies and past results stay intact.</p>'+
  '<div class="rosterFilters"></div><input type="search" placeholder="Find a player" aria-label="Find a player" autocomplete="off">'+
  '<div class="rosterMoves">'+select('destination','Move to',squadLabels,1)+action('move','Review move')+'</div>'+
  '<output aria-live="polite"></output><div class="movePreview"></div><div class="squadList"></div>'
 const find=s=>host.querySelector(s)
 function summary(){
  find('.movePreview').replaceChildren()
  find('output').textContent=picked.size+' selected'
  find('[data-program=move]').disabled=!changes().length
 }
 function changes(){
  const destination=+find('select').value
  return all.filter(m=>picked.has(m.id)&&!groups[destination].includes(m))
 }
 function draw(){
  groups=squadsFor(d,jv)
  const role=m=>groups.findIndex(g=>g.includes(m))
  find('.rosterFilters').innerHTML=['All',...squadLabels].map((name,i)=>action('filter',name+' · '+(i?groups[i-1].length:all.length),'data-filter="'+(i-1)+'" aria-pressed="'+(i-1===filter)+'"')).join('')
  const term=find('input').value.trim().toLowerCase()
  const visible=all.filter(m=>(filter<0||role(m)===filter)&&m.display.toLowerCase().includes(term))
  find('.squadList').innerHTML=visible.map(m=>'<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+(picked.has(m.id)?'checked':'')+'>'+esc(m.display)+'<b>'+squadLabels[role(m)]+'</b></label>').join('')||'<p>No players in this view.</p>'
  summary()
 }
 find('input').oninput=draw
 host.onchange=e=>{
  if(e.target.type==='checkbox'){
   if(e.target.checked)picked.add(e.target.value)
   else picked.delete(e.target.value)
  }
  summary()
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const destination=+find('select').value
  const people=changes()
  if(b.dataset.program==='filter'){filter=+b.dataset.filter;draw()}
  if(b.dataset.program==='move'&&people.length){
   const n=release(people,false)
   find('.movePreview').innerHTML='<section class="practiceFocus"><small>To '+squadLabels[destination]+'</small><p>'+esc(people.map(m=>m.display).join(', '))+'</p>'+
    (n?'<p>This opens '+n+' saved lineup spot'+(n>1?'s':'')+'.</p>':'')+action('confirm','Confirm move')+'</section>'
   find('[data-program=confirm]').focus()
  }
  if(b.dataset.program==='confirm'&&people.length){
   release(people,true)
   people.forEach(m=>moves.set(m.id,destination))
   picked.clear()
   filter=destination
   find('input').value=''
   draw()
   find('output').textContent=people.length+' moved to '+squadLabels[destination]
   refresh()
  }
 }
 draw()
}
