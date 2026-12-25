import {drills,medals,uuid,type Coaching,type SessionPlan} from './school-practice'
import type {Matches} from './school-match'

type Split={sw:number;sl:number;dw:number;dl:number}
type Final={post:string;starts:string;won:number;lost:number}
type Pair={partner:string;won:number;lost:number}
type Team=Split&{squad:'varsity'|'jv';recent:Final[]}
type Training={here:number;away:number;awards:number;medal:Exclude<keyof typeof medals,'none'>|null
 practice:string|null;drill:Exclude<keyof typeof drills,'none'>|null}
export type SeasonPlayer={handle:string|null;hint:string|null;results:(Split&{form:string;pairs:Pair[]})|null;training:Training|null}
export type SeasonReport={teams:Team[];players:SeasonPlayer[]}
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<2147483647
function split({sw,sl,dw,dl}:Split){
 if(![sw,sl,dw,dl].every(count))throw Error()
 return {sw,sl,dw,dl}
}
function trainingView(t:Training){
 const {here,away,awards,drill,practice,medal}=t
 if(![here,away,awards].every(count)||awards>here||
  (awards===0?medal!==null:!medal||!Object.hasOwn(medals,medal)||String(medal)==='none')||
  (practice===null?drill!==null:!uuid(practice)||!drill||!Object.hasOwn(drills,drill)||String(drill)==='none'))throw Error()
 return {here,away,awards,medal,practice,drill}
}

// Re-project at both API and device boundaries. A family has no roster, handles or partners.
export function seasonView(report:SeasonReport,staff:boolean,m:Matches,c:Coaching):SeasonReport{
 if(!report||!(m.enabled||c.enabled)||m.detail||c.detail||!Array.isArray(report.teams)||
    report.teams.length!==m.season.length||!Array.isArray(report.players)||
    (!staff&&report.players.length!==Number(m.shared||c.shared)))throw Error()
 const teams=report.teams.map(t=>{
  const row=m.season.find(r=>r.squad===t.squad)
  if(!row||!m.enabled||!Array.isArray(t.recent)||t.recent.length!==Math.min(5,row.won+row.lost+row.tied))throw Error()
  const recent=t.recent.map(({post,starts,won,lost})=>{
   if(!uuid(post)||typeof starts!=='string'||!Number.isFinite(Date.parse(starts))||!count(won)||!count(lost)||won+lost<1||won+lost>40)throw Error()
   return {post,starts,won,lost}
  })
  return {...split(t),squad:t.squad,recent}
 })
 const players=report.players.map(({handle,hint,results:r,training})=>{
  if(staff?(!uuid(handle)||typeof hint!=='string'||!/^.{0,2}•••$/u.test(hint)):(handle!==null||hint!==null))throw Error()
  if((!r&&!training)||(!staff&&(!!r!==m.shared||!!training!==c.shared))||
     (!m.enabled&&r!==null)||(!c.enabled&&training!==null))throw Error()
  let results:SeasonPlayer['results']=null
  if(r!==null){
   if(typeof r.form!=='string'||!/^[WL]{0,10}$/.test(r.form)||!Array.isArray(r.pairs)||
     r.pairs.length>(staff?3:0)||r.form.length!==Math.min(10,r.sw+r.sl+r.dw+r.dl))throw Error()
   if(!staff&&(m.personal?.won!==r.sw+r.dw||m.personal?.lost!==r.sl+r.dl))throw Error()
   const pairs=r.pairs.map(({partner,won,lost})=>{
    if(!uuid(partner)||partner===handle||!count(won)||!count(lost)||won+lost===0||won>r.dw||lost>r.dl)throw Error()
    return {partner,won,lost}
   })
   results={...split(r),form:r.form,pairs}
  }
  return {handle,hint,results,training:training===null?null:trainingView(training)}
 })
 const eligible=new Set(players.filter(p=>p.results).map(p=>p.handle))
 for(const p of players)if(p.results?.pairs.some(pair=>!eligible.has(pair.partner)))throw Error()
 return {teams,players}
}

// A practice option based on team results, never a diagnosis of an individual.
export function seasonFocus(teams:Team[]):{focus:SessionPlan['focus'];reason:string}{
 const {sw,sl,dw,dl}=teams.reduce((a,b)=>({sw:a.sw+b.sw,sl:a.sl+b.sl,dw:a.dw+b.dw,dl:a.dl+b.dl}),{sw:0,sl:0,dw:0,dl:0})
 if(dw+dl>=3&&dl>dw&&(sw+sl<3||sl*(dw+dl)<=dl*(sw+sl)))
  return {focus:'net',reason:`Doubles · ${dw}W · ${dl}L. Rehearse the first volley and closing together.`}
 if(sw+sl>=3&&sl>sw)return {focus:'rally',reason:`Singles · ${sw}W · ${sl}L. Try a crosscourt depth challenge before changing direction.`}
 const close=teams.flatMap(t=>t.recent).filter(f=>Math.abs(f.won-f.lost)<=1).length
 if(close>=2)return {focus:'pressure',reason:`${close} recent squad results came down to one court or ended level. Start games at 30–30.`}
 return {focus:'serve',reason:'Start with the first two shots. Alternate serve targets and return deep through the middle.'}
}
