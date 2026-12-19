import type {SupabaseClient} from '@supabase/supabase-js'
import {firstPartyBuild} from './build-scope'
import {starterResult,starterStorage} from './starter-tiq'
import {loadTiqAccount} from './tiq-account-data'
import type {PlayerPractice} from '../../lib/native-player-practice-contract'
import {html} from './html'

type Round=NonNullable<PlayerPractice['mine']['results']>[number]&{side?:string;partner?:string|null}
export function practiceRecord(rows:Round[]){
 let wins=0,losses=0,won=0,total=0
 for(const r of rows){
  if(r.won>r.lost)wins++
  if(r.won<r.lost)losses++
  won+=r.won;total+=r.won+r.lost
 }
 return {won,total,share:total?Math.round(100*won/total):0,record:wins+'W · '+losses+'L · '+(rows.length-wins-losses)+'T'}
}
const format=(r:Round)=>r.side==='Singles'?'Singles':r.side==='Team A'||r.side==='Team B'?'Doubles':''
export function scoredRounds(p:PlayerPractice):Round[]{
 if(!p.mine.live?.finished||p.status==='cancelled')return []
 return (p.mine.results||[]).map(r=>{
  const seat=p.mine.rounds?.[r.round-1]??(r.round===1?p.mine:undefined)
  return {...r,side:seat?.court===r.court?seat.side:undefined}
 })
}
export function suggestedDrill(rows:Round[]){
 const close=rows.some(r=>Math.abs(r.won-r.lost)<=1)
 const doubles=rows.filter(r=>format(r)==='Doubles').length>rows.length/2
 const [title,task]=close?['30-30 Pressure Game','Start each game at 30-all. Play four games and count how many you close out.']:
  doubles?['Serve Location Call','Call a target with your partner before each serve. Aim for six of ten together.']:
  ['Crosscourt Consistency','Rally crosscourt for ten shots. Reset after a miss and complete three rallies.']
 return {title,task,id:close?'30-30-pressure-game':doubles?'serve-location-call':'crosscourt-consistency'}
}
function nextDrill(rows:Round[]){
 const {title,task,id}=suggestedDrill(rows)
 return `<details class="tiq-next-drill"><summary>Next drill · ${title}</summary><p>${task}</p><button type="button" class="primary" data-recap-open="${id}">Open drill</button>
  <button type="button" class="secondary" data-recap-focus>Use my TiQ focus</button>
  <div role="status" data-recap-suggestion></div></details>`
}
export function personalRecap(rows:Round[],attended?:boolean){
 const {record,won,total,share}=practiceRecord(rows)
 const pairs=rows.filter(r=>r.partner&&format(r)==='Doubles')
 const partners=pairs.length>=2?`<details class="tiq-next-drill"><summary>Doubles · Games won together</summary>
  ${pairs.map(r=>`<div class="tiq-games"><span>R${r.round} · ${html(r.partner||'')}</span><b>${practiceRecord([r]).share}%</b></div>`).join('')}</details>`:''
 return `<section class="personal-recap tiq-form">
  <div class="tiq-form-label">Your practice recap</div>
  <div class="tiq-record-art">
  ${typeof attended==='boolean'?'<small>'+(attended?'Attended':'Marked absent')+'</small>':''}
  ${rows.length?'<div class="tiq-form-score">'+record+'</div>':''}
  </div>
  ${!rows.length?'<p>No scores recorded.</p>':`
   <div class="tiq-games"><span>${won} of ${total} games won</span><b>${share}%</b></div>
   <progress aria-label="Games won" value="${won}" max="${total}"></progress>
   ${rows.map(r=>`<div class="rotation-seat" data-outcome="${r.won>r.lost?'win':r.won===r.lost?'tie':'loss'}"><span>Round ${r.round} · Court ${r.court}${format(r)?'<small>'+format(r)+(r.partner?' · With '+html(r.partner):'')+'</small>':''}</span><strong>${r.won}–${r.lost}</strong></div>`).join('')}
   <p>Your games first · Practice only. TiQ stays the same.</p>
   ${partners}${nextDrill(rows)}`}
 </section>`
}
export function practiceHistory(items:PlayerPractice[]){
 const dates=items.filter(p=>p.status!=='cancelled').sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time))
 const marks=dates.filter(p=>typeof p.mine.attended==='boolean')
 const attended=marks.filter(p=>p.mine.attended).length
 const streak=marks.findIndex(p=>!p.mine.attended)
 const rounds=dates.flatMap(p=>scoredRounds(p).sort((a,b)=>b.round-a.round))
 const trends=['Singles','Doubles'].map(name=>{
  const sample=rounds.filter(r=>format(r)===name)
  if(!sample.length)return ''
  const recent=practiceRecord(sample.slice(0,5)),prior=practiceRecord(sample.slice(5,10))
  return `<div class="tiq-games"><b>${name}</b><span>${recent.share}% games won</span></div>
  <small>${Math.min(5,sample.length)} recent round${sample.length===1?'':'s'} · ${recent.record}${sample.length>=10?' · Previous five · '+prior.share+'%':''}</small>`
 }).join('')
 return {count:attended,markup:!marks.length&&!rounds.length?'':`<section class="tiq-form">
  <div class="tiq-form-label">Your team form</div>
  ${marks.length?`<div class="tiq-games"><b>${attended}/${marks.length} attended</b><span>${streak<0?marks.length:streak} in a row</span></div>
   <small>Captain-marked practices shown here · Unmarked dates skipped</small>`:''}
  ${trends|| (rounds.length?'<b>'+practiceRecord(rounds).record+'</b>':'')}
 </section>`}
}


export type RecapLaunch=(cardId:string,onClose:()=>void)=>void
export function bindRecapFocus(root:HTMLElement,client:SupabaseClient,owner:string,current:()=>boolean,launch:RecapLaunch){
 const button=root.querySelector<HTMLButtonElement>('[data-recap-focus]')
 const message=root.querySelector<HTMLElement>('[data-recap-suggestion]')
 const open=root.querySelector<HTMLButtonElement>('[data-recap-open]')
 if(!button||!message||!open)return
 const active=()=>current()&&message.isConnected&&button.isConnected
 open.onclick=()=>{
  if(!active()||open.disabled||!open.dataset.recapOpen)return
  open.focus({preventScroll:true})
  launch(open.dataset.recapOpen,()=>{if(active())open.focus({preventScroll:true})})
 }
 button.onclick=async()=>{
  if(!active()||button.disabled)return
  button.disabled=true;open.disabled=true
  message.textContent='Checking your assessment…'
  try{
   const account=firstPartyBuild?await loadTiqAccount(client,owner,active):null
   if(!active())return
   const saved=account?.head?.answers
   const answers=saved??(await starterStorage(owner).read()).history?.current.answers
   if(!active())return
   if(!answers){message.textContent='Complete your TiQ assessment in My Lab to get a personal drill.';return}
   const {focus}=starterResult(answers)
   const target='target' in focus?focus.target:{
    'singles-build':'Build a rally with five deep crosscourt balls before changing direction.',
    'singles-cover':'Split as your partner hits, then recover after each shot. Repeat ten times.',
    'doubles-coverage':'Split as your partner hits and aim five controlled volleys through the middle.',
    'doubles-patterns':'Call your first move with your partner and play five returns.'
   }[focus.id]
   message.innerHTML=`<p><b>${saved?'TiQ':'Device TiQ'} · ${html(focus.drill.title)}</b></p><p>${html(target)}</p>`
   open.dataset.recapOpen=focus.drill.id
   open.textContent='Open TiQ drill'
   message.after(open)
   button.hidden=true
   open.disabled=false
   open.focus({preventScroll:true})
  }catch{if(active())message.textContent='Unable to load your TiQ. Try again.'}
  finally{if(active()){button.disabled=false;open.disabled=false}}
 }
}
