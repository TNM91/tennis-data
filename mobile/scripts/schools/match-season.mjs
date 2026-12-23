import {dualTotal} from './dual-score.mjs'

// Rebuild from the original fixture and current finals. Never increment stored totals on redraw.
const finals=new Map()
const key=(e,side)=>JSON.stringify([e.id,e.rev,side])
export function syncFinal(event,side,lines){
 const id=key(event,side)
 if(event.cancelled||!lines.length||lines.some(l=>!['Won','Lost'].includes(l.result))){
  return finals.delete(id)
 }
 const snapshot=lines.map(({format,players,result,number,games})=>({format,players:[...players],result,number,...(games?{games}:{})}))
 if(JSON.stringify(finals.get(id))===JSON.stringify(snapshot))return false
 finals.set(id,snapshot)
 return true
}

export function seasonView(d,side=0){
 const coach=d.me.role==='coach'&&d.supervised
 if(!coach&&(d.me.role!=='athlete'||side))return d
 const stats={won:0,lost:0,tied:0,for:0,against:0}
 const personal=Object.create(null),pairs=new Map()
 const events=d.events.map(e=>{
  if(e.kind!=='Dual'||e.cancelled)return e
  const updated=finals.get(key(e,side))
  const rows=updated??(!side&&e.dual?.final?e.dual.lines:null)
  if(!rows)return side?{...e,dual:null}:e
  const {won,lost}=updated?dualTotal(rows):e.dual
  stats[won>lost?'won':lost>won?'lost':'tied']++
  stats.for+=won
  stats.against+=lost
  const visible=coach?rows:rows.filter(l=>!l.players||l.players.includes(d.me.id))
  for(const line of visible){
   if(!['Won','Lost'].includes(line.result))continue
   for(const id of coach?line.players:[d.me.id]){
    personal[id]??={Singles:{Won:0,Lost:0},Doubles:{Won:0,Lost:0}}
    personal[id][line.format][line.result]++
   }
   if(coach&&line.format==='Doubles'){
    const ids=[...line.players].sort(),pairKey=JSON.stringify(ids)
    const pair=pairs.get(pairKey)??{ids,Won:0,Lost:0}
    pair[line.result]++
    pairs.set(pairKey,pair)
   }
  }
  const lines=coach?visible:visible.map(({format,number,result,games})=>({format,number,result,...(games?{games}:{})}))
  return {...e,dual:{...e.dual,lines,won,lost,total:won+lost,final:true}}
 })
 return {...d,events,matchDay:{...d.matchDay,stats,personal,pairs:[...pairs.values()]}}
}

export function practicePick(lines,people,preferSingles=false){
 if(!dualTotal(lines).final)return null
 const doubles=preferSingles?null:lines.find(l=>l.format==='Doubles'&&l.result==='Lost')
 const singles=lines.filter(l=>l.format==='Singles')
 const focus=doubles??singles.find(l=>l.result==='Lost')??singles[0]??lines[0]
 const ids=[...new Set([...focus.players,...lines.flatMap(l=>l.players)])]
 const players=ids.slice(0,doubles?3:2).map(id=>people.find(p=>p.id===id)).filter(Boolean)
 return {skill:doubles?'Doubles communication':'Pressure points',players,
  station:doubles?'switch-call-drill':'30-30-pressure-game',
  reason:doubles?'Keep the pair together and add a feeder for lob coverage.':
   focus.result==='Lost'?'Replay a singles loss from 30–30. Switch servers every two points.':'Practice closing out a lead from 30–30.'}
}
