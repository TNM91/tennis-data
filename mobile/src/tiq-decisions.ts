import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {OfficeDetail} from '../../lib/native-league-office-contract'
import type {TournamentMatch} from '../../lib/native-tournaments-contract'
import {html} from './html'

type Levels=Partial<Record<TiqSkillId,number>>
export function checkSkill(player:Levels,coach:Levels){
 const distance=(key:TiqSkillId)=>player[key]===undefined||coach[key]===undefined?0:
  Math.abs(player[key]!-coach[key]!)
 return tiqSkills.filter(s=>distance(s.id)>0).sort((a,b)=>distance(b.id)-distance(a.id))[0]
}
// Two wins and two losses of prior weight. Prefer repeated success over
// a single win, but do not let more starts alone determine the suggestion.
export const formWeight=(wins:number,played:number)=>(wins+2)/(played+4)

type Standing={name:string;wins:number;losses:number;ties:number}
const played=(r:Standing)=>r.wins+r.losses+r.ties
const weight=(r:Standing)=>formWeight(r.wins+r.ties/2,played(r))
const order=(a:Standing,b:Standing)=>weight(b)-weight(a)||played(b)-played(a)||a.name.localeCompare(b.name)
function record(r:Standing,title:string){
 return `<div class="tiq-line"><span>${title} · ${html(r.name)}</span><b>${r.wins}W ${r.losses}L${r.ties?' '+r.ties+'T':''}</b></div>`
}
// Organizer-only planning from this division. No cross-event name joins.
export function seedAdvice(matches:readonly TournamentMatch[]){
 const rows=new Map<string,Standing>(),seen=new Set<string>(),spellings=new Map<string,string>()
 const opponents=new Map<string,Set<string>>()
 for(const m of matches){
  if(!m.winner||m.ready===false||m.outcome||!m.score.trim()||/bye|walkover|retired|w\/?o\b|ret\b/i.test(m.score))continue
  if(!m.id||seen.has(m.id)||m.a===m.b||![m.a,m.b].includes(m.winner))return ''
  seen.add(m.id)
  for(const name of [m.a,m.b]){
   const key=name.trim().toLowerCase()
   if(!key||key==='bye'||spellings.has(key)&&spellings.get(key)!==name)return ''
   spellings.set(key,name)
   const row=rows.get(name)??{name,wins:0,losses:0,ties:0}
   if(name===m.winner)row.wins++
   else row.losses++
   rows.set(name,row)
   const met=opponents.get(name)??new Set<string>()
   met.add(name===m.a?m.b:m.a)
   opponents.set(name,met)
  }
 }
 const eligible=[...rows.values()].filter(r=>opponents.get(r.name)!.size>=2).sort(order)
 if(eligible.length<2)return ''
 return `<details class="tiq-advice"><summary>Next draw · Seed suggestions</summary>
  <p>Played scores in this division against at least two opponents. Smaller records count closer to even. Equal records share a spot.</p>
  ${eligible.map(r=>record(r,'Seed '+(1+eligible.findIndex(x=>weight(x)===weight(r)&&played(x)===played(r))))).join('')}
  <p>Review ties and draw rules before seeding. Your draw stays unchanged.</p></details>`
}
export function placementAdvice(d:OfficeDetail){
 if(d.moreResults||d.moreParticipants||d.league.testMode||!d.playerStandings&&!d.standingsAvailable)return ''
 const records:Standing[]=d.playerStandings?d.playerStandings.map(r=>({...r,ties:0})):
  d.standings.map(r=>({...r,name:r.teamName}))
 if(new Set(records.map(r=>r.name.trim().toLowerCase())).size!==records.length)return ''
 const review=records.filter(r=>played(r)>=4&&Math.abs(weight(r)-.5)>=.15&&
  new Set(d.results.flatMap(m=>m.a===r.name?[m.b]:m.b===r.name?[m.a]:[])).size>=3).sort(order)
 if(!review.length)return ''
 return `<details class="tiq-advice"><summary>Next season · Placement review</summary>
  <p>At least four results against three opponents. Smaller records count closer to even. Check matchups and availability before moving flights.</p>
  ${review.map(r=>record(r,weight(r)>.5?'Consider moving up':'Review fit')).join('')}
  <p>Planning only. No flight or standings changes.</p></details>`
}
export function schoolDevelopment(r:{sw:number;sl:number;dw:number;dl:number}){
 const singles=r.sw+r.sl,doubles=r.dw+r.dl
 if(Math.max(singles,doubles)<3)return ''
 const team=doubles>=3&&(singles<3||formWeight(r.dw,doubles)<formWeight(r.sw,singles))
 const sample=team?doubles:singles
 return `<div class="tiq-advice"><small>Development · School only</small>
  <strong>${team?'Doubles · First volley':'Singles · Rally depth'}</strong>
  <p>${sample} ${team?'doubles':'singles'} results. ${Math.min(singles,doubles)<3?'Build a baseline in this format.':'Try a check in the lower win-rate format, adjusted for match count.'}</p>
  <p>${team?'Call the middle, then aim the first volley deep.':'Alternate crosscourt rallies. Aim beyond the service line.'} Count successes out of 10 and repeat next week.</p></div>`
}
