import { lineupRecord } from './native-captain-lineup-contract'
import {partnerStatus,readPartnerRequest,type PartnerRequest,type PartnerStatus} from './partner-times'
import {isScoreCheckState,type ScoreCheckState} from './captain-score-check'
import { isChatReportReason } from './chat-report-reasons'
import { readTeamChatCursor, teamChatMessageId } from './team-chat-cursor'
import { updateTimestamp } from './native-updates-contract'
import { readChatIcon } from './chat-icon-url'
import { parseGroupPracticeAction,readGroupPractice,readWeeklyPractice,type WeeklyPractice,type GroupPractice,type GroupPracticeAction } from './group-practice-contract'
import { parsePracticePollAction,readPracticePoll,type PracticePoll,type PracticePollAction } from './group-practice-poll'
import { parseChatHitAction,readChatHit,type ChatHit,type ChatHitAction } from './chat-hit-contract'
import { listedHittingClub } from './hitting-clubs'
import {readPracticeShare,readPracticeReply,readPartnerOffer,readPartnerSessions,readPartnerUpdate,type PartnerSession,type PartnerUpdate,type PracticeReply,type PracticeShare,type PartnerOffer} from './partner-practice'
import { parseExhibitionAction,readExhibitions,type Exhibition,type ExhibitionAction } from './chat-exhibition'

export const playerChatInvitePath = '/chats/join'
export const playerChatPath = '/chats'
const origin = 'https://www.tenaceiq.com'
export const playerChatEndpoint = '/api/mobile/first-party/player-chats'
export const playerChatAppDownload = 'https://apps.apple.com/app/id6826324431'
export const playerAppLinks = playerChatAppDownload+' (iPhone)\nhttps://play.google.com/store/apps/details?id=com.tenaceiq.app (Android)'

export const validPlayerChatInvite = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)

export function playerChatInviteToken(value: unknown) {
  if (typeof value !== 'string' || value.length > 500) return ''
  if (validPlayerChatInvite(value.trim())) return value.trim()
  try {
    const u = new URL(value.trim())
    const token = u.searchParams.get('invite')
    return u.protocol === 'https:' && ['www.tenaceiq.com','tenaceiq.com'].includes(u.hostname) &&
      !u.username && !u.password && !u.port && !u.hash && u.pathname === playerChatInvitePath &&
      (u.searchParams.size === 1 || (u.searchParams.size === 2 && u.searchParams.get('group') === '1')) &&
      validPlayerChatInvite(token) ? token : ''
  } catch { return '' }
}
export const playerChatInviteHref = (token: string, group = false) =>
  origin + playerChatInvitePath + '?invite=' + token + (group ? '&group=1' : '')
export const isPlayerChatInviteNext = (href: string) =>
  href.startsWith(playerChatInvitePath+'?') && Boolean(playerChatInviteToken(origin+href))
export function newPlayerChatInvite() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2,'0')).join('')
}

const id = (value: unknown) => {
  if (!teamChatMessageId(value)) throw Error('Choose a player or chat.')
  return value.toLowerCase()
}
const text = (value: unknown, max: number, multiline = false) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max ||
      (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /\p{Cc}/u).test(value)) {
    throw Error('Check the chat details.')
  }
  return value.trim()
}

export type PlayerChatAction =
  | PartnerRequest
  | PartnerUpdate
  | PracticeReply
  | {action:'score_check_reply';room:string;id:string;decision:'confirmed'|'questioned';text?:string}
  | ExhibitionAction
  | GroupPracticeAction
  | PracticePollAction
  | ChatHitAction
  | { action: 'invite'|'revoke'; room?: string; token: string }
  | { action: 'personal_invite'; token: string }
  | { action:'renew_link'; id:string; token:string }
  | { action:'favorite'|'unfavorite'|'seen_connection'|'hide_rating'; id:string }
  | { action:'share_rating'; id:string; rating:number }
  | { action: 'revoke_personal'; id: string }
  | { action: 'preview'|'join'; token: string }
  | { action: 'direct'|'forget'; target: string }
  | { action: 'group'; id: string; text: string; members: string[] }
  | { action: 'add'|'remove'|'block'; room: string; target: string }
  | { action: 'read'; room: string; id: string }
  | { action: 'leave'|'revoke_links'; room: string }
  | { action: 'report'|'report_block'; room: string; id: string; text: string }
  | { action: 'send'; room: string; id: string; text: string; practice?:PracticeShare }

export function playerChatAction(value: unknown): PlayerChatAction {
  const row = lineupRecord(value), action = row.action
  if(action==='time_check'||action==='time_pick'||action==='time_stop')return readPartnerRequest(row)
  if(action==='partner_reply')return readPracticeReply(row)
  if(action==='partner_reminder'||action==='partner_arrival'||action==='partner_recap'||action==='partner_again')return readPartnerUpdate(row)
  const exhibition = parseExhibitionAction(row)
  if (exhibition) return exhibition
  const practice = parseGroupPracticeAction(row)
  if (practice) return practice
  const poll = parsePracticePollAction(row)
  if (poll) return poll
  const hit = parseChatHitAction(row)
  if (hit) return hit
  const exact = (...keys: string[]) => {
    if (Object.keys(row).length !== keys.length + 1 || keys.some(key => !Object.hasOwn(row,key))) {
      throw Error('Check the chat details.')
    }
  }
  if (action==='score_check_reply') {
    const decision=row.decision
    if(decision!=='confirmed'&&decision!=='questioned')throw Error('Choose a score response.')
    exact('room','id','decision',...(decision==='questioned'?['text']:[]))
    return {action,id:id(row.id),room:id(row.room),decision,...(decision==='questioned'?{text:text(row.text,200)}:{})}
  }
  if (action==='renew_link') {
    exact('id','token')
    if (!validPlayerChatInvite(row.token)) throw Error('Choose a new link.')
    return {action,id:id(row.id),token:row.token}
  }
  if (action==='share_rating') {
    exact('id','rating')
    return {action,id:id(row.id),rating:readRating(row.rating)}
  }
  if (action === 'revoke_personal' || action==='favorite' || action==='unfavorite' || action==='hide_rating' || action==='seen_connection') {
    exact('id')
    return {action,id:id(row.id)}
  }
  if (action === 'personal_invite' || action === 'invite' || action === 'revoke' || action === 'preview' || action === 'join') {
    const withRoom = (action === 'invite' || action === 'revoke') && row.room !== undefined
    exact('token', ...(withRoom ? ['room'] : []))
    if (!validPlayerChatInvite(row.token)) throw Error('Use the invite link you received.')
    return { action, token: row.token, ...(withRoom ? { room: id(row.room) } : {}) }
  }
  if (action === 'direct' || action === 'forget') {
    exact('target')
    return { action, target: id(row.target) }
  }
  if (action === 'group') {
    exact('id','text','members')
    if (!Array.isArray(row.members) || row.members.length > 20) throw Error('Choose up to 20 contacts.')
    const members = row.members.map(id)
    if (new Set(members).size !== members.length) throw Error('Choose each contact once.')
    return { action, id: id(row.id), text: text(row.text,80), members }
  }
  if (action === 'add' || action === 'remove' || action === 'block') {
    exact('room','target')
    return { action, room: id(row.room), target: id(row.target) }
  }
  if (action === 'leave' || action === 'revoke_links') {
    exact('room')
    return { action, room: id(row.room) }
  }
  if (action === 'read') {
    exact('room','id')
    return { action, room: id(row.room), id: id(row.id) }
  }
  if (action === 'send' || action === 'report' || action === 'report_block') {
    if(action==='send'&&row.practice!==undefined){
      exact('room','id','text','practice')
      return {action,id:id(row.id),room:id(row.room),text:text(row.text,2400,true),practice:readPracticeShare(row.practice)}
    }
    exact('room','id','text')
    const message = text(row.text,action === 'send' ? 2400 : 25,action === 'send')
    if (action !== 'send' && !isChatReportReason(message)) throw Error('Choose why you’re reporting this message.')
    return { action, room: id(row.room), id: id(row.id), text: message }
  }
  throw Error('Choose a chat action.')
}

export function playerChatReadParams(params: URLSearchParams) {
  if ([...params.keys()].some(key => !['room','before','rematch'].includes(key) || params.getAll(key).length !== 1)) {
    throw Error('Choose a chat.')
  }
  if (params.has('rematch')) {
    if (params.size !== 1) throw Error('Choose a hitting plan.')
    return { rematch: id(params.get('rematch')), room: null, before: null }
  }
  const room = params.has('room') ? id(params.get('room')) : null
  const before = params.has('before') ? readTeamChatCursor(params.get('before')) : null
  if (params.has('before') && (!room || !before)) throw Error('Choose a chat.')
  return { room, before }
}

export function readPlayerChatRematch(value: unknown) {
  const row = lineupRecord(value)
  const club = listedHittingClub(row.clubId)
  if (!club) throw Error('The club for this hit is unavailable.')
  return { room: id(row.room), clubId: club.id }
}

export type PlayerContact = { id: string; name: string }
export type PlayerChatMessage = { id: string; author: string; name: string; body: string; createdAt: string; scoreCheck?:ScoreCheckState }
export type PlayerChatSummary = { id: string; title: string; group: boolean; unread: boolean; logo?: string; activityAt?: string }
export type PlayerChatRoom = Omit<PlayerChatSummary,'unread'> & {
  exhibitions?:Exhibition[]
  weekly?:WeeklyPractice
  manage: boolean; messages: PlayerChatMessage[]; more: boolean; members: PlayerContact[]; practice?: GroupPractice | null; practicePoll?:PracticePoll|null
  hit?: ChatHit | null; confirmedHit?: ChatHit; canSuggestHit?: boolean; canOfferTimes?:boolean
  partnerOffer?:PartnerOffer|null
  partnerSessions?:PartnerSession[]
}
export type PersonalInvite = {id:string;expiresAt:string}
export type ConnectionCard = {id:string;favorite:boolean;played:number;lastPlayed?:string;shared?:number;tiq?:number;matching?:PartnerStatus}
export type ConnectionHistory = PersonalInvite & {player?:string;seen:boolean}
export type PlayerChatInbox = { contacts: PlayerContact[]; rooms: PlayerChatSummary[]; personalInvites?:PersonalInvite[]
  connections?:{cards:ConnectionCard[];history:ConnectionHistory[]} }
function readRating(value:unknown){
  if(typeof value!=='number'||!(value>=1&&value<=10)||!Number.isInteger(value*10))throw Error('Use a TiQ between 1 and 10.')
  return value
}
const flag = (value: unknown) => {
  if (typeof value !== 'boolean') throw Error('Chat access changed.')
  return value
}
function list<T extends {id: string}>(value: unknown, limit: number, read: (row: Record<string, unknown>) => T) {
  if (!Array.isArray(value) || value.length > limit) throw Error('Chat access changed.')
  const rows = value.map(row => read(lineupRecord(row)))
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw Error('Chat access changed.')
  return rows
}
const contact = (row: Record<string, unknown>): PlayerContact => ({ id:id(row.id),name:text(row.name,100) })
export function readPlayerChatInbox(value: unknown): PlayerChatInbox {
  const row = lineupRecord(value)
  const personalInvites=row.personalInvites===undefined?undefined:list(row.personalInvites,40,r=>{
    if(!updateTimestamp(r.expiresAt))throw Error('Invite details changed.')
    return {id:id(r.id),expiresAt:r.expiresAt}
  })
  const contacts=list(row.contacts,100,contact)
  const visible=new Set(contacts.map(player=>player.id))
  const extra=row.connections===undefined?undefined:lineupRecord(row.connections)
  const connections=extra?{
    cards:list(extra.cards,100,(r):ConnectionCard=>{
      if(typeof r.played!=='number'||!Number.isSafeInteger(r.played)||r.played<0)throw Error('Match count changed.')
      return {id:id(r.id),favorite:flag(r.favorite),played:r.played,
        matching:partnerStatus(r.matching),
        lastPlayed:updateTimestamp(r.lastPlayed)?r.lastPlayed:undefined,
        shared:r.shared===undefined?undefined:readRating(r.shared),tiq:r.tiq===undefined?undefined:readRating(r.tiq)}
    }).filter(card=>visible.has(card.id)),
    history:list(extra.history,80,(r):ConnectionHistory=>{
      if(!updateTimestamp(r.expiresAt))throw Error('Invite details changed.')
      return {id:id(r.id),expiresAt:r.expiresAt,player:r.player===undefined?undefined:id(r.player),seen:flag(r.seen)}
    }).filter(item=>!item.player||visible.has(item.player)),
  }:undefined
  if(connections){
    const favorites=new Set(connections.cards.filter(c=>c.favorite).map(c=>c.id))
    contacts.sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id)))
  }
  return { ...(connections?{connections}:{}),...(personalInvites?{personalInvites}:{}),contacts, rooms:list(row.rooms,100,r=>({
    id:id(r.id),title:text(r.title,100),group:flag(r.group),unread:flag(r.unread),logo:readChatIcon(r.logo),
    activityAt:updateTimestamp(r.activityAt)?r.activityAt:undefined,
  })) }
}
export function readPlayerChatRoom(value: unknown, room: string): PlayerChatRoom {
  const row = lineupRecord(value)
  if (row.id !== room) throw Error('Chat access changed.')
  const hit = row.hit!=null && row.group===false ? readChatHit(row.hit) : row.hit===null && row.group===false ? null : undefined
  if (hit && hit.room!==room) throw Error('Hitting plan changed.')
  const confirmedHit = row.confirmedHit!=null && row.group===false ? readChatHit(row.confirmedHit) : undefined
  if (confirmedHit && (hit?.status!=='proposed' || confirmedHit.status!=='accepted' || confirmedHit.room!==room || confirmedHit.id===hit.id)) {
    throw Error('Hitting plan changed.')
  }
  const practice=row.group===true&&Object.hasOwn(row,'practice')?readGroupPractice(row.practice):undefined
  return { id:room,title:text(row.title,100),group:flag(row.group),manage:flag(row.manage),more:flag(row.more),logo:readChatIcon(row.logo),
    ...(hit!==undefined ? {hit} : {}),
    ...(row.group===false&&row.partnerOffer!==undefined?{partnerOffer:row.partnerOffer===null?null:readPartnerOffer(row.partnerOffer)}:{}),
    ...(row.group===false&&row.partnerSessions!==undefined?{partnerSessions:readPartnerSessions(row.partnerSessions)}:{}),
    ...(row.canOfferTimes===true&&row.group===false?{canOfferTimes:true}:{}),
    ...(confirmedHit ? {confirmedHit} : {}), ...(row.canSuggestHit===true && row.group===false ? {canSuggestHit:true} : {}),
    ...(practice!==undefined?{practice}:{}),
    ...(practice!==undefined&&row.weekly!==undefined?{weekly:readWeeklyPractice(row.weekly,practice,row.manage===true)}:{}),
    ...(row.group===true && row.practice===null && row.practicePoll!==undefined ? {practicePoll:readPracticePoll(row.practicePoll)} : {}),
    ...(row.group===true && Array.isArray(row.exhibitions) ? {
      // A retired venue must not prevent someone from opening their conversation.
      exhibitions:readExhibitions(row.exhibitions.filter(card=>listedHittingClub(card?.clubId))),
    } : {}),
    members:list(row.members,31,contact),messages:list(row.messages,40,m=>{
      if (!updateTimestamp(m.createdAt)) throw Error('Chat messages changed.')
      return { id:id(m.id),author:id(m.author),name:text(m.name,100),body:text(m.body,2400,true),createdAt:m.createdAt,
        ...(!row.group&&isScoreCheckState(m.scoreCheck)?{scoreCheck:m.scoreCheck}:{}) }
    }) }
}
export function readPlayerChatInvitation(value: unknown) {
  const row = lineupRecord(value)
  return { group:flag(row.group),title:text(row.title,100) }
}
