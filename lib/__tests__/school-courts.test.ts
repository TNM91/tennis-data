import {expect,it} from 'vitest'
import {schoolRequest} from '../school-dashboard'
import {courtView,jerseyLabel,type CourtNotice} from '../school-courts'
import {rosterView,type Roster} from '../school-squads'
import type {Matches} from '../school-match'

const id=(n:number)=>n.toString(16).padStart(8,'0')+'-0123-4123-9123-123456789012'
const post=id(1),handle=id(2),ticket=id(3)
const base={action:'school',scope:id(0)}
const roster:Roster={locked:false,revision:0,members:[{handle,hint:'Al•••',eligibility:'both',jersey:0}]}
const match:Matches={shared:true,enabled:true,personal:{won:0,lost:0},consent:true,code:'00000002',recent:[],season:[],detail:null}
const alert:CourtNotice={post,ticket,state:'assigned',confirmed:false}
it('accepts only numeric squad numbers or removal and one opaque confirmation ticket',()=>{
 const change={...base,intent:'setJersey',revision:0,handle,jersey:0}
 for(const jersey of [null,0,999])expect(schoolRequest({...change,jersey})).toMatchObject({jersey})
 for(const jersey of [-1,1.2,1000,'17','Name'])expect(schoolRequest({...change,jersey})).toBeNull()
 expect(schoolRequest({...change,text:'note'})).toBeNull()
 const receipt={...base,intent:'confirmCourt',post,ticket}
 expect(schoolRequest(receipt)).toEqual(receipt)
 expect(schoolRequest({...receipt,handle})).toBeNull()
 expect(schoolRequest({...receipt,ticket:'wrong'})).toBeNull()
})
it('validates unique jersey numbers and keeps the handle available for disambiguation',()=>{
 expect(jerseyLabel(roster,handle)).toBe('#0 · 00000002')
 expect(jerseyLabel(roster,id(4))).toBe('00000004')
 const duplicate={...roster,members:[...roster.members,{...roster.members[0],handle:id(4)}]}
 expect(()=>rosterView(duplicate,true,match,true)).toThrow()
})
it('rejects mixed roles, revoked access, stale events and unknown seats, stripping extra fields',()=>{
 const posts=[{id:post,topic:'match',cancelled:false}]
 const payload={courtNotices:[{...alert,guardian:handle}],myJersey:12}
 expect(courtView(payload,false,match,null,posts)).toEqual({courtNotices:[alert],myJersey:12,courtReceipts:[]})
 expect(()=>courtView(payload,true,match,roster,posts)).toThrow()
 expect(()=>courtView(payload,false,{...match,shared:false},null,posts)).toThrow()
 expect(()=>courtView(payload,false,match,null,[{...posts[0],cancelled:true}])).toThrow()
 expect(()=>courtView({courtNotices:[alert,alert]},false,match,null,posts)).toThrow()
 expect(()=>courtView({courtReceipts:[{line:post,seat:'partner',confirmed:true}]},true,match,roster,posts)).toThrow()
})
