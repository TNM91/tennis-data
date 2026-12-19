import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {teamReplyLabels,type TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {PracticePair} from '../../lib/practice-season'
import type {seasonStats} from './team-season'
import {courtLabels} from './team-match-lineup'
import {html} from './html'

type History=Pick<ReturnType<typeof seasonStats>,'pairs'|'starts'>
export function comparePlans(saved:MatchLineupCourt[],working:MatchLineupCourt[],roster:TeamLineupPlayer[],
 name:(id:string)=>string,history:History|undefined,partial:boolean,failed:boolean,practice?:PracticePair[]){
 const choices=new Map(roster.map(p=>[p.id,p.choice]))
 const available=roster.filter(p=>p.choice==='in')
 const starts=(id:string)=>history?.starts.get(id)??0
 const minimum=Math.min(...available.map(p=>starts(p.id)))
 const least=available.filter(p=>starts(p.id)===minimum)
 const rotation=history?.starts.size&&least.length<available.length
 const plans=[saved,working].map(courts=>{
  const ids=courts.flatMap(c=>c.players)
  const selected=new Set(ids.filter(Boolean))
  const risk=(id:string)=>{
   if(!id)return 'Open'
   if(!choices.has(id))return 'Off roster'
   const reply=choices.get(id)
   return [reply?reply==='in'?'':teamReplyLabels[reply]:'Awaiting',ids.indexOf(id)!==ids.lastIndexOf(id)?'Duplicate':''].filter(Boolean).join(' · ')
  }
  const ready=ids.filter(id=>!risk(id)).length
  const coverage=least.filter(p=>selected.has(p.id)).length
  return {courts,labels:courtLabels(courts),risk,coverage,ready,total:ids.length}
 })
 const row=(title:string,values:string[],court=false)=>'<small>'+title+'</small>'+values.map(v=>
  (court?'<div class="lb-side">':'<div>')+v+'</div>').join('')
 const availability=row('Spots filled by players marked In',plans.map(p=>`<strong class="${p.ready===p.total?'lb-ready':'lb-warn'}">${p.ready} / ${p.total}</strong>`))
 const balance=rotation?row('Players with the fewest starts',plans.map(p=>`<strong>${p.coverage} / ${least.length}</strong> selected`)):''
 const note=failed?'Match history unavailable.':!history?'Loading match history…':!history.starts.size?'No recorded starts yet.':
  (partial?'Loaded matches only. ':'')+'Starts count scored courts, excluding defaults.'+(rotation?' The least-used available players have '+minimum+(minimum===1?' recorded start.':' recorded starts.'):'')
 const labels=[...new Set(plans.flatMap(p=>p.labels))]
 const rows=labels.map(label=>{
  const cells=plans.map(p=>p.courts[p.labels.indexOf(label)])
  const changed=JSON.stringify(cells[0])!==JSON.stringify(cells[1])
  return row(html(label)+(changed?' <em>Changed</em>':''),cells.map((court,i)=>{
   if(!court)return '—'
   const players=court.players.map(id=>{
    const warning=plans[i].risk(id)
    const count=history?.starts.size&&id&&choices.has(id)?`<span>${starts(id)} ${starts(id)===1?'start':'starts'}</span>`:''
    return `<div class="lb-compare-player">${id?html(name(id)):''}${warning?`<span class="lb-warn">${warning}</span>`:''}${count}</div>`
   }).join('')
   if(court.format!=='doubles'||!court.players.every(Boolean)||new Set(court.players).size!==2)return players
   const together=(pair:{ids:string[]})=>pair.ids.every(id=>court.players.includes(id))
   const match=history?.pairs.find(together),training=practice?.find(together)
   return players+(history?`<span class="lb-pair-line">${match?'Match · '+match.wins+'W '+(match.played-match.wins)+'L':'No match record'}</span>`:'')+
    (practice?`<span class="lb-pair-line">${training?'Practice · '+training.wins+'W '+training.losses+'L '+training.ties+'T':'No shared practice scores'}</span>`:'')
  }),true)
 }).join('')
 return availability+balance+rows+`<div class="lb-comparison-note">${note}${practice?' Practice covers 12 weeks.':''}</div>`
}
