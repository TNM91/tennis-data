import {dualTotal} from './dual-score.mjs'
import {practicePick,seasonView} from './match-season.mjs'
import {returnSummary} from './travel-roll.mjs'

// The score is squad-specific. Travel belongs to the entire fixture, including
// non-playing riders. Only expose counts here, never an adult's identity or trip log.
function tripTotals(d,event){
 if(event.travel!=='School bus')return null
 const back=returnSummary(d,event)
 if(!back)return {unavailable:true}
 return {bus:back.bus,pickup:back.pickup,remaining:back.remaining,total:back.total,
  unverified:back.groups.find(g=>g.key==='unknown')?.total??0,review:back.reviewNeeded}
}

export function coachRecap(d,event,side,lines,reserves,arrived,preview=false){
 if(!d.supervised||d.me.role!=='coach'||!d.events.includes(event)||event.kind!=='Dual'||event.cancelled||
    ![0,1].includes(side)||(!preview&&!event.started))return null
 const courts=lines.filter(l=>l.side===side)
 const total=dualTotal(courts)
 if(!total.final)return null
 const people=[...d.roster,...reserves]
 const names=new Map(people.map(m=>[m.id,m.display]))
 const players=new Map()
 for(const line of courts){
  for(const id of new Set(line.players)){
   if(!players.has(id))players.set(id,{id,name:names.get(id)??'Player',lines:[],won:0,lost:0})
   const player=players.get(id)
   player.lines.push({line,partner:names.get(line.players.find(other=>other!==id))})
   if(line.result==='Won')player.won++
   else player.lost++
  }
 }
 const formats=['Singles','Doubles'].flatMap(format=>{
  const group=courts.filter(l=>l.format===format)
  return group.length?[{format,...dualTotal(group)}]:[]
 })
 const options=[practicePick(courts,people)]
 if(formats.filter(f=>f.lost).length===2)options.push(practicePick(courts,people,true))
 const priorities=options.flatMap(pick=>{
  const drill=d.drills.find(item=>item.id===pick.station)
  return drill&&pick.players.length?[{pick,drill}]:[]
 })
 const checked=[...players.keys()].filter(id=>arrived.has(id)).length
 return {side,preview,formats,total,checked,players:[...players.values()],priorities,
  season:preview?null:seasonView(d,side).matchDay.stats,trip:tripTotals(d,event)}
}
