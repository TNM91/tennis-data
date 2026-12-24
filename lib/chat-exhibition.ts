import { readHitTime } from './chat-hit-contract'
import { listedHittingClub } from './hitting-clubs'
import { updateTimestamp } from './native-updates-contract'
import { teamChatMessageId } from './team-chat-cursor'
import { inferTiqBestOfThreeWinner } from './tiq-scoring'

export const exhibitionHeader = 'X-TenAceIQ-Exhibitions'
type Target = { room:string; id:string }
export type ExhibitionAction = Target & (
  | { action:'exhibition_create'; spots:2|4; date:string; time:string; clubId:string }
  | { action:'exhibition_reply'; playing:boolean }
  | { action:'exhibition_sub'; opening:string }
  | { action:'exhibition_cancel'|'exhibition_clear' }
  | { action:'exhibition_score'; partner:string|null; score:string }
)
export type Exhibition = {
  id:string; startsAt:string; upcoming:boolean; clubId:string; spots:2|4
  playing:boolean|null; count:number; players:{id:string;name:string}[]
  opening?:string; requested?:boolean
  result:{score:string;partner:string|null;wins:number;losses:number}|null
}

// One completed set is a valid casual match. Longer matches use the existing
// best-of-three validator, including a deciding match tiebreak.
export function exhibitionScore(raw:unknown) {
  if (typeof raw!=='string'||raw.length>64||!/^[-–0-9 ,]+$/.test(raw)) return null
  const score=raw.trim().replace(/–/g,'-').replace(/ *- */g,'-').split(/[, ]+/).join(', ')
  if (!/^[0-9]{1,2}-[0-9]{1,2}(, [0-9]{1,2}-[0-9]{1,2}){0,2}$/.test(score)) return null
  if (/^(6-[0-4]|[0-4]-6|7-[56]|[56]-7)$/.test(score)) return {score,won:score[0]>score[2]}
  const winner=inferTiqBestOfThreeWinner(score)
  return winner ? {score,won:winner==='A'} : null
}

export function parseExhibitionAction(row:Record<string,unknown>):ExhibitionAction|null {
  const {action,id,room,spots,playing,partner}=row
  if (typeof action!=='string'||!action.startsWith('exhibition_')) return null
  if (!teamChatMessageId(id)||!teamChatMessageId(room)) throw Error('Choose a group match.')
  const target={id:id.toLowerCase(),room:room.toLowerCase()}
  const size=Object.keys(row).length
  if (action==='exhibition_create'&&size===7&&(spots===2||spots===4)) return {action,...target,spots,...readHitTime(row)}
  if (action==='exhibition_reply'&&size===4&&typeof playing==='boolean') return {action,...target,playing}
  if (action==='exhibition_sub'&&size===4&&teamChatMessageId(row.opening)) return {action,...target,opening:row.opening.toLowerCase()}
  if ((action==='exhibition_cancel'||action==='exhibition_clear')&&size===3) return {action,...target}
  if (action==='exhibition_score'&&size===5&&(partner===null||teamChatMessageId(partner))) {
    const result=exhibitionScore(row.score)
    if (result) return {action,...target,partner:partner?.toLowerCase()??null,score:result.score}
  }
  throw Error('Check the exhibition details.')
}

function invalid():never { throw Error('Refresh the group to see the latest match.') }
function count(value:unknown):value is number {
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0
}
export function readExhibitions(value:unknown):Exhibition[] {
  if (!Array.isArray(value)||value.length>6) invalid()
  const seen=new Set<string>()
  return value.map((card,index)=>{
    if (!card||typeof card!=='object') invalid()
    const {id,startsAt,upcoming,clubId,spots,playing,count:filled,players,result}=card as Record<string,unknown>
    if (!teamChatMessageId(id)||seen.has(id)||!updateTimestamp(startsAt)||typeof upcoming!=='boolean'||(upcoming&&index!==0)||
        typeof clubId!=='string'||!listedHittingClub(clubId)||(spots!==2&&spots!==4)||
        (playing!==null&&typeof playing!=='boolean')||!count(filled)||filled>spots||
        !Array.isArray(players)||players.length>filled||(!upcoming&&(!playing||players.length!==spots))||
        new Set(players.map(p=>p?.id)).size!==players.length) invalid()
    seen.add(id)
    const roster=players.map(player=>{
      if (!teamChatMessageId(player?.id)||typeof player.name!=='string'||!player.name.trim()||player.name.length>100) invalid()
      return {id:player.id,name:player.name}
    })
    const match:Exhibition={id,startsAt,upcoming,clubId,spots,playing,count:filled,players:roster,result:null}
    if (card.opening!=null) {
      if (!upcoming||filled>=spots||!teamChatMessageId(card.opening)||typeof card.requested!=='boolean') invalid()
      match.opening=card.opening
      match.requested=card.requested
    }
    if (result===null) return match
    if (upcoming||!result||typeof result!=='object') invalid()
    const {partner,score,wins,losses}=result as Record<string,unknown>
    if ((partner!==null&&!teamChatMessageId(partner))||(spots===2?partner!==null:!roster.some(p=>p.id===partner))||
        typeof score!=='string'||exhibitionScore(score)?.score!==score||!count(wins)||!count(losses)||wins+losses===0) invalid()
    match.result={partner,score,wins,losses}
    return match
  })
}
