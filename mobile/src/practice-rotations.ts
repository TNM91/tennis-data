type Player={id:string;name:string}
export type PracticeCourt={number:number;players:Player[]}

// Preserve the reviewed opener and the booking sizes. Penalize repeated partners
// before repeated opponents, then favor varied groups and balanced doubles.
export function rotatePractice(first:PracticeCourt[],count:number,ratings=new Map<string,string>()){
 const rounds=[first]
 const people=first.flatMap(c=>c.players)
 const index=new Map(people.map((p,i)=>[p.id,i]))
 const n=people.length
 const pairs=new Uint8Array(n*n),opponents=new Uint8Array(n*n),groups=new Uint8Array(n*n)
 const rotations=new Uint8Array(n)
 const scores=people.map(p=>Number(ratings.get(p.id)?.replace(',','.')))
 const rated=scores.every(x=>x>=1&&x<=10)
 const ids=first.map(c=>c.players.map(p=>index.get(p.id)!))
 function cost(row:number[],record=false){
  let value=0
  for(let i=0;i<row.length;i++){
   const a=row[i]
   if(row.length===3){
    value+=rotations[a]*12
    if(record)rotations[a]++
   }
   for(let j=0;j<i;j++){
    const b=row[j],key=Math.min(a,b)*n+Math.max(a,b)
    const partners=row.length===4&&((i<2)===(j<2))
    const history=partners?pairs:opponents
    value+=(partners?120:12)*history[key]**2+groups[key]*2
    if(record){history[key]++;groups[key]++}
   }
  }
  if(rated&&row.length===4)value+=Math.min(10,Math.abs(scores[row[0]]+scores[row[1]]-scores[row[2]]-scores[row[3]]))
  return value
 }
 ids.forEach(row=>cost(row,true))
 let seed=17
 function random(max:number){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return Math.floor(seed/4294967296*max)
 }
 for(let r=1;r<count;r++){
  let best=ids,minimum=Infinity
  for(let trial=0;trial<(n<=20?32:5);trial++){
   const order=people.map((_,i)=>i)
   for(let i=n-1;i>0;i--){const j=random(i+1);[order[i],order[j]]=[order[j],order[i]]}
   let cursor=0
   const draft=ids.map(row=>row.map(()=>order[cursor++]))
   for(let k=0;k<n*12;k++){
    const a=draft[random(draft.length)],b=draft[random(draft.length)]
    const i=random(a.length),j=random(b.length)
    const before=cost(a)+(a===b?0:cost(b))
    const x=a[i];a[i]=b[j];b[j]=x
    if(cost(a)+(a===b?0:cost(b))>before){b[j]=a[i];a[i]=x}
   }
   const penalty=draft.reduce((sum,row)=>sum+cost(row),0)
   if(penalty<minimum){minimum=penalty;best=draft}
   if(!minimum)break
  }
  rounds.push(best.map((row,i)=>({number:first[i].number,players:row.map(id=>people[id])})))
  best.forEach(row=>cost(row,true))
 }
 return rounds
}

// Place the pair on the same side using swaps only. Preserve court numbers,
// capacity and existing partners when the pair is already together.
export function pairOpeningRound(first:PracticeCourt[],ids:string[]){
 if(ids.length!==2||ids[0]===ids[1])return null
 const all=first.flatMap(c=>c.players)
 if(new Set(all.map(p=>p.id)).size!==all.length||!ids.every(id=>all.some(p=>p.id===id)))return null
 const next=first.map(c=>({...c,players:[...c.players]}))
 const doubles=next.filter(c=>c.players.length===4)
 const court=doubles.find(c=>c.players.some(p=>ids.includes(p.id)))??doubles[0]
 if(!court)return null
 const anchor=court.players.findIndex(p=>ids.includes(p.id))
 const seat=anchor<0?0:anchor
 const order=anchor>=0&&court.players[seat].id===ids[1]?[ids[1],ids[0]]:ids
 for(const [i,target] of [seat,seat^1].entries()){
  const from=next.find(c=>c.players.some(p=>p.id===order[i]))!
  const index=from.players.findIndex(p=>p.id===order[i])
  const original=court.players[target]
  court.players[target]=from.players[index]
  from.players[index]=original
 }
 return {courts:next,number:court.number,side:seat<2?'A':'B'}
}
