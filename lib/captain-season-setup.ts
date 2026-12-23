import {fixtureId,readReviewedNextMatch,readTeamNextMatchChange,type ReviewedNextMatch} from './team-fixtures-contract'
import {rosterChange,rosterKey,type RosterContact} from './captain-roster-contract'

export type SeasonEdit={id:string|null;expected:ReviewedNextMatch|null;match:ReviewedNextMatch}
export type SeasonSetup={confirmed:true;notify:boolean;players:RosterContact[];fixtures:SeasonEdit[]}
const keys=(value:unknown,size:number)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===size
export function sameFixture(a:ReviewedNextMatch,b:ReviewedNextMatch){
 return a.date===b.date&&a.time===b.time&&a.timeZone===b.timeZone&&a.facility===b.facility&&
  a.opponent===b.opponent&&a.side===b.side
}
export function readSeasonSetup(raw:unknown):SeasonSetup|null{
 if(!keys(raw,4))return null
 const {confirmed,notify,players,fixtures}=raw as SeasonSetup
 if(confirmed!==true||typeof notify!=='boolean'||!Array.isArray(players)||!Array.isArray(fixtures)||
  (!players.length&&!fixtures.length)||fixtures.length>52)return null
 if(players.length&&!rosterChange({kind:'add',players,confirmed}))return null
 const edits:SeasonEdit[]=[],dates=new Set<string>(),ids=new Set<string>()
 for(const item of fixtures){
  if(!keys(item,3))return null
  const {id}=item
  const match=readTeamNextMatchChange({revision:'00000000-0000-4000-8000-000000000001',expected:null,nextMatch:item.match})?.nextMatch
  if(!match||!match.time||!match.facility||!keys(item.match,match.side?6:5)||dates.has(match.date))return null
  dates.add(match.date)
  if(id===null&&item.expected===null){edits.push({id,expected:null,match});continue}
  const expected=readReviewedNextMatch(item.expected)
  if(!fixtureId(id)||ids.has(id)||!expected||!keys(item.expected,expected.side?6:5)||
     rosterKey(match.opponent)!==rosterKey(expected.opponent)||sameFixture(expected,match))return null
  ids.add(id)
  edits.push({id,expected,match})
 }
 if(notify&&!ids.size)return null
 return {confirmed,notify,players,fixtures:edits}
}
