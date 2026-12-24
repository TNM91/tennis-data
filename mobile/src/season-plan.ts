import {rosterIssue,rosterKey,rosterLimit,type CaptainRoster,type RosterContact} from '../../lib/captain-roster-contract'
import {sameFixture,type SeasonEdit,type ContactFill} from '../../lib/captain-season-setup'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {SeasonRow} from '../../lib/team-season-contract'
import {eventCalendarStart} from '../../lib/calendar-date'
import {stLouisCourts} from './explore-court-catalog'

export type ImportRow={number:number;data:Record<string,string>;errors:string[];side?:'home'|'away'|'unmatched';skip?:boolean;resolve?:string;approved?:boolean;fill?:ContactFill}
export type SetupSnapshot={roster:CaptainRoster;season:SeasonRow[];live?:ReviewedNextMatch|null}
export function contact(d:ImportRow['data']):RosterContact {
 return {player:d.player||'',role:d.role||'',email:d.email||'',phone:d.phone||''}
}
export function fixture(d:ImportRow['data'],timeZone:string,side?:ImportRow['side']):ReviewedNextMatch{
 const court=d.court&&(/^court\b/i.test(d.court)?d.court:'Court '+d.court)
 const place=[d.venue,d.address,d.city].filter(Boolean).join(', ')
 return {date:d.date,time:d.time,opponent:d.opponent||'',facility:[place,court].filter(Boolean).join(' · '),timeZone,
  ...(side==='home'||side==='away'?{side}:{})}
}

// A status from a file can exclude a row. It can never cancel a saved match.
export function fixtureNotice(data:ImportRow['data']){
 const status=rosterKey(data.status||'')
 if(/\bcancell?ed\b|\bcancel\b|\bcalled off\b|\babandoned\b/.test(status))return 'Cancelled'
 if(/\bpostponed\b|\bppd\b|\brain(?:ed)?[ -]?out\b|\breschedule pending\b/.test(status))return 'Postponed'
 if(/\bbye\b/.test(status)||[data.team,data.opponent].some(v=>v&&/^bye$/i.test(v.trim())))return 'Bye'
 return ''
}

const simple=(value:string)=>rosterKey(value).normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const phone=(v:string)=>v.replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
export function missingDetails(c:RosterContact,roster:CaptainRoster):ContactFill|undefined{
 const name=rosterKey(c.player)
 const existing=roster.contacts.filter(r=>rosterKey(r.player)===name)
 if(existing.length!==1)return
 const saved=existing[0]
 if(c.email&&saved.email&&rosterKey(c.email)!==rosterKey(saved.email)||
    c.phone&&saved.phone&&phone(c.phone)!==phone(saved.phone))return
 const email=saved.email?'':c.email,number=saved.phone?'':c.phone
 if(!email&&!number||roster.contacts.some(other=>other.id!==saved.id&&
   (email&&rosterKey(other.email)===rosterKey(email)||number&&phone(other.phone)===phone(number))))return
 return {id:saved.id,player:saved.player,email,phone:number}
}
export function verifyFills(fills:ContactFill[],roster:CaptainRoster){
 return fills.every(f=>roster.contacts.some(c=>c.id===f.id&&c.player===f.player&&
  (!f.email||f.email===c.email)&&(!f.phone||f.phone===c.phone)))
}
const nameKey=(v:string)=>simple(v).split(' ').sort().join(' ')
export function possibleName(a:string,b:string){
 const words=simple(a).split(' '),other=simple(b).split(' ')
 if(nameKey(a)===nameKey(b))return true
 if(words.length<2||other.length<2||words.at(-1)!==other.at(-1))return false
 return words[0]===other[0]||((words[0].length===1||other[0].length===1)&&words[0][0]===other[0][0])
}
const clubKey=(v:string)=>simple(v).replace(/\b(tennis|racquet|racket|rc|club|center|centre|sports|courts?|the|at|and)\b/g,' ').replace(/\s+/g,' ').trim()
export function suggestCourts(value:string){
 const key=clubKey(value),terms=key.split(' ').filter(t=>t.length>2)
 if(!terms.length)return []
 return stLouisCourts.map(c=>{
  const name=clubKey(c.name)
  const count=terms.filter(t=>name.split(' ').includes(t)).length
  const score=simple(c.name)===simple(value)?5:key===name?4:count?count/terms.length+count/name.split(' ').length:0
  return {name:c.name,address:c.destination,score}
 }).filter(c=>c.score>=1).sort((a,b)=>b.score-a.score).slice(0,3)
}

function matchPlayers(rows:ImportRow[],existing:CaptainRoster,team:string){
 const saved=[...existing.joined.map(player=>({player,email:'',phone:'',joined:true})),
   ...existing.contacts.map(p=>({...p,joined:false}))]
 const players:RosterContact[]=[]
 const fills:ContactFill[]=[]
 const cards=rows.map(row=>{
  const c=contact(row.data),name=rosterKey(c.player)
  const exact=saved.find(s=>rosterKey(s.player)===name)
  const seen=players.find(s=>rosterKey(s.player)===name)
  const all=[...saved,...players,...fills]
  const email=c.email&&all.find(s=>rosterKey(c.email)===rosterKey(s.email))
  const shared=c.phone&&all.find(s=>phone(c.phone)===phone(s.phone))
  const possible=shared||all.find(s=>possibleName(s.player,c.player))
  const issue=rosterIssue(c)||(row.data.team&&rosterKey(row.data.team)!==rosterKey(team)?'Check the destination team.':'')
  const card={row,player:c.player}
  if(row.skip)return {...card,state:'skipped',note:'Left out of this import'}
  if(issue)return {...card,state:'fix',note:issue}
  if(exact){
   const fill=missingDetails(c,existing)
   if(fill){
    if(fills.some(f=>f.id===fill.id)||email&&rosterKey(email.player)!==name||shared&&rosterKey(shared.player)!==name)
     return {...card,state:'duplicate',note:'Check this contact against the other rows.'}
    if(!row.approved)return {...card,state:'change',note:'Same name on your roster. Confirm this player before adding missing details.'}
    fills.push(fill)
    return {...card,state:'approved',note:'Fill missing contact details · Keep existing information'}
   }
   if(!exact.joined&&(c.email&&rosterKey(c.email)!==rosterKey(exact.email)||c.phone&&phone(c.phone)!==phone(exact.phone)))
    return {...card,state:'duplicate',note:'Contact details differ. Keep your saved player or edit the name for a different person.'}
   return {...card,state:'saved',note:exact.joined?'Already on the team':'Already in your private roster'}
  }
  if(seen)return {...card,state:'duplicate',note:'Same name as an earlier row. Skip or distinguish namesakes.'}
  if(email)return {...card,state:'duplicate',note:'Same email as '+email.player+'. Check the name or skip this row.'}
  if(possible&&row.resolve!=='new')return {...card,state:'possible',note:(shared?'Shared phone · ':'Possible match · ')+possible.player}
  players.push(c)
  return {...card,state:'new',note:c.role||'Private contact'}
 })
 return {players,cards,fills}
}
export function seasonPlan(snapshot:SetupSnapshot,team:string,roster:ImportRow[],schedule:ImportRow[],zone:string,now=new Date()){
 const {players,cards,fills}=matchPlayers(roster,snapshot.roster,team)
 const {season,live}=snapshot
 const matched=new Set<string>(),dates=new Set<string>(),edits:SeasonEdit[]=[]
 const upcoming=season.filter(s=>{
  if(live&&s.match.date<=live.date)return false
  const start=eventCalendarStart(s.match.date,s.match.time,s.match.timeZone)
  return !!start&&start>now
 })
 const keyOf=(date:string,opponent:string)=>date+'|'+rosterKey(opponent)
 const listed=new Set<string>(),scheduled=new Set<string>(),flagged=new Set<string>()
 for(const row of schedule){
  const key=keyOf(row.data.date,row.data.opponent||'')
  listed.add(key)
  if(row.skip)continue
  if(fixtureNotice(row.data))flagged.add(key)
  else scheduled.add(key)
 }
 const reserved=new Set(upcoming.filter(s=>scheduled.has(keyOf(s.match.date,s.match.opponent))).map(s=>s.id))
 const games=schedule.map(row=>{
  const match=fixture(row.data,zone,row.side)
  const opponent=rosterKey(match.opponent)
  const sameDay=season.find(s=>s.match.date===match.date)
  const candidates=upcoming.filter(s=>rosterKey(s.match.opponent)===opponent&&(!reserved.has(s.id)||s===sameDay))
  const previous=sameDay||candidates.find(s=>s.id===row.resolve)
  const card={row,match,previous,candidates}
  const start=match.date&&match.time&&eventCalendarStart(match.date,match.time,zone)
  if(row.skip)return {...card,state:'skipped',note:'Left out of this import'}
  if(start&&start<=now)return {...card,state:'past',note:'Past match · excluded'}
  const notice=fixtureNotice(row.data)
  if(notice){
   const saved=sameDay&&upcoming.includes(sameDay)&&opponent===rosterKey(sameDay.match.opponent)&&row.side!=='unmatched'&&
    (!row.data.team||rosterKey(row.data.team)===rosterKey(team))?sameDay:undefined
   return {...card,previous:saved,state:'notice',note:notice}
  }
  if(row.errors.length)return {...card,state:'fix',note:row.errors.join(' · ')}
  if(!start||!/^20\d\d-/.test(match.date))return {...card,state:'fix',note:'Check the start date and time.'}
  if(!opponent||opponent===rosterKey(team)||row.data.team&&rosterKey(row.data.team)!==rosterKey(team))
   return {...card,state:'fix',note:'Check your team and opponent.'}
  if(match.opponent.length>120||match.facility.length>160||/\p{Cc}/u.test(match.opponent+match.facility))
   return {...card,state:'fix',note:'Shorten the opponent or location.'}
  if(live&&match.date<=live.date||sameDay&&!upcoming.includes(sameDay))return {...card,state:'held',note:'Protected · current match or earlier'}
  if(flagged.has(keyOf(match.date,match.opponent)))
   return {...card,state:'fix',note:'Conflicting status for this opponent and date. Check the file and skip the incorrect row.'}
  if(dates.has(match.date))return {...card,state:'fix',note:'Another row uses this date.'}
  dates.add(match.date)
  if(sameDay&&rosterKey(sameDay.match.opponent)!==opponent)
   return {...card,state:'fix',note:'Date occupied by '+sameDay.match.opponent+'. No overwrite.'}
  if(!previous&&row.resolve&&row.resolve!=='new')
   return {...card,state:'fix',note:'This date is already matched. Reset your choice to compare again.'}
  if(!previous&&candidates.length&&row.resolve!=='new')
   return {...card,state:'link',note:'Rematch or reschedule? Choose a date to move or add a new match.'}
  if(!previous&&live&&opponent===rosterKey(live.opponent)&&row.resolve!=='new')
   return {...card,state:'link',note:'This opponent is in Match Day. Only add a separate match here. Edit the active date in Next match.'}
  if(previous){
   if(matched.has(previous.id))return {...card,state:'fix',note:'Another row already uses this fixture.'}
   matched.add(previous.id)
   if(!match.side&&previous.match.side)match.side=previous.match.side
   if(sameFixture(previous.match,match))return {...card,state:'same',note:'Already scheduled'}
   if(!row.approved)return {...card,state:'change',note:'Review the change. Replies stay with this match.'}
  }
  edits.push({match,id:previous?.id??null,expected:previous?.match??null})
  return {...card,state:previous?'approved':'new',note:previous?'Update approved':'New match'}
 })
 // A partial export, a skipped row or an unresolved move is not a cancellation.
 const pendingMoves=new Set(games.filter(g=>g.state==='link').flatMap(g=>g.candidates.map(s=>s.id)))
 const missing=games.some(g=>!['past','held','skipped','notice'].includes(g.state))?
  upcoming.filter(s=>!matched.has(s.id)&&!pendingMoves.has(s.id)&&!listed.has(keyOf(s.match.date,s.match.opponent))):[]
 const notices=games.flatMap(g=>g.state==='notice'&&g.previous&&!matched.has(g.previous.id)&&!pendingMoves.has(g.previous.id)?[g.previous]:[])
 const reviewDates=[...new Set([...notices,...missing])]
 const problems=[...games,...cards].filter(c=>['fix','possible','duplicate','link','change'].includes(c.state)).length
 const limit=players.length+snapshot.roster.contacts.length>rosterLimit?'Your roster can hold 150 contacts.':
  edits.filter(e=>!e.id).length+season.length>52?'Team season can hold 52 dates.':''
 return {cards,games,players,fills,edits,missing,reviewDates,problems,limit}
}
