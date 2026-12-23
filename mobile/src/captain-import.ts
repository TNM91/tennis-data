import type {SupabaseClient} from '@supabase/supabase-js'
import {eventCalendarStart} from '../../lib/calendar-date'
import {rosterIssue,rosterKey,rosterLimit,type CaptainRoster,type RosterContact} from '../../lib/captain-roster-contract'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {seasonChange} from '../../lib/team-season-contract'
import {rosterRequest,seasonRequest} from './shared-season'
import {teamNextMatchRequest,type TeamMatchRoom} from './team-room-data'

type Kind='schedule'|'roster'
type Row={number:number;data:Record<string,string>;errors:string[];side?:'home'|'away'|'unmatched'}
type Snapshot={kind:'roster';roster:CaptainRoster}|{kind:'schedule';dates:string[];live?:string}
const fields={
  roster:['player','first','last','team','role','email','phone'],
  schedule:['date','time','team','opponent','venue','address','city','court'],
}
function contact(d:Row['data']):RosterContact {
  return {player:d.player||'',role:d.role||'',email:d.email||'',phone:d.phone||''}
}
function fixture(d:Row['data'],timeZone:string):ReviewedNextMatch {
  const court=d.court && (/^court\b/i.test(d.court)?d.court:'Court '+d.court)
  const place=[d.venue,d.address,d.city].filter(Boolean).join(', ')
  return {date:d.date,time:d.time,opponent:d.opponent||'',facility:[place,court].filter(Boolean).join(' · '),timeZone}
}

export function checkCaptainRows(rows:Row[],snapshot:Snapshot,team:string,zone:string,now=new Date()){
  const seen=new Map<string,number>()
  const names=new Set(snapshot.kind==='roster'?[...snapshot.roster.joined,...snapshot.roster.contacts.map(c=>c.player)].map(rosterKey):[])
  const emails=new Set(snapshot.kind==='roster'?snapshot.roster.contacts.map(c=>rosterKey(c.email)):[])
  for(const {data:d,errors,number} of rows){
    const unique=(key:string,field:string)=>{
      if(seen.has(key))errors.push(field+' also on row '+seen.get(key))
      else seen.set(key,number)
    }
    if(d.team&&rosterKey(d.team)!==rosterKey(team))errors.push('Check the team against '+team)
    if(snapshot.kind==='roster'){
      const c=contact(d),name=rosterKey(c.player),email=rosterKey(c.email)
      const issue=rosterIssue(c)
      if(issue&&!errors.length)errors.push(issue)
      if(names.has(name))errors.push('Name already on the team. Distinguish namesakes or skip.')
      if(email&&emails.has(email))errors.push('Email already on the roster')
      if(name)unique('name:'+name,'Name')
      if(email)unique('email:'+email,'Email')
    }else{
      const match=fixture(d,zone)
      if(!match.opponent||rosterKey(match.opponent)===rosterKey(team))errors.push('Add the opposing team')
      if(match.opponent.length>120||match.facility.length>160||/\p{Cc}/u.test(match.opponent+match.facility))errors.push('Check opponent (120 characters) and location with court (160)')
      if(!match.date)continue
      unique(match.date,'Date')
      if(snapshot.dates.includes(match.date))errors.push('Date already in Team season')
      if(snapshot.live&&match.date<=snapshot.live)errors.push('Choose a date after the current match on '+snapshot.live)
      if(match.time&&!errors.length){
        const start=eventCalendarStart(match.date,match.time,zone)
        if(!start||start<=now)errors.push('Choose an upcoming start in '+zone)
      }
    }
  }
  const slots=snapshot.kind==='roster'?rosterLimit-snapshot.roster.contacts.length:52-snapshot.dates.length
  return rows.length>slots?'Room for '+Math.max(0,slots)+' more '+(snapshot.kind==='roster'?'players':'dates')+'. Skip some rows to continue.':''
}

export function captainImporter(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,changed:()=>void){
  if(!room.canScheduleMatch||!room.manualFixture||room.scheduleLinked)throw Error('Open a captain-managed team.')
  let snapshot:Snapshot|undefined
  const roster=(change:Parameters<typeof rosterRequest>[4])=>rosterRequest(client,owner,active,room,change)
  const season=(change:Parameters<typeof seasonRequest>[4])=>seasonRequest(client,owner,active,room,change)
  const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
  const zones=[...new Set([deviceZone,'UTC',...(Intl.supportedValuesOf?.('timeZone')??
    ['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Phoenix','America/Anchorage','Pacific/Honolulu'])])]
  return {
    name:room.teamName,fields,zones,
    async load(kind:Kind){
      if(kind==='roster'){
        const data=await roster({kind:'list'})
        snapshot={kind,roster:data}
        return data
      }
      const [dates,live]=await Promise.all([season({kind:'list'}),teamNextMatchRequest(client,owner,active,room)])
      snapshot={kind,dates:dates.map(row=>row.match.date),live:live.nextMatch?.date}
    },
    async remove(id:string){
      const data=await roster({kind:'remove',id})
      if(data.contacts.some(row=>row.id===id))throw Error('Check the roster before trying again.')
      return data
    },
    past(row:Row,zone:string){
      const {date,time}=row.data
      const start=date&&time&&eventCalendarStart(date,time,zone)
      return !!start&&start<=new Date()
    },
    prepare(rows:Row[],kind:Kind,sourceTeam?:string){
      if(kind!=='schedule')return
      const source=rosterKey(sourceTeam||room.teamName)
      for(const row of rows){
        const d=row.data
        const home=rosterKey(d.team||'')===source,away=rosterKey(d.opponent||'')===source
        if(sourceTeam){
          if(home===away){
            row.side='unmatched'
            // Require a deliberate opponent correction before including this fixture.
            d.opponent=''
            d.team=room.teamName
            continue
          }
          row.side=home?'home':'away'
        }
        if(away&&(d.team||sourceTeam))d.opponent=d.team
        if(sourceTeam||away&&d.team)d.team=room.teamName
      }
    },
    check(rows:Row[],kind:Kind,zone:string){
      if(snapshot?.kind!==kind||!zones.includes(zone))return 'Refresh the team to check for changes.'
      return checkCaptainRows(rows,snapshot,room.teamName,zone)
    },
    async save(rows:Row[],kind:Kind,zone:string,confirmed:boolean){
      if(!confirmed||!active()||!rows.length||this.check(rows,kind,zone)||rows.some(row=>row.errors.length))
        throw Error('Review the included rows again.')
      if(kind==='roster'){
        const players=rows.map(row=>contact(row.data))
        const result=await roster({kind:'add',confirmed:true,players})
        if(!players.every(c=>result.contacts.some(r=>r.player===c.player&&r.role===c.role&&r.phone===c.phone&&r.email===c.email)))
          throw Error('Check the roster before trying again.')
        return result
      }
      const matches=rows.map(row=>fixture(row.data,zone)).sort((a,b)=>a.date.localeCompare(b.date))
      const change=seasonChange({kind:'publish',matches})
      if(change?.kind!=='publish')throw Error('Check your dates, locations and opponents.')
      const result=await season(change)
      if(!matches.every(m=>result.some(({match:r})=>r.date===m.date&&r.time===m.time&&r.timeZone===m.timeZone&&
        r.facility===m.facility&&r.opponent===m.opponent)))throw Error('Check Team season before trying again.')
      changed()
    },
  }
}
