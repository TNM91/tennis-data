import {localCalendarDate} from '../../mobile/src/calendar-data'
import type {CalendarTeamPractice} from '../../lib/native-calendar-practices-contract'
const owner='11111111-1111-4111-8111-111111111111',stamp='2026-10-31T10:00:00.123456+00:00',scope={teamName:'Baseline Aces',leagueName:'City League',flight:'4.0'}
const first:CalendarTeamPractice={id:'44444444-4444-4444-8444-444444444444',title:'Team practice: Return + first ball <img src=x>',date:localCalendarDate(),time:'18:00',endTime:'20:15',location:'Northside Tennis Center · Courts 2 and 3',status:'confirmed',response:'waitlist',captainConfirmed:false,scope}
export const calendarTeamFixture={enabled:false,fail:false,deny:false,defer:false,release:()=>{},loseWrite:false,requests:[] as {method:string;path:string;query:string;body:Record<string,unknown>|null}[],items:[first,{...first,id:'55555555-5555-4555-8555-555555555555',title:'Cancelled practice',time:'20:30',endTime:'21:30',status:'cancelled',response:'out'}] as CalendarTeamPractice[],notes:{} as Record<string,string>,revisions:{} as Record<string,string>}
let courtReads=0
let arrivalState:string|null=null
export async function calendarTeamPreview(method:string,url:URL,body:unknown){
 const f=calendarTeamFixture,intent=body?JSON.parse(String(body)) as Record<string,unknown>:null;f.requests.push({method,path:url.pathname,query:url.search,body:intent})
 if(f.defer){f.defer=false;await new Promise<void>(resolve=>{f.release=resolve})}
 if(url.pathname==='/api/mobile/calendar/practices'){
  if(f.fail)return Response.json({ok:false},{status:503})
  return Response.json({ok:true,owner,range:{from:url.searchParams.get('from'),to:url.searchParams.get('to')},practices:f.enabled&&!f.deny?f.items.filter(p=>p.date>=url.searchParams.get('from')!&&p.date<=url.searchParams.get('to')!):[]})
 }
 const id=url.searchParams.get('eventId'),items=f.items.filter(p=>!id||p.id===id),p=items[0]
 if(!p||f.deny||url.searchParams.get('team')!==p.scope.teamName||url.searchParams.get('league')!==p.scope.leagueName||url.searchParams.get('flight')!==p.scope.flight)return Response.json({ok:false},{status:403})
 if(url.pathname.endsWith('/arrival')){
  if(intent)arrivalState=String(intent.state)
  else courtReads++
  const rotations=location.search.includes('calendar-seats=1')?{started:true,round:courtReads===1?2:3,live:{round:courtReads===1?2:3,endsAt:Date.now()+90000,finished:courtReads>2},attended:true,rounds:[
   {round:1,court:2,players:2,side:null,partner:null,won:6,lost:courtReads>3?4:3},
   {round:2,court:3,players:4,side:'B',partner:'Taylor'},
   {round:3,court:2,players:4,side:'A',partner:'Alex <img src=x>'}
  ]}:null
  return Response.json({ok:true,owner,eventId:p.id,arrival:{rotations,date:p.date,time:p.time,endTime:p.endTime,location:p.location,state:arrivalState,revision:arrivalState||'initial'}})
 }
 if(method==='PATCH'&&intent){p.response=intent.response as typeof p.response;p.captainConfirmed=false;f.notes[p.id]=String(intent.note||'');f.revisions[p.id]=new Date().toISOString();if(f.loseWrite){f.loseWrite=false;throw Error('Synthetic lost RSVP response')}}
 return Response.json({ok:true,owner,scope:p.scope,more:false,practices:items.map(p=>({id:p.id,title:p.title,date:p.date,time:p.time,endTime:p.endTime,facility:p.location,focus:'Return deep through the middle.',status:p.status,updatedAt:stamp,capacity:1,inCount:p.response==='in'?1:0,waitlistCount:p.response==='waitlist'?1:0,mine:{id:p.id===first.id?'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'Jordan Lee',response:p.response==='waitlist'?'in':p.response,displayStatus:p.response,note:f.notes[p.id]||'',confirmedAt:p.captainConfirmed?stamp:null,updatedAt:f.revisions[p.id]||stamp}}))})
}
