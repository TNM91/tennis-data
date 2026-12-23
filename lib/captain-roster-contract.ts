import {fixtureId} from './team-fixtures-contract'

// A contact never grants an account, chat access, a role or a lineup slot.
export type RosterContact = {player:string; role:string; email:string; phone:string}
export type CaptainRoster = {contacts:(RosterContact & {id:string})[]; joined:string[]}
export type RosterChange = {kind:'list'} | {kind:'remove';id:string} |
  {kind:'add';confirmed:true;players:RosterContact[]}
export const rosterLimit = 150
export const rosterKey = (value:string) => value.trim().replace(/\s+/g,' ').toLowerCase()

export function rosterIssue(row:RosterContact) {
  if (!row.player || row.player.length>100) return 'Use a player name up to 100 characters'
  if (row.role.length>60) return 'Keep the position under 61 characters'
  if (row.email && (row.email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email))) return 'Check the email'
  if (row.phone && (!/^\+?[\d(). -]{7,32}$/.test(row.phone) || row.phone.replace(/\D/g,'').length<7)) return 'Check the phone number'
  if ([row.player,row.role,row.email,row.phone].some(v=>v!==v.trim()||/[\p{Cc}\p{Cf}]/u.test(v))) return 'Check for extra spaces or hidden characters'
  return ''
}

function validContact(raw:unknown):raw is RosterContact {
  if (!raw || typeof raw!=='object'|| Array.isArray(raw)) return false
  const row=raw as RosterContact
  return [row.player,row.role,row.email,row.phone].every(v=>typeof v==='string') && !rosterIssue(row)
}

export function rosterChange(input:unknown):RosterChange|null {
  if (!input || typeof input!=='object'|| Array.isArray(input)) return null
  const {kind,id,players,confirmed}=input as Record<string,unknown>
  const count=Object.keys(input).length
  if (kind==='list'&&count===1) return {kind}
  if (kind==='remove'&&count===2&&fixtureId(id)) return {kind,id}
  if (kind!=='add'||confirmed!==true||count!==3||!Array.isArray(players)||!players.length||players.length>rosterLimit) return null
  const names=new Set<string>(),emails=new Set<string>()
  for (const row of players) {
    if (!validContact(row)||Object.keys(row).length!==4) return null
    const name=rosterKey(row.player),email=rosterKey(row.email)
    if (names.has(name)||email&&emails.has(email)) return null
    names.add(name)
    if (email) emails.add(email)
  }
  return {kind,confirmed,players}
}

export function readCaptainRoster(input:unknown):CaptainRoster {
  const {contacts,joined}=(input||{}) as CaptainRoster
  if (!Array.isArray(contacts)||contacts.length>rosterLimit||
      !contacts.every(row=>fixtureId(row?.id)&&validContact(row)&&Object.keys(row).length===5)||
      !Array.isArray(joined)||!joined.every(name=>typeof name==='string'&&name.trim()&&name.length<=100)) {
    throw Error('Could not verify the roster.')
  }
  return {contacts,joined}
}
