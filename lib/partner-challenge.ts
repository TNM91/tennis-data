import {teamChatMessageId} from './team-chat-cursor'
import {practiceEventId} from './practice-completion-contract'

export type PartnerVote={practice:string;event:string;revision:string;action:'count'|'remove'}
export type ChallengeState={
 revision:string;mine:boolean;partner:boolean;status:'early'|'finish'|'ready'|'used'|'closed'
 streak:number;best:number;thisWeek:boolean
}
const invalid=()=>Error('Check your partner challenge.')
function fields(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid()
 return raw as Record<string,unknown>
}
function weeks(n:unknown){
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)throw invalid()
 return n
}
export function challengeBest(raw:unknown){return weeks(fields(raw).best)}
export function readChallenge(raw:unknown):ChallengeState{
 const {revision,mine,partner,status,streak,best,thisWeek}=fields(raw)
 if(!teamChatMessageId(revision)||typeof mine!=='boolean'||typeof partner!=='boolean'||typeof thisWeek!=='boolean'||
  status!=='early'&&status!=='finish'&&status!=='ready'&&status!=='used'&&status!=='closed')throw invalid()
 const run=weeks(streak),peak=weeks(best)
 if(run>peak||thisWeek&&!run)throw invalid()
 return {revision,mine,partner,status,streak:run,best:peak,thisWeek}
}
export function readPartnerVote(raw:unknown):PartnerVote{
 const input=fields(raw),{practice,event,revision,action}=input
 if(Object.keys(input).length!==4||!teamChatMessageId(practice)||!teamChatMessageId(revision)||
    action!=='count'&&action!=='remove')throw invalid()
 return {practice,event:practiceEventId(event),revision,action}
}
export function challengeQuery(query:URLSearchParams){
 if(query.size===1&&query.get('medals')==='1')return {action:'medals' as const}
 const practice=query.get('practice')
 if(query.size!==2||!teamChatMessageId(practice))throw invalid()
 return {action:'read' as const,practice,event:practiceEventId(query.get('event'))}
}
