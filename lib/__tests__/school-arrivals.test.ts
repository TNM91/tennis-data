import {expect,it} from 'vitest'
import {arrivalCourts,arrivalView,type Arrival} from '../school-arrivals'
import {schoolRequest} from '../school-dashboard'
import type {Line,Matches} from '../school-match'

const id=(i:number)=>i.toString(16).padStart(8,'0')+'-0123-4123-9123-123456789012'
const lines:Line[]=Array.from({length:10},(_,i)=>({id:id(i),court:i+1,doubles:i===0,player:id(i+10),
 partner:i===0?id(20):null,games:'',mode:'one',squad:'varsity'}))
const row:Arrival={line:id(0),seat:'player',mark:id(41),status:'here'}
it('accepts a fixed status and one current token only, without notes, times or location',()=>{
 const input={action:'school',scope:id(1),post:id(2),intent:'arrival',line:row.line,mark:row.mark,status:'pending'}
 for(const status of ['here','late','out','pending'])expect(schoolRequest({...input,status})).toEqual({...input,status})
 for(const invalid of [{mark:null},{line:'3'},{status:'__proto__'},{status:'on my way'},{note:'abc'},{latitude:11},{seat:'player'}])
   expect(schoolRequest({...input,...invalid})).toBeNull()
})
it('shows courts needing cover first and counts both seats before calling a doubles court ready',()=>{
 const rows=lines.map<Arrival>((l,i)=>({...row,line:l.id,status:i===9?'out':i===6?'late':i===5?'pending':'here'}))
 const courts=arrivalCourts(lines,rows)
 expect(courts.slice(0,4).map(c=>c.line.court)).toEqual([10,7,1,6])
 expect(courts.filter(c=>c.status==='here')).toHaveLength(6)
 expect(arrivalCourts(lines,[...rows,{...row,seat:'partner'}]).filter(c=>c.status==='here')).toHaveLength(7)
})
it('strips extra fields and rejects stale, mismatched or cross-family records',()=>{
 const match={shared:true,detail:{lines,editable:true,closed:false}} as Matches
 const own:Arrival={...row,seat:'self'}
 expect(arrivalView([Object.assign({email:'private'},own)],'guardian',match)).toEqual([own])
 expect(()=>arrivalView([own],'athlete',match)).toThrow()
 expect(()=>arrivalView([row],'guardian',match)).toThrow()
 expect(()=>arrivalView([own],'guardian',{...match,shared:false})).toThrow()
 expect(()=>arrivalView([own,own],'guardian',match)).toThrow()
 expect(()=>arrivalView([row,row],'staff',match)).toThrow()
 expect(()=>arrivalView([{...row,seat:'partner',line:id(1)}],'staff',match)).toThrow()
 expect(()=>arrivalView([own],'guardian',{...match,detail:{...match.detail!,closed:true}})).toThrow()
 expect(()=>arrivalView([row],'staff',{...match,detail:{...match.detail!,lines:[{...lines[0],games:'1'}]}})).toThrow()
})
