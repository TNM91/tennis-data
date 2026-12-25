import {uuid} from './school-practice'
import {squadKey,modeKey,type Matches,type Meet,type Line} from './school-match'

export type Slot={court:number;player:string;partner:string|null}
export type PlanAction={post:string;revision:number}&(
 | {intent:'lineupConsent';enabled:boolean}
 | {intent:'saveLineup';squad:Line['squad'];mode:Line['mode'];slots:Slot[]})
export type Candidate={handle:string;sw:number;sl:number;dw:number;dl:number;form:string}
type Pair={a:string;b:string;won:number;lost:number}
export type Pool={kind:'staff';players:Candidate[];pairs:Pair[]}
export type Planning=Pool|{kind:'family';revision:number;consent:boolean|null;ready:boolean}
export const plannerIntent=(op:string)=>['match','lineupConsent','saveLineup','lineup','removeLine','game','finish','reopen',
 'squadRoster','setSquad','lockLineup','substitute','setJersey','confirmCourt','arrival'].includes(op)
export const dashboardIntent=(op:string)=>['overview','permission','publish','reply','withdraw','ack','sharing','matchConsent'].includes(op)
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<2147483647

export function planAction(input:Record<string,unknown>):PlanAction|null{
 const {intent,post,revision,enabled,slots,mode,squad}=input
 if(!uuid(post)||!count(revision))return null
 const n=Object.keys(input).length
 if(intent==='lineupConsent'&&n===6&&revision>0&&typeof enabled==='boolean')return {intent,post,revision,enabled}
 if(intent!=='saveLineup'||n!==8||!squadKey(squad)||!modeKey(mode)||!Array.isArray(slots)||slots.length<1||slots.length>10)return null
 const players=new Set<string>(),courts=new Set<number>(),clean:Slot[]=[]
 for(const slot of slots){
  if(!slot||typeof slot!=='object'||Object.keys(slot).length!==3)return null
  const {court,player,partner}=slot
  if(!count(court)||court<1||court>10||courts.has(court)||!uuid(player)||(partner!==null&&!uuid(partner)))return null
  courts.add(court)
  for(const handle of [player,partner])if(handle){
   if(players.has(handle))return null
   players.add(handle)
  }
  clean.push({court,player,partner})
 }
 return {intent,post,revision,mode,squad,slots:clean}
}

export const appearances=(p:Candidate)=>p.sw+p.sl+p.dw+p.dl
export const pairKey=(a:string,b:string)=>a<b?a+b:b+a
export function planningView(p:Planning|null,role:'staff'|'guardian'|'athlete',m:Matches):Planning|null{
 if(p==null)return null
 const d=m.detail
 if(!d||d.started||d.closed)throw Error()
 if(role!=='staff'){
  if(p.kind!=='family'||!count(p.revision)||typeof p.ready!=='boolean'||
     (role==='guardian'?typeof p.consent!=='boolean':p.consent!==null)||
     (p.ready&&(!m.shared||p.consent===false))||((p.ready||p.consent)&&!p.revision))throw Error()
  return {kind:'family',revision:p.revision,consent:p.consent,ready:p.ready}
 }
 if(!d.editable||p.kind!=='staff'||!Array.isArray(p.players)||p.players.length>d.members.length||!Array.isArray(p.pairs))throw Error()
 const handles=new Set(d.members.map(member=>member.handle))
 const eligible=new Map<string,Candidate>()
 const players=p.players.map(({handle,sw,sl,dw,dl,form})=>{
  if(!handles.has(handle)||eligible.has(handle)||![sw,sl,dw,dl].every(count)||typeof form!=='string'||
     !/^[WL]{0,5}$/.test(form)||form.length!==Math.min(5,sw+sl+dw+dl))throw Error()
  const row={handle,sw,sl,dw,dl,form}
  eligible.set(handle,row)
  return row
 })
 const seen=new Set<string>()
 const pairs=p.pairs.map(({a,b,won,lost})=>{
  const x=eligible.get(a),y=eligible.get(b)
  if(!x||!y||a===b||seen.has(pairKey(a,b))||!count(won)||!count(lost)||won+lost===0||
    won>Math.min(x.dw,y.dw)||lost>Math.min(x.dl,y.dl))throw Error()
  seen.add(pairKey(a,b))
  return {a,b,won,lost}
 })
 return {kind:'staff',players,pairs}
}

export const priorities={balanced:'Balanced',form:'Recent form',rotate:'More playing time'}
export type Priority=keyof typeof priorities
export function openings(d:Meet,p:Pool){
 const taken=new Set(d.lines.flatMap(l=>[l.player,l.partner]))
 const courts=Array.from({length:10},(_,i)=>i+1).filter(c=>!d.lines.some(l=>l.court===c))
 return {courts,players:p.players.filter(v=>!taken.has(v.handle)),pairs:new Map(p.pairs.map(r=>[pairKey(r.a,r.b),r]))}
}

// Preserve established pairs when filling doubles. A new player starts at a neutral
// rate. In rotation mode one fewer completed court beats any performance bonus.
export function suggest(pool:ReturnType<typeof openings>,singles:number,doubles:number,priority:Priority):Slot[]{
 if(!count(singles)||!count(doubles)||singles+doubles>pool.courts.length||singles+2*doubles>pool.players.length)return []
 const rate=(w:number,l:number)=>(w+1)/(w+l+2)
 const ranked=pool.players.map(p=>{
  const wins=p.form.split('W').length-1
  const recent=rate(wins,p.form.length-wins)
  const score=(w:number,l:number)=>{
   const skill=rate(w,l)
   if(priority==='rotate')return -appearances(p)+(recent+skill)*0.1
   if(priority==='form')return recent*0.8+skill*0.2
   return recent*0.35+skill*0.45+0.2/(1+appearances(p))
  }
  return {handle:p.handle,single:score(p.sw,p.sl),double:score(p.dw,p.dl)}
 }).sort((a,b)=>a.handle.localeCompare(b.handle))
 const slots:Slot[]=[]
 for(let i=0;i<doubles;i++){
  let best=-Infinity,left=0,right=1
  for(let a=0;a<ranked.length;a++)for(let b=a+1;b<ranked.length;b++){
   const x=ranked[a],y=ranked[b],pair=pool.pairs.get(pairKey(x.handle,y.handle))
   const history=pair?rate(pair.won,pair.lost)-0.5:0
   const total=x.double+y.double+history*(priority==='balanced'?1:0.4)
   if(total>best){best=total;left=a;right=b}
  }
  slots.push({court:pool.courts[singles+i],player:ranked[left].handle,partner:ranked[right].handle})
  ranked.splice(right,1)
  ranked.splice(left,1)
 }
 ranked.sort((a,b)=>b.single-a.single)
 return [...ranked.slice(0,singles).map((v,i)=>({court:pool.courts[i],player:v.handle,partner:null})),...slots]
}
