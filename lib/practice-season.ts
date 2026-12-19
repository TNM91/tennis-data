type Session={
 day:string
 players:{key:number;name:string;present:boolean|null}[]
 games:{a:number;b:number;seats:number[]}[]
}
const attendance=()=>({present:0,marked:0})
const record=()=>({wins:0,losses:0,ties:0,won:0,total:0})
const player=(name:string)=>({name,...attendance(),...record(),early:record(),late:record()})
function add(r:ReturnType<typeof record>,won:number,lost:number){
 r.won+=won
 r.total+=won+lost
 if(won===lost)r.ties++
 else if(won>lost)r.wins++
 else r.losses++
}
function aggregate({start,end,today,sessions}:{start:string;end:string;today:string;sessions:Session[]}){
 const halfway=(Date.parse(start)+Date.parse(end)+86400000)/2
 const people=new Map<number,ReturnType<typeof player>>()
 const months=new Map<string,ReturnType<typeof attendance>>()
 const pairs=new Map<string,ReturnType<typeof record>&{keys:number[]}>()
 let rounds=0
 const overall=attendance()
 for(const session of sessions){
  const month=session.day.slice(0,7)
  const marks=months.get(month)??attendance()
  const half=Date.parse(session.day)<halfway?'early':'late'
  for(const {key,name,present} of session.players){
   const row=people.get(key)??player(name)
   row.name=name
   people.set(key,row)
   if(present===null)continue
   for(const item of [row,marks,overall]){
    item.marked++
    if(present)item.present++
   }
   months.set(month,marks)
  }
  for(const {a,b,seats} of session.games){
   rounds++
   const size=seats.length/2
   for(const side of [0,1]){
    const keys=seats.slice(size*side,size*(side+1)).sort((x,y)=>x-y)
    const won=side?b:a,lost=side?a:b
    for(const key of keys){
     const row=people.get(key)!
     add(row,won,lost)
     add(row[half],won,lost)
    }
    if(size===2){
     const id=keys.join('-')
     const pair=pairs.get(id)??{keys,...record()}
     add(pair,won,lost)
     pairs.set(id,pair)
    }
   }
  }
 }
 return {start,end,today,count:sessions.length,rounds,...overall,
  months:Array.from(months,([month,m])=>({month,...m})),
  players:Array.from(people.values()).filter(p=>p.marked||p.total).sort((a,b)=>a.name.localeCompare(b.name)),
  pairs:Array.from(pairs.values(),({keys,...r})=>({...r,keys,name:keys.map(k=>people.get(k)!.name).join(' & '),played:r.wins+r.ties+r.losses}))
   .sort((a,b)=>b.played-a.played||a.name.localeCompare(b.name))}
}
type Source=Parameters<typeof aggregate>[0]
export function practiceSeason(source:Source){
 const {pairs,...rest}=aggregate(source)
 return {...rest,pairs:pairs.map(({name,played,wins,losses,ties,won,total})=>({name,played,wins,losses,ties,won,total}))}
}
// Positive keys are one-based positions in the requested roster. Never match on names.
export function practiceLineupPairs(source:Source,roster:string[]){
 return aggregate(source).pairs.flatMap(({keys,played,wins,losses,ties,won,total})=>{
  const ids=keys.map(k=>roster[k-1])
  return ids.every(Boolean)&&ids[0]!==ids[1]?[{ids,played,wins,losses,ties,won,total}]:[]
 })
}
export type PracticePair=ReturnType<typeof practiceLineupPairs>[number]
export type PracticeSeason=ReturnType<typeof practiceSeason>
