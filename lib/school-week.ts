import {uuid} from './school-practice'
import {seasonFocus,type SeasonReport} from './school-season'

type Event={post:string;starts:string}
type RecordWL={won:number;lost:number}
type Final=Event&{squad:'varsity'|'jv';sw:number;sl:number;dw:number;dl:number}
export type SchoolWeek={
 asOf:string
 finals:Final[]
 pending:(Event&{total:number;remaining:number})[]
 form:(RecordWL&{handle:string;previous_wins:number;previous_losses:number})[]
 pairs:(RecordWL&{a:string;b:string})[]
 sessions:(Event&{here:number;away:number})[]
 missed:{handle:string;misses:number;post:string}[]
}
export const weekMs=7*86400000
const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<2147483647
const timestamp=(s:string)=>typeof s==='string'&&s.length<48&&Number.isFinite(Date.parse(s))
function score({won,lost}:RecordWL){
 if(!valid(won)||!valid(lost))throw Error()
 return {won,lost}
}

// Project the staff-only payload against the same snapshot of current permissions.
export function weekView(w:SchoolWeek,report:SeasonReport,play:boolean,train:boolean):SchoolWeek{
 if(!w||!timestamp(w.asOf)||![w.finals,w.pending,w.form,w.pairs,w.sessions,w.missed].every(Array.isArray)||
   (!play&&(w.finals.length||w.pending.length||w.form.length||w.pairs.length))||
   (!train&&(w.sessions.length||w.missed.length)))throw Error()
 const end=Date.parse(w.asOf)
 const event=({post,starts}:Event)=>{
  if(!uuid(post)||!timestamp(starts)||Date.parse(starts)>end||Date.parse(starts)<end-weekMs)throw Error()
  return {post,starts}
 }
 const players=new Map(report.players.map(p=>[p.handle,p]))
 const finals=w.finals.map(f=>{
  const {squad,sw,sl,dw,dl}=f
  if((squad!=='varsity'&&squad!=='jv')||![sw,sl,dw,dl].every(valid)||sw+sl+dw+dl<1||sw+sl+dw+dl>40)throw Error()
  return {...event(f),squad,sw,sl,dw,dl}
 })
 const pending=w.pending.map(p=>{
  if(!valid(p.total)||p.total>40||!valid(p.remaining)||p.remaining>p.total)throw Error()
  return {...event(p),total:p.total,remaining:p.remaining}
 })
 const form=w.form.map(r=>{
  const {handle,previous_wins,previous_losses}=r
  if(!uuid(handle)||!players.get(handle)?.results||!valid(previous_wins)||!valid(previous_losses)||
    previous_wins+previous_losses<2||r.won+r.lost<2)throw Error()
  return {...score(r),handle,previous_wins,previous_losses}
 })
 const pairs=w.pairs.map(p=>{
  const {a,b}=p
  if(!uuid(a)||!uuid(b)||a>=b||!players.get(a)?.results||!players.get(b)?.results||p.won<2||p.won<=p.lost)throw Error()
  return {...score(p),a,b}
 })
 const sessions=w.sessions.map(s=>{
  if(!valid(s.here)||!valid(s.away))throw Error()
  return {...event(s),here:s.here,away:s.away}
 })
 const marked=new Set(sessions.filter(s=>s.away>0).map(s=>s.post))
 const missed=w.missed.map(({handle,post,misses})=>{
  if(!uuid(handle)||!valid(misses)||misses<2||misses>marked.size||!marked.has(post)||
    (players.get(handle)?.training?.away??0)<misses)throw Error()
  return {handle,post,misses}
 })
 return {asOf:w.asOf,finals,pending,form,pairs,sessions,missed}
}

export function weekSummary(w:SchoolWeek){
 const squads=(['varsity','jv'] as const).map(squad=>{
  const rows=w.finals.filter(f=>f.squad===squad)
  const recent=rows.map(f=>({post:f.post,starts:f.starts,won:f.sw+f.dw,lost:f.sl+f.dl}))
  const won=recent.filter(r=>r.won>r.lost).length,lost=recent.filter(r=>r.lost>r.won).length
  const sum=(key:'sw'|'sl'|'dw'|'dl')=>rows.reduce((n,f)=>n+f[key],0)
  return {squad,sw:sum('sw'),sl:sum('sl'),dw:sum('dw'),dl:sum('dl'),recent,won,lost,tied:recent.length-won-lost}
 })
 const gains=w.form.filter(r=>r.won*r.previous_losses>r.previous_wins*r.lost)
 const here=w.sessions.reduce((n,s)=>n+s.here,0),away=w.sessions.reduce((n,s)=>n+s.away,0)
 return {squads,gains,here,away,suggestion:seasonFocus(squads)}
}
