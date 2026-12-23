import {esc,schoolTime} from './ui.js'
import {squadLabels} from './program-shell.js'
import {prepSymbol} from './match-prep.js'

const action=(key,title,check='')=>'<button type="button" data-center="'+key+'" data-check="'+check+'">'+esc(title)+'</button>'
const names=people=>esc(people.map(p=>p.display).join(' · '))
const plural=(n,word)=>n+' '+word+(n===1?'':'s')
const updateList=notices=>notices.map(n=>'<p><b>'+esc(n.title)+'</b><br>'+ (n.total-n.waiting.length)+' of '+n.total+' confirmed'+
 (n.waiting.length?'<br>Waiting · '+esc(n.waiting.join(' · ')):'')+'</p>').join('')

export function readinessView({event,prep,sides,roster,reviews,guardians,checks,left,next,busTimes}){
 const ready=checks.length-left
 const rosterLine=roster.map((n,i)=>n+' '+squadLabels[i]).join(' · ')
 const placements=reviews.length?plural(reviews.length,'placement')+' to review':'Placements reviewed'
 const shortages=(sides??[]).flatMap((s,i)=>s.size<s.minimum?[squadLabels[i]+' needs '+(s.minimum-s.size)+' more on the roster']:[])
 const rows={
  roster:['Squad placements','roster',shortages.join(' · ')||placements,
   '<p>'+rosterLine+'</p>'+(reviews.length?'<p>'+names(reviews.map(r=>r.player))+'</p>'+action('trials','Review placements'):'')+
   action('roster','Manage roster')]
 }
 if(event){
  const {pending,out,awaiting}=prep
  const check=id=>prep.checks.find(c=>c.id===id)
  const travel=check('travel'),courts=check('courts'),gear=check('gear')
  const familyUpdates=guardians.match.reduce((n,r)=>n+r.waiting.length,0)
  const summary=sides.flatMap((s,i)=>s.short?[squadLabels[i]+' · '+s.short+' short']:[]).join(' / ')||'Both squads covered'
  const line=sides.map((s,i)=>squadLabels[i]+' · '+(s.slots?s.open?s.open+' open':'filled':'Set format')).join(' / ')
  rows.players=['Player availability','replies',summary+(pending.length?' · '+plural(pending.length,'RSVP')+' due':''),
   sides.map((s,i)=>'<p><b>'+squadLabels[i]+'</b> · '+s.available+' available · '+s.minimum+' needed</p>').join('')+
   (pending.length?'<p>Awaiting RSVP · '+names(pending)+'</p>':'')+(out.length?'<p>Unavailable · '+names(out)+'</p>':'')+
   action('prep','Review player replies','replies')+action('lineup','Check JV availability','1')]
  rows.family=['Guardians & travel','travel',
   [busTimes?'Set bus times':'',awaiting.length?awaiting.length+' awaiting travel review':'',familyUpdates?familyUpdates+' unconfirmed':''].filter(Boolean).join(' · ')||travel.detail,
   '<p>'+esc(travel.detail)+'</p>'+(awaiting.length?'<p>Travel review due for '+esc(awaiting.join(' · '))+'.</p>':'')+
   updateList(guardians.match)+(busTimes?action('bus','Set bus times'):'')+action('prep','Review travel','travel')]
  rows.lineup=['Court lineups','courts',line,
   sides.map((s,i)=>action('lineup',squadLabels[i]+' lineup · '+(s.slots-s.open)+'/'+s.slots,String(i))).join('')]
  rows.kit=['Courts & equipment','gear',(courts.ready?courts.detail:'Court count needed')+' · '+gear.detail,
   action('prep',courts.ready?'Review courts':'Confirm courts','courts')+action('prep','Packing list','gear')]
 }
 const firstShort=sides?.findIndex(s=>s.short)
 const firstOpen=sides?.findIndex(s=>s.open||!s.slots)
 const primary={
  roster:reviews.length?action('trials','Review '+reviews[0].player.display):action('roster','Manage roster'),
  players:firstShort>=0?action('lineup','Check '+squadLabels[firstShort]+' availability',String(firstShort)):action('prep','Review player replies','replies'),
  family:busTimes?action('bus','Set bus times'):action('familyCheck','Review guardian replies'),
  lineup:firstOpen>=0?action('lineup','Build '+squadLabels[firstOpen]+' lineup',String(firstOpen)):'',
  kit:prep?.courts?action('prep','Check equipment','gear'):action('prep','Confirm courts','courts')
 }
 const meter=event?'<b class="prepResult">'+ready+' of '+checks.length+' ready</b><div class="prepMeter" aria-hidden="true">'+
  checks.map(c=>'<i class="'+(c.ready?'isReady':'')+'"></i>').join('')+'</div>':'<p>No upcoming dual. Review squad placements while you wait for the schedule.</p>'
 return '<div class="trialNav">'+action('seasonHome','‹ Season')+'<small>Coach only</small></div>'+
  '<div class="prepHero readinessHero"><small>Season readiness</small><h2>'+esc(event?.title??'Before the first match')+'</h2>'+
  (event?'<p>'+esc(schoolTime(event.starts))+'</p>':'')+meter+
  (primary[next]??(event?action('prep','Review match prep'):''))+'</div>'+
  '<div class="prepList readinessList">'+checks.map(({key,ready})=>{
   const [label,icon,detail,body]=rows[key]
   return '<details data-ready="'+key+'" class="'+(ready?'isReady':'')+'"><summary><i>'+prepSymbol(ready?'done':icon)+'</i>'+
    '<span><b>'+label+'</b><small>'+(ready?'Ready · ':'')+esc(detail)+'</small></span></summary><div class="prepBody">'+body+'</div></details>'
  }).join('')+'</div>'+
  (guardians.team.length?'<details class="generalReplies"><summary>Team announcements · '+guardians.team.reduce((n,r)=>n+r.waiting.length,0)+' pending</summary>'+
   '<p>These guardian replies are separate from match readiness.</p>'+updateList(guardians.team)+'</details>':'')+
  '<p class="trialNote">Fictional team · No reminders are sent. Reloading resets this demo.</p>'
}
