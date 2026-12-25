import {uuid} from './school-practice'
import {courtScore,scoring} from '../mobile/scripts/schools/dual-score.mjs'

export const squads={varsity:'Varsity',jv:'JV'}
type Squad=keyof typeof squads
type Mode=keyof typeof scoring
type Revision={post:string;revision:number}
export type MatchAction=
 | {intent:'matchConsent';enabled:boolean}
 | {intent:'match';post:string}
 | (Revision&{intent:'lineup';line:string|null;squad:Squad;mode:Mode;court:number;player:string;partner:string|null})
 | (Revision&{intent:'game';line:string;side:'home'|'away'|'undo'})
 | (Revision&{intent:'removeLine';line:string})
 | (Revision&{intent:'finish'|'reopen'})
export type Line={id:string;squad:Squad;mode:Mode;court:number;doubles:boolean;player:string|null;partner:string|null;games:string}
type RecordWL={won:number;lost:number}
type Item={post:string;starts:string;closed:boolean}
export type Meet=Item&{started:boolean;editable:boolean;revision:number;members:{handle:string;hint:string}[];lines:Line[]
 totals:(RecordWL&{squad:Squad;open:number})[]}
export type Matches={enabled:boolean;shared:boolean;consent:boolean|null;code:string|null;recent:Item[];detail:Meet|null
 season:(RecordWL&{squad:Squad;tied:number})[];personal:RecordWL|null}
export const scoreLine=(l:Line)=>courtScore(Array.from(l.games,Number),l.mode)
export const squadKey=(v:unknown):v is Squad=>v==='varsity'||v==='jv'
export const modeKey=(v:unknown):v is Mode=>typeof v==='string'&&Object.hasOwn(scoring,v)
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647
const number=(v:unknown):v is number=>count(v)&&v>0&&v<=10
const handle=(v:unknown):v is string|null=>v===null||uuid(v)
export function matchAction(input:Record<string,unknown>):MatchAction|null{
 const {intent,post,enabled,revision,line,side,player,partner,mode,squad,court}=input
 const n=Object.keys(input).length
 if(intent==='matchConsent'&&n===4&&typeof enabled==='boolean')return {intent,enabled}
 if(!uuid(post))return null
 if(intent==='match'&&n===4)return {intent,post}
 if(!count(revision))return null
 if(n===5&&(intent==='finish'||intent==='reopen'))return {intent,post,revision}
 if(n===6&&intent==='removeLine'&&uuid(line))return {intent,post,revision,line}
 if(n===7&&intent==='game'&&uuid(line)&&(side==='home'||side==='away'||side==='undo'))return {intent,post,revision,line,side}
 if(n===11&&intent==='lineup'&&handle(line)&&squadKey(squad)&&number(court)&&modeKey(mode)&&uuid(player)&&handle(partner)&&partner!==player)
  return {intent,post,revision,line,squad,court,mode,player,partner}
 return null
}
function record(t:RecordWL){
 if(!count(t.won)||!count(t.lost))throw Error()
 return {won:t.won,lost:t.lost}
}
function item(e:Item){
 if(!uuid(e.post)||typeof e.starts!=='string'||!Number.isFinite(Date.parse(e.starts))||typeof e.closed!=='boolean')throw Error()
 return {post:e.post,starts:e.starts,closed:e.closed}
}
export function matchView(data:Matches,role:'staff'|'athlete'|'guardian'):Matches{
 const {enabled,shared,consent,code,recent,detail:d,season,personal}=data
 const staff=role==='staff'
 if(typeof enabled!=='boolean'||typeof shared!=='boolean'||(staff&&shared)||(role==='guardian'?typeof consent!=='boolean':consent!==null)||
  (shared?(consent===false||!personal||typeof code!=='string'||!/^[A-F0-9]{8}$/.test(code)):personal!==null||code!==null)||
  !Array.isArray(recent)||recent.length>40||!Array.isArray(season)||season.length>2||
  (!enabled&&(d!==null||recent.length||shared||season.length)))throw Error()
 const result:Matches={enabled,shared,consent,code,recent:recent.map(item),personal:personal&&record(personal),detail:null,
  season:season.map(t=>{
   if(!squadKey(t.squad)||!count(t.tied))throw Error()
   return {...record(t),squad:t.squad,tied:t.tied}
  })}
 if(d===null)return result
 if(!count(d.revision)||typeof d.editable!=='boolean'||typeof d.started!=='boolean'||(!staff&&d.editable)||
  !Array.isArray(d.members)||(!d.editable&&d.members.length)||!Array.isArray(d.lines)||d.lines.length>40||
  (!staff&&!shared&&d.lines.length)||!Array.isArray(d.totals)||d.totals.length>2)throw Error()
 const members=d.members.map(m=>{
  if(!uuid(m.handle)||typeof m.hint!=='string'||m.hint.length>8)throw Error()
  return {handle:m.handle,hint:m.hint}
 })
 const handles=new Set(members.map(m=>m.handle))
 const lines=d.lines.map(l=>{
  const {id,squad,court,doubles,mode,games,player,partner}=l
  if(!uuid(id)||!squadKey(squad)||!number(court)||typeof doubles!=='boolean'||!modeKey(mode)||
   typeof games!=='string'||!/^[01]{0,39}$/.test(games)||!handle(player)||!handle(partner)||
   (player&&!handles.has(player))||(partner&&(!doubles||!handles.has(partner)||partner===player)))throw Error()
  const visible={id,squad,court,doubles,mode,games,player,partner}
  const score=scoreLine(visible)
  if(d.closed&&score.result==='Pending')throw Error()
  return visible
 })
 const totals=d.totals.map(t=>{
  if(!squadKey(t.squad)||!count(t.open)||(d.closed&&t.open))throw Error()
  return {...record(t),open:t.open,squad:t.squad}
 })
 result.detail={...item(d),lines,totals,members,started:d.started,editable:d.editable,revision:d.revision}
 return result
}
