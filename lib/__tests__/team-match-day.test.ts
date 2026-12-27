import {expect,it} from 'vitest'
import {clinchingCourt,dayAction,dayTotals,type MatchDay} from '../team-match-day'
import {courtCheckInHref,readCourtCheckInLink} from '../native-team-court-check-in'

const player='11111111-1111-4111-8111-111111111111'
const revision='22222222-2222-4222-8222-222222222222'
const lineupVersion='33333333-3333-4333-8333-333333333333'
it('limits score feedback to private choices and preserves older return requests',()=>{
 const correction={kind:'returnScore',court:2,expected:revision}
 expect(dayAction(correction)).toEqual(correction)
 for(const reason of ['winner','games','sets','tiebreak'])
  expect(dayAction({...correction,reason,player})).toEqual({...correction,reason})
 for(const reason of [null,{},['winner'],'','constructor','private text'])
  expect(dayAction({...correction,reason})).toBeNull()
 expect(dayAction({...correction,kind:'approve',reason:'games'})).toEqual({...correction,kind:'approve'})
})
it('separates live games from decisions and keeps client overrides out of player reports',()=>{
 const report={kind:'report',expected:null,prior:null,court:1,score:'4-6 4-6'}
 expect(dayAction({...report,won:true,player})).toEqual({...report,score:'4-6, 4-6',won:false})
 for(const score of ['3-2','W-DEFAULT','L-DEFAULT','<script>'])expect(dayAction({...report,score})).toBeNull()
 expect(dayAction({...report,kind:'games',score:'6-2 3-1'})).toMatchObject({score:'6-2, 3-1'})
 for(const score of ['7-2','7-7','4-1 2-0','6-2 6-4','6-4 6-1 0-1'])expect(dayAction({...report,kind:'games',score})).toBeNull()
 expect(dayAction({...report,kind:'approve',expected:revision})).toEqual({kind:'approve',court:1,expected:revision})
 expect(dayAction({...report,kind:'assign',number:1.5})).toBeNull()
 expect(dayAction({kind:'announce',expected:null,court:0,update:{reason:'time',time:'24:60'}})).toBeNull()
 expect(dayAction({kind:'announce',expected:null,court:0,update:{reason:'venue',venue:'a\nb'}})).toBeNull()
 const url=new URL(courtCheckInHref({teamName:'Aces',leagueName:'City',flight:'4.0'},player,{revision,lineupVersion,player})+'&live=1','https://tenaceiq.com')
 expect(readCourtCheckInLink(url)?.target.live).toBe(true)
 url.searchParams.append('cover','1')
 expect(readCourtCheckInLink(url)).toBeNull()
})
it('identifies the decisive approval and never infers one from the court order',()=>{
 const day:MatchDay={captain:true,draft:false,reserves:[],requests:[],
  progress:[1,2,3].map(court=>({court,phase:'finished',score:'6-1, 6-3',won:true,stamp:revision}))}
 expect(clinchingCourt(day,3)).toBeUndefined()
 day.board={reports:[],locations:[],games:[],notice:null,decisions:[3,1,2]}
 expect(clinchingCourt(day,3)).toEqual({court:1,ours:true})
 expect(clinchingCourt(day,4)).toEqual({court:2,ours:true})
})
it('derives the winner and refuses a fabricated tally or an incomplete set',()=>{
 const action={kind:'stage',court:1,phase:'finished',score:'4-6 2-6',won:true,expected:null}
 expect(dayAction(action)).toEqual({...action,won:false,score:'4-6, 2-6'})
 expect(dayAction({...action,score:'3-2'})).toBeNull()
 expect(dayAction({...action,phase:'playing'})).not.toHaveProperty('won')
 expect(dayAction({kind:'post',scores:['6-2, 6-0','5-1']})).toBeNull()
 expect(dayAction({kind:'post',scores:['6-2 6-0','L-DEFAULT'],won:99})).toEqual({kind:'post',scores:['6-2, 6-0','L-DEFAULT']})
 expect(dayAction({kind:'accept',court:2,player,expected:null})).toBeNull()
})
it('counts only scored courts, preserving lineup order on the review screen',()=>{
 expect(dayTotals({captain:true,draft:false,requests:[],reserves:[],progress:[
  {court:3,stamp:player,phase:'finished',won:false,score:'L-DEFAULT'},
  {court:2,stamp:revision,phase:'warming',won:null,score:null},
  {court:1,stamp:lineupVersion,phase:'finished',won:true,score:'6-4, 6-2'},
 ]},3)).toEqual({won:1,lost:1,remaining:1,scores:['6-4, 6-2','','L-DEFAULT']})
})
it('scopes private cover links to the published team and rejects duplicate flags',()=>{
 const href=courtCheckInHref({teamName:'Aces',leagueName:'City',flight:''},revision,{revision,lineupVersion,player})+'&cover=1'
 const url=new URL(href,'https://www.tenaceiq.com')
 expect(readCourtCheckInLink(url)?.target).toEqual({revision,lineupVersion,player,cover:true})
 url.searchParams.append('cover','1')
 expect(readCourtCheckInLink(url)).toBeNull()
})
