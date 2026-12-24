import {expect,it} from 'vitest'
import {seasonFocus,seasonView,type SeasonReport} from '../school-season'
import type {Coaching} from '../school-practice'
import type {Matches} from '../school-match'

const matches:Matches={enabled:true,shared:true,consent:true,personal:{won:1,lost:0},recent:[],season:[],detail:null,code:'B31D02F8'}
const practice:Coaching={enabled:true,shared:false,consent:false,detail:null,recent:[]}
const handle='b31d02f8-0123-4123-9123-123456789012'
const athlete={handle:null,hint:null,results:{sw:0,sl:0,dw:1,dl:0,form:'W',pairs:[]},training:null}
it('rejects staff data, mismatched court counts and unapproved training on a family report',()=>{
 const family=(report:SeasonReport)=>seasonView(report,false,matches,practice)
 expect(family({teams:[],players:[athlete]}).players).toEqual([athlete])
 for(const change of [{handle},{hint:'Al•••'},{results:{...athlete.results,sw:2,form:'WWW'}},
  {results:{...athlete.results,pairs:[{partner:handle,won:1,lost:0}]}},
  {training:{here:1,away:0,awards:0,medal:null,practice:null,drill:null}}])
  expect(()=>family({teams:[],players:[{...athlete,...change}]})).toThrow()
 expect(()=>family({teams:[],players:[athlete,athlete]})).toThrow()
})
it('uses comparable rates and waits for three courts before a format-specific suggestion',()=>{
 const row={squad:'varsity' as const,sw:0,sl:0,dw:0,dl:2,recent:[]}
 expect(seasonFocus([row]).focus).toBe('serve')
 expect(seasonFocus([{...row,dl:3,sw:4,sl:5}]).focus).toBe('net')
 expect(seasonFocus([{...row,dw:4,dl:6,sl:3}]).focus).toBe('rally')
 const close={won:4,lost:3,starts:'2029-01-01',post:handle}
 expect(seasonFocus([{...row,recent:[close,close]}]).focus).toBe('pressure')
})
