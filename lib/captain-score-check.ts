import {formatCalendarDay} from './calendar-date'
import {readTeamCourtScore,teamCourtDefaults,teamResultOutcome,type TeamResultEntry} from './team-results-contract'
import {fixtureDate,fixtureId} from './team-fixtures-contract'
import {readTeamChatCursor} from './team-chat-cursor'

export const scoreCheckPrefix='Score check requested\n'
export const scoreCheckStates={
 pending:'Awaiting confirmation',confirmed:'Score confirmed',questioned:'Correction requested',superseded:'Score updated · Request closed',
} as const
export type ScoreCheckState=keyof typeof scoreCheckStates
export const isScoreCheckState=(value:unknown):value is ScoreCheckState=>typeof value==='string'&&Object.hasOwn(scoreCheckStates,value)

export type CaptainCheck = {
 chatId:string;messageId:string;before:string;opponent:string;name:string;date:string;won:number;lost:number
} & ({kind:'review'|'waiting'}|{kind:'correction';fixtureId:string;revision:string})

export function readCaptainChecks(value:unknown):CaptainCheck[]{
 const invalid=()=>Error('Score checks unavailable.')
 if(!Array.isArray(value)||value.length>21)throw invalid()
 const seen=new Set<string>()
 const label=(text:unknown,limit:number):text is string=>typeof text==='string'&&!!text.trim()&&text.length<=limit&&!/\p{Cc}/u.test(text)
 const tally=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=99
 return value.map((item):CaptainCheck=>{
  if(!item||typeof item!=='object')throw invalid()
  const {kind,chatId,messageId,before,name,opponent,date,won,lost,fixtureId:fixture,revision}=item
  if(!fixtureId(chatId)||!fixtureId(messageId)||seen.has(messageId)||!fixtureDate(date)||
     !readTeamChatCursor(before)||!label(name,100)||!label(opponent,160)||!tally(won)||!tally(lost)||won+lost===0)throw invalid()
  seen.add(messageId)
  const shared={chatId,messageId,before,name,opponent,date,won,lost}
  if(kind==='correction'&&fixtureId(fixture)&&fixtureId(revision))return {...shared,kind,fixtureId:fixture,revision}
  if(kind==='review'||kind==='waiting')return {...shared,kind}
  throw invalid()
 })
}
export function readScoreRequest(body:Record<string,unknown>){
 const {fixtureId:fixture,revision,target,full}=body
 if(Object.keys(body).length!==9||!fixtureId(fixture)||!fixtureId(revision)||!fixtureId(target)||typeof full!=='boolean')return null
 return {fixture,revision,target,full}
}

// Build both formats from this allowlist. No player IDs, private court notes or roster details.
export function recapData(team:string,{match,score}:TeamResultEntry) {
 if(!score)throw Error('Post the score before sharing a recap.')
 const outcome={wins:'Won',losses:'Lost',ties:'Tied'}[teamResultOutcome(score)]
 const tally=score.won+'–'+score.lost
 const title=team+' vs '+match.opponent
 const date=formatCalendarDay(match.date)
 const courts=(score.courtScores??[]).map((value,i)=>{
  const court=readTeamCourtScore(value)
  if(!court)throw Error('Check the posted score before sharing.')
  return {label:'Court '+(i+1),won:court.won,score:court.defaulted?teamCourtDefaults[court.score]:court.score}
 })
 return {title,date,outcome,tally,courts,opponent:match.opponent}
}
export type CaptainRecap=ReturnType<typeof recapData>

export function recapText(recap:CaptainRecap,full:boolean){
 const {title,date,outcome,tally,courts}=recap
 return [title,date,outcome+' '+tally+' on courts',...(full?courts.map(c=>c.label+'  ·  '+c.score):[])].join('\n')
}

export function scoreRequestText(team:string,entry:TeamResultEntry,full:boolean){
 const recap=recapData(team,entry)
 return scoreCheckPrefix+recapText(recap,full)+'\n\n'+team+' scores are listed first. Please confirm or request a correction.'
}
