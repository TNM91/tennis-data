import {expect,it} from 'vitest'
import {arrivalMarks,courtReadiness,practiceCover} from '../../mobile/src/practice-readiness'

it('orders absent, unmarked and fully present courts including a three-person rotation',()=>{
 const players=Array.from({length:9},(_,i)=>({id:String(i),name:'<Player '+i+'>'}))
 const marks=arrivalMarks(players.map(({id},i)=>({id,present:i===4?null:i!==7})),players.map(x=>x.id))
 const view=courtReadiness([0,3,5].map((start,i)=>({number:i+1,players:players.slice(start,[3,5,9][i])})),marks)
 expect(view.replace(/\s+/g,' ')).toMatch(/Court 3 .*3\/4 here.*Court 2 .*1\/2 here.*Court 1 .*3\/3 here.*All here/)
 expect(view).not.toContain('<Player')
})
it('rejects incomplete and duplicate marks instead of showing a false ready state',()=>{
 expect(()=>arrivalMarks([],['a'])).toThrow()
 expect(()=>arrivalMarks([{id:'a',present:true},{id:'a',present:null}],['a'])).toThrow()
})

const roster=['A','B','C','D','E','F','G'].map((name,i)=>({
 id:name,name,displayStatus:i<4?'in' as const:'waitlist' as const,confirmedAt:null,respondedAt:'2026-12-19T01:0'+i+':00Z'
}))
const courts=[{number:7,players:roster.slice(0,2)},{number:8,players:roster.slice(2,4)}]
const marks=()=>new Map<string,boolean|null>(roster.map(p=>[p.id,!['A','B','C'].includes(p.id)]))

it('prioritizes the stranded player and assigns each present reserve once in reply order',()=>{
 const view=practiceCover(courts,marks(),[...roster].reverse())
 expect(view).toContain('Court 8 &middot; E')
 expect(view).toContain('Court 7 &middot; F')
 expect(view).toContain('Court 7 &middot; G')
 expect(view.match(/role="listitem"/g)).toHaveLength(3)
})
it('skips absent reserves and stops at the first unknown arrival',()=>{
 const view=practiceCover(courts,marks().set('E',false).set('F',null),roster)
 expect(view).toContain('Check arrival first')
 expect(view).toContain('F is next on the waitlist.')
 expect(view).not.toContain('role="listitem"')
})
it('withholds suggestions for outdated rosters, missing attendance and unmarked players',()=>{
 expect(practiceCover(courts,marks(),roster.slice(1))).toContain('Sign-ups changed')
 const incomplete=marks()
 incomplete.delete('E')
 expect(practiceCover(courts,incomplete,roster)).toContain('Sign-ups changed')
 expect(practiceCover(courts,marks().set('A',true).set('B',null).set('C',true),roster)).toContain('No assigned')
 expect(practiceCover(courts,marks(),roster.slice(0,4))).toContain('No waitlisted')
})

it('keeps the last reserve off an empty court until a second reserve is present',()=>{
 const view=practiceCover(courts,marks().set('G',null),roster)
 expect(view).toContain('Court 8 &middot; E')
 expect(view).not.toContain('Court 7')
 expect(view).toContain('G is next')
 expect(view).toContain('1 of 3 spots')
})
it('finishes doubles before adding a third player to a rotation',()=>{
 const players=Array.from({length:9},(_,i)=>({...roster[0],id:String(i),name:String(i),displayStatus:i===8?'waitlist' as const:'in' as const}))
 const view=practiceCover([0,4].map(start=>({number:start+1,players:players.slice(start,start+4)})),
  new Map(players.map(p=>[p.id,!['0','1','4'].includes(p.id)])),players,new Map([['4','late']]))
 expect(view).toContain('Court 5 &middot; 8')
 expect(view).toContain('Complete doubles')
 expect(view).toContain('Temporary until')
})
it('rejects duplicate players and never marks a reserve as ready based on self-report alone',()=>{
 expect(practiceCover(courts,marks(),[...roster,roster[4]])).toContain('Sign-ups changed')
 expect(practiceCover(courts,marks().set('E',null),roster,new Map([['E','here']]))).toContain('0 of 3 spots')
})

it('offers only the first eligible replacement and holds a conflicting arrival for review',()=>{
 const view=practiceCover(courts,marks(),roster,new Map(),[])
 expect(view.match(/data-offer-cover/g)).toHaveLength(1)
 expect(view).toContain('Offer to E')
 expect(practiceCover(courts,marks(),roster,new Map([['C','here']]),[])).not.toContain('data-offer-cover')
 expect(practiceCover(courts,marks(),roster,new Map(),[{reserve:'E',absent:'C',court:8,status:'declined'}])).toContain('Offer to F')
})
