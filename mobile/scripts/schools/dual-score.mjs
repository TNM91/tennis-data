// One entry per game. Replaying the short history also makes the last game reversible.
export function courtScore(games){
 const sets=[[0,0]],wins=[0,0]
 for(const side of games){
  if((side!==0&&side!==1)||wins.includes(2))throw Error('Invalid game')
  const set=sets.at(-1)
  set[side]++
  if(set[side]===7||(set[side]===6&&set[1-side]<=4)){
   wins[side]++
   if(wins[side]<2)sets.push([0,0])
  }
 }
 return {sets,wins,result:wins[0]===2?'Won':wins[1]===2?'Lost':'Pending'}
}

export function dualTotal(courts){
 const won=courts.filter(c=>c.result==='Won').length
 const lost=courts.filter(c=>c.result==='Lost').length
 const remaining=courts.length-won-lost
 const score=won+'–'+lost
 const final=!!courts.length&&!remaining
 const label=!courts.length?'No courts':final?(won===lost?'Draw':won>lost?'Win':'Loss'):
  won>lost+remaining?'Win secured':lost>won+remaining?'Opponent clinched':
  won===lost&&remaining===1?'Deciding court':remaining+' in play'
 return {won,lost,remaining,score,final,label}
}
