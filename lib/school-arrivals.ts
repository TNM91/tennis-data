import {uuid} from './school-practice'
import type {Matches,Line} from './school-match'

export const arrivalLabels={pending:'Waiting',here:'Here',late:'Running late',out:'Can’t play'}
export type ArrivalStatus=keyof typeof arrivalLabels
export type Arrival={line:string;seat:'player'|'partner'|'self';mark:string|null;status:ArrivalStatus}
export type ArrivalAction={intent:'arrival';post:string;line:string;mark:string;status:ArrivalStatus}
export const validArrival=(v:unknown):v is ArrivalStatus=>typeof v==='string'&&Object.hasOwn(arrivalLabels,v)

export function arrivalView(input:Arrival[]|undefined,role:'guardian'|'staff'|'athlete',matches:Matches):Arrival[]{
 if(input===undefined)return []
 const staff=role==='staff',d=matches.detail
 if(!Array.isArray(input)||input.length>(staff?20:1))throw Error('Invalid check-ins')
 const seen=new Set<string>()
 return input.map(({line,seat,mark,status})=>{
  const court=d?.lines.find(c=>c.id===line)
  if(!d||d.closed||!court||court.games||!validArrival(status)||seen.has(line+seat)||
    (role==='athlete'?mark!==null:!uuid(mark))||
    (staff?(!d.editable||(seat!=='player'&&seat!=='partner')||!court[seat]):(!matches.shared||seat!=='self')))
    throw Error('Invalid check-in')
  seen.add(line+seat)
  return {line,seat,mark,status}
 })
}

// A court is ready only when every assigned player has checked in.
export function arrivalCourts(lines:Line[],arrivals:Arrival[]){
 const priority={out:0,late:1,pending:2,here:3}
 return lines.flatMap(line=>{
  const players=arrivals.filter(a=>a.line===line.id)
  if(!players.length)return []
  const complete=players.length===(line.doubles?2:1)
  const status=players.reduce<ArrivalStatus>((s,a)=>priority[a.status]<priority[s]?a.status:s,complete?'here':'pending')
  return [{line,players,status}]
 }).sort((a,b)=>priority[a.status]-priority[b.status]||a.line.court-b.line.court)
}
