import {it,expect} from 'vitest'
import {rotatePractice} from '../../mobile/src/practice-rotations'
function opener(...sizes:number[]){
 let i=0
 return sizes.map((size,n)=>({number:n+3,players:Array.from({length:size},()=>({id:String(++i),name:'Player '+i}))}))
}
it.each([[4],[4,4],[4,4,4],[2,2],[4,3],[3,2],[4,4,2]])('preserves each booking and gives everyone one place per round (%i)',(...sizes)=>{
 const first=opener(...sizes)
 const rounds=rotatePractice(first,6)
 expect(rounds).toHaveLength(6)
 expect(rounds[0]).toEqual(opener(...sizes))
 for(const round of rounds){
  expect(round.map(c=>[c.number,c.players.length])).toEqual(first.map(c=>[c.number,c.players.length]))
  expect(round.flatMap(c=>c.players.map(p=>p.id)).sort()).toEqual(first.flatMap(c=>c.players.map(p=>p.id)).sort())
 }
})
it.each([1,2,3])('avoids repeat doubles partners across three rounds on %i courts',n=>{
 const rounds=rotatePractice(opener(...Array(n).fill(4)),3)
 const partners=rounds.flatMap(r=>r.flatMap(c=>[0,2].map(i=>c.players.slice(i,i+2).map(p=>p.id).sort().join('/'))))
 expect(new Set(partners).size).toBe(partners.length)
})
it('varies singles opponents for all three rounds',()=>{
 const games=rotatePractice(opener(2,2),3).flatMap(r=>r.map(c=>c.players.map(p=>p.id).sort().join('/')))
 expect(new Set(games).size).toBe(6)
})
