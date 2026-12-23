import {esc,schoolTime,signPaper} from './ui.js'
import {panel} from './program-shell.js'
import {travelClock} from './personal-week.mjs'
import {travelRoll} from './travel-roll.mjs'

export const sheetButton='<button type="button" data-trip-sheet>Trip sheet</button>'
const clock=stamp=>stamp?travelClock(stamp)+' CT':'Pending'
const codes={bus:'Bus',meet:'Venue',absent:'Out',pickup:'Pickup'}
const cell=row=>row?.checked?codes[row.mark.status]:''

// Only observed checks belong on paper. Do not print guardian identities,
// requests, private history or RSVP guesses, including on a filtered roster.
export function tripPages(d,event,coverageNote=''){
 const out=travelRoll(d,event,'departure'),back=travelRoll(d,event,'return')
 if(!out||!back)return
 const inbound=new Map(back.rows.map(r=>[r.child,r]))
 const added=out.rows.filter(r=>r.added).length
 const rows=out.rows.sort((a,b)=>Number(!!a.added)-Number(!!b.added)||a.name.localeCompare(b.name)).map(r=>{
  const returning=inbound.get(r.child)
  return '<tr><th scope="row">'+esc(r.name)+(r.added?' <span class="coachAdded">Coach added</span>':'')+'</th><td>'+cell(r)+'</td><td>'+
   (returning?cell(returning):'N/A')+'</td><td></td></tr>'
 })
 const perPage=8,pages=Math.ceil(rows.length/perPage)
 const printed=new Date().toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'})+' CT'
 const stop=(name,value)=>'<div><span>'+name+'</span><b>'+esc(value)+'</b></div>'
 const paper=i=>'<section class="tripPaper">'+
  '<div class="tripKicker"><b>Coach only · Demo</b><span>Trip sheet &nbsp; '+(i+1)+' / '+pages+'</span></div>'+
  '<h2>'+esc(event.title)+'</h2><p>'+esc(d.school)+' · '+(added?'Team travel':esc(d.me.squad))+'</p>'+
  '<p>'+esc(schoolTime(event.starts))+' · '+esc(event.venue)+'</p>'+
  '<div class="tripTimesPrint">'+stop('Leave school',clock(event.departure))+stop('Est. return',clock(event.returnAt))+stop('On roster',out.total)+'</div>'+
  (coverageNote?'<p class="tripCoverage">'+esc(coverageNote)+'</p>':'')+
  '<table aria-label="Travel checks"><thead><tr><th>Player</th><th>Depart</th><th>Return</th><th>Time / initials</th></tr></thead><tbody>'+
  rows.slice(i*perPage,(i+1)*perPage).join('')+'</tbody></table>'+
  '<p><b>Depart</b> · Bus, Venue (meeting there) or Out (absent)<br><b>Return</b> · Bus or Pickup after school sign-out</p>'+
  '<div class="tripTotals">'+(pages>1?'<b>Page totals</b>':'')+'<b>Bus out _____</b><b>Bus back _____</b><b>Staff __________</b></div>'+
  '<p>Check each player in person. Blanks need a check. Verify school approval, adult identity and sign-out before pickup. This sheet cannot authorize release.</p>'+
  '<footer>Keep with staff · Snapshot '+esc(printed)+'</footer></section>'
 return Array.from({length:pages},(_,i)=>paper(i)).join('')
}

export function openTripSheet(d,event){
 const pages=tripPages(d,event)
 if(!pages)return
 const host=panel('Trip sheet')
 host.innerHTML=(window.parent===window?'<button type="button" data-trip-print>Print / Save PDF</button>':
  '<p class="tripHint">Preview only. Print or save a PDF from the standalone demo.</p>')+
  '<div class="sheetStack">'+pages+'</div>'
 host.querySelectorAll('.tripPaper').forEach(signPaper)
 const print=host.querySelector('[data-trip-print]')
 if(print)print.onclick=()=>{
  host.closest('dialog').classList.add('printSheets')
  window.print()
 }
}
