import {compareLineups,tactics} from './lineup-lab.mjs'
import {esc} from './ui.js'
import {select} from './program-shell.js'

export function lineupLab(host,d,event,rules,current,apply,back){
 const compare=(id,strategy)=>compareLineups(d,event,rules,current,id,strategy)
 const ready=compare('','pairs')
 if(!ready)return
 const box=document.createElement('div')
 box.className='lineupLab'
 const find=s=>box.querySelector(s)
 box.innerHTML='<div class="labHeading"><small>Lineup simulator</small><h2>'+esc(event.title)+'</h2><p>'+ready.eligible.length+' available · Your draft stays private</p></div>'+
  select('missing','What if someone is out?',{'':'All available players',...Object.fromEntries(ready.eligible.map(p=>[p.id,p.display]))},'')+
  select('strategy','Plan B priority',tactics,'pairs')+
  '<div class="compareBody"></div><button type="button" data-return-draft>Back to lineup</button>'
 host.replaceChildren(box)
 host.closest('dialog').scrollTop=0
 function update(){
  const state=compare(find('[name=missing]').value,find('[name=strategy]').value)
  const {a,b,absent,changed}=state
  const title=(label,side)=>'<div><small>'+label+'</small><b>'+side.players+' player'+(side.players===1?'':'s')+'</b><span>'+side.open+' open · '+side.workload+' prior lines</span></div>'
  const cell=row=>'<div><b>'+row.names.map(esc).join('<br>')+'</b><span>'+esc(row.evidence)+'</span></div>'
  const pick=(key,choice)=>'<button type="button" data-use="'+key+'" '+(!choice.players||key==='A'&&absent?'disabled':'')+'>Use '+key+'</button>'
  find('.compareBody').innerHTML='<p role="status">'+(absent?esc(absent.display)+' sits out B. ':'')+
   (!state.remaining?'Set availability in the lineup first.':changed?changed+' changed '+(changed===1?'line':'lines')+'.':'Same court assignments.')+'</p>'+
   (b.open&&state.remaining>b.players?'<p>Plan B has '+(state.remaining-b.players)+' available off court. Review open pairs before saving.</p>':'')+
   '<div class="compareGrid">'+title('A · '+(current.some(Boolean)?'Draft + fill':'Singles first'),a)+title('B · Alternative',b)+'</div>'+
   a.rows.map((row,i)=>'<div class="compareLine"><small>'+row.format+' '+row.number+'</small><div class="compareGrid">'+cell(row)+cell(b.rows[i])+'</div></div>').join('')+
   '<p>Prior lines count completed singles and doubles appearances for the proposed players. Review any open spots before saving.</p>'+
   '<div class="compareGrid">'+pick('A',a)+pick('B',b)+'</div>'
  for(const button of box.querySelectorAll('[data-use]'))button.onclick=()=>apply((button.dataset.use==='A'?a:b).slots.slice())
 }
 find('[data-return-draft]').onclick=back
 box.onchange=update
 // Keep simulator actions separate from the underlying drag-and-drop board.
 box.onclick=e=>e.stopPropagation()
 update()
}
