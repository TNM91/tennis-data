// One entry per game. Replaying the short history also makes the last game reversible.
export const scoring={best:'Best of 3 sets',one:'One 6-game set',pro:'8-game pro set'}
export const tiebreakAt=mode=>mode==='pro'?8:6
export function courtScore(games,mode='best'){
 if(!Object.hasOwn(scoring,mode))throw Error('Invalid scoring')
 const need=mode==='best'?2:1,limit=tiebreakAt(mode)
 const sets=[[0,0]],wins=[0,0]
 for(const side of games){
  if((side!==0&&side!==1)||wins.includes(need))throw Error('Invalid game')
  const set=sets.at(-1)
  set[side]++
  if(set[side]===limit+1||(set[side]===limit&&set[1-side]<=limit-2)){
   wins[side]++
   if(wins[side]<need)sets.push([0,0])
  }
 }
 return {sets,wins,result:wins[0]===need?'Won':wins[1]===need?'Lost':'Pending'}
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
