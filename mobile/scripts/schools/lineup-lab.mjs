import {buildLineup,capacity,lines} from './smart-lineup.mjs'
import {seasonStats,recordLabel} from './season-stats.mjs'

export const tactics={pairs:'Doubles first',minutes:'Fewer appearances',rank:'Singles first'}
export function compareLineups(d,event,rules,current,missing='',strategy='pairs'){
 if(!d.supervised||d.me.role!=='coach'||event.kind!=='Dual'||event.cancelled||event.dual?.final||
  !Object.hasOwn(tactics,strategy)||current.length!==capacity(rules))return null
 const eligible=d.roster.filter(m=>event.answers.some(a=>a.actor===m.id&&a.answer==='Going'))
 const absent=eligible.find(m=>m.id===missing)
 const pool=eligible.filter(m=>m!==absent)
 const blank=Array(current.length).fill('')
 const a=buildLineup(d,event,current.slice(),false,rules)
 const b=buildLineup(d,{...event,answers:event.answers.filter(a=>a.actor!==absent?.id)},blank,strategy==='pairs',rules,strategy==='minutes')
 const describe=slots=>{
  const ids=new Set(slots.filter(Boolean))
  const rows=lines(slots,rules).map(row=>{
   const complete=row.players.every(Boolean)
   const pair=row.format==='Doubles'
   const history=pair&&complete?d.events.filter(e=>!e.cancelled&&e.starts<event.starts&&e.dual?.final)
    .flatMap(e=>e.dual.lines.filter(l=>l.format==='Doubles'&&row.players.every(id=>l.players.includes(id))&&['Won','Lost'].includes(l.result))):[]
   const stats=complete&&!pair?seasonStats(d,row.players[0],event.starts):null
   const evidence=!complete?'Open spot':pair?(history.length?
    recordLabel({won:history.filter(l=>l.result==='Won').length,played:history.length})+' together':'New pairing'):
    stats.singles.played?recordLabel(stats.singles)+' singles':'No singles yet'
   return {...row,evidence,names:row.players.map(id=>eligible.find(p=>p.id===id)?.display||'Open')}
  })
  return {slots,rows,open:slots.filter(x=>!x).length,players:ids.size,
   workload:[...ids].reduce((n,id)=>n+seasonStats(d,id,event.starts).all.played,0)}
 }
 const left=describe(a),right=describe(b)
 return {a:left,b:right,eligible,absent,remaining:pool.length,
  changed:left.rows.filter((row,i)=>row.players.slice().sort().join('|')!==right.rows[i].players.slice().sort().join('|')).length}
}
