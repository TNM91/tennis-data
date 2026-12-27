import {fixtureId,readReviewedNextMatch,type ReviewedNextMatch} from './team-fixtures-contract'
import {isTeamMatchChoice,type TeamMatchChoice} from './team-match-replies-contract'
import {seasonRows,type SeasonRow} from './team-season-contract'
import {readSeasonShare,readSharedLineups,type SharedSeasonLineup,type ShareSeasonLineup} from './team-season-lineups'

export type SeasonAnswer={id:string;expected:ReviewedNextMatch;previous:TeamMatchChoice|null;choice:TeamMatchChoice}
export type SeasonLink={kind:'connect'|'disconnect';contactId:string;memberId:string}
export type DeskChange={kind:'desk'}|SeasonLink|{kind:'invite-status';contactId:string;invited:boolean}|ShareSeasonLineup
export type FeedChange={kind:'feed'}|{kind:'rotate'|'revoke';stamp:string|null}
export type HubChange=DeskChange|FeedChange|{kind:'answers';answers:SeasonAnswer[]}
export type SeasonMember={id:string;name:string}
export type SeasonContact={id:string;player:string;memberId:string|null;hasEmail:boolean;invited:boolean}
export type SeasonDesk={
 sharedLineups?:SharedSeasonLineup[]
 contacts:SeasonContact[]
 members:SeasonMember[]
 replies:{memberId:string;matchId:string;choice:TeamMatchChoice}[]
 rows:SeasonRow[]
}
function object(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)
}
export function readHubChange(raw:unknown):HubChange|null{
 if(!object(raw))return null
 const {kind,stamp,contactId,memberId,invited,answers}=raw
 const fields=Object.keys(raw).length
 if(kind==='sync-lineup'||kind==='approve-lineup')return readSeasonShare(raw)
 if(fields===1&&(kind==='desk'||kind==='feed'))return {kind}
 if(fields===2&&(kind==='rotate'||kind==='revoke')&&(fixtureId(stamp)||kind==='rotate'&&stamp===null))return {kind,stamp}
 if(fields===3&&fixtureId(contactId)){
  if((kind==='connect'||kind==='disconnect')&&fixtureId(memberId))return {kind,contactId,memberId}
  if(kind==='invite-status'&&typeof invited==='boolean')return {kind,contactId,invited}
 }
 if(fields!==2||kind!=='answers'||!Array.isArray(answers)||answers.length<1||answers.length>52)return null
 const selected=new Map<string,SeasonAnswer>()
 for(const item of answers){
  if(!object(item)||Object.keys(item).length!==4)return null
  const {id,previous,choice}=item
  const expected=readReviewedNextMatch(item.expected)
  if(!fixtureId(id)||selected.has(id)||!expected||!isTeamMatchChoice(choice)||previous===choice||
     previous!==null&&!isTeamMatchChoice(previous))return null
  selected.set(id,{id,previous,expected,choice})
 }
 return {kind,answers:[...selected.values()]}
}
export function isCaptainChange(change:HubChange):change is DeskChange{
 return ['desk','connect','disconnect','invite-status','sync-lineup','approve-lineup'].includes(change.kind)
}
export function readSeasonDesk(data:unknown):SeasonDesk{
 const error=Error('Could not verify this roster.')
 if(!object(data)||!Array.isArray(data.contacts)||data.contacts.length>150||!Array.isArray(data.members)||!Array.isArray(data.replies))throw error
 const rows=seasonRows(data.rows),ids=new Set<string>(),contactsSeen=new Set<string>(),linked=new Set<string>()
 const members=data.members.map(m=>{
  if(!object(m)||!fixtureId(m.id)||ids.has(m.id)||typeof m.name!=='string'||!m.name.trim())throw error
  ids.add(m.id)
  return {id:m.id,name:m.name}
 })
 const contacts=data.contacts.map(c=>{
  if(!object(c)||!fixtureId(c.id)||contactsSeen.has(c.id)||typeof c.player!=='string'||typeof c.hasEmail!=='boolean'||
   typeof c.invited!=='boolean'||c.memberId!==null&&(!fixtureId(c.memberId)||!ids.has(c.memberId)||linked.has(c.memberId)))throw error
  contactsSeen.add(c.id)
  if(c.memberId)linked.add(c.memberId)
  return {id:c.id,player:c.player,memberId:c.memberId,invited:c.invited,hasEmail:c.hasEmail}
 })
 const seen=new Set<string>(),matches=new Set(rows.map(r=>r.id))
 const replies=data.replies.map(r=>{
  if(!object(r)||!fixtureId(r.memberId)||!ids.has(r.memberId)||!fixtureId(r.matchId)||!matches.has(r.matchId)||
   !isTeamMatchChoice(r.choice)||seen.has(r.memberId+r.matchId))throw error
  seen.add(r.memberId+r.matchId)
  return {matchId:r.matchId,memberId:r.memberId,choice:r.choice}
 })
 const sharedLineups=data.sharedLineups===undefined?undefined:readSharedLineups(data.sharedLineups,matches,ids)
 return {contacts,members,replies,rows,...(sharedLineups?{sharedLineups}:{})}
}
