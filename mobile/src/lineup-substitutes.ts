import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {PracticePair} from '../../lib/practice-season'
import type {TeamResults} from '../../lib/team-results-contract'
import {compareFit,coverOptions,type CoverPositions} from './team-day-insights'
import {availableLineupReserves} from './team-lineup-publication'
import {html} from './html'

export function substituteOptions(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],court:number,slot:number,
 history?:TeamResults,starts?:Map<string,number>,practice?:PracticePair[],positions?:CoverPositions){
 const players=courts[court]?.players
 const outgoing=players?.[slot]
 if(!outgoing||roster.some(p=>p.id===outgoing&&p.choice!=='out'))return []
 const other=players[1-slot]
 const partner=roster.some(p=>p.id===other&&p.choice==='in')?other:undefined
 const bench=availableLineupReserves(courts,roster)
 const options=coverOptions(history,players,bench,players.filter(id=>id!==partner),undefined,positions)
 return options.map(p=>{
  const training=partner?practice?.find(pair=>pair.ids.includes(p.id)&&pair.ids.includes(partner)):undefined
  return {...p,training,starts:starts?.size?starts.get(p.id)??0:null}
 }).sort((a,b)=>compareFit(a,b)||
  (b.training?.wins??0)-(a.training?.wins??0)||
  (a.starts??0)-(b.starts??0)||b.wins-a.wins||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
}

export function substituteList(options:ReturnType<typeof substituteOptions>,name:(id:string)=>string,
 history?:TeamResults,failed=false){
 if(!options.length)return '<p>No unassigned players marked In.</p>'
 const caption=failed?'Match history unavailable.':!history?'Checking team results…':
  history.more?'Recent results only.':''
 return `<p>Marked In · Unassigned${caption?' · '+caption:''}</p>`+options.map(p=>{
  const details=[
   p.position?'Listed for '+p.position:'',
   p.partner&&p.together?'With '+name(p.partner)+' · '+p.pairWins+'W '+(p.together-p.pairWins)+'L':'',
   p.training?'Practice with '+name(p.partner!)+' · '+p.training.wins+'W '+p.training.losses+'L '+p.training.ties+'T':'',
   p.format&&!p.together?(p.partner?'Doubles':'Matches')+' · '+p.wins+'W '+(p.format-p.wins)+'L':'',
   p.starts===null?'':p.starts+(p.starts===1?' recorded start':' recorded starts'),
  ].filter(Boolean)
  return `<button type="button" data-substitute="${html(p.id)}"><strong>${html(name(p.id))}</strong><b>Use</b>
   ${details.map(text=>'<span>'+html(text)+'</span>').join('')}</button>`
 }).join('')
}
