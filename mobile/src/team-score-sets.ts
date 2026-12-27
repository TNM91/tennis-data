export type ScorePair=[string,string]

// A dash keeps an empty side in place while a set is being edited.
// Keep annotations and defaults in text mode so a mode switch never strips them.
export function scorePairs(score:string):ScorePair[]|null{
 const sets=score.trim().split(/[,\s]+/).filter(Boolean)
 if(sets.length>3)return null
 const pairs:ScorePair[]=[]
 for(const set of sets){
  const pair=/^(\d{0,2})[-–](\d{0,2})$/.exec(set)
  if(!pair)return null
  pairs.push([pair[1],pair[2]])
 }
 while(pairs.length<3)pairs.push(['',''])
 return pairs
}

export function scoreText(pairs:ScorePair[]){
 let length=pairs.length
 while(length&&pairs[length-1].every(game=>!game))length--
 return pairs.slice(0,length).map(pair=>pair.join('-')).join(', ')
}
