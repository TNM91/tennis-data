import {lineupRecord} from './native-captain-lineup-contract'
import {teamChatMessageId} from './team-chat-cursor'

export const chatManagementPath='/api/mobile/first-party/chat-management'
export type ChatManagementAction={action:'delete'|'leave';room:string}|{action:'remove'|'restore';room:string;target:string}
export type ChatManagement={room:string;title:string;kind:'group'|'team'|'room'|'direct';canDelete:boolean;canLeave:boolean;canInvite:boolean;members:{id:string;name:string;removed:boolean;canRemove:boolean;canRestore:boolean}[]}
const id=(value:unknown)=>{if(!teamChatMessageId(value))throw Error('Choose a chat.');return value.toLowerCase()}
const name=(value:unknown)=>{if(typeof value!=='string'||!value.trim()||value.length>200||/\p{Cc}/u.test(value))throw Error('Chat details changed.');return value}
const flag=(value:unknown)=>{if(typeof value!=='boolean')throw Error('Chat access changed.');return value}
export function readChatManagementAction(value:unknown):ChatManagementAction{
 const row=lineupRecord(value),action=row.action
 if(action!=='delete'&&action!=='leave'&&action!=='remove'&&action!=='restore')throw Error('Choose a chat action.')
 const target=action==='remove'||action==='restore'
 if(Object.keys(row).sort().join(',')!==(target?'action,room,target':'action,room'))throw Error('Check the chat action.')
 return target?{action,room:id(row.room),target:id(row.target)}:{action,room:id(row.room)}
}
export function readChatManagement(value:unknown,room:string):ChatManagement{
 const row=lineupRecord(value)
 if(row.room!==room||!['group','team','room','direct'].includes(String(row.kind))||!Array.isArray(row.members)||row.members.length>250)throw Error('Chat access changed.')
 const members=row.members.map(value=>{const member=lineupRecord(value);return {id:id(member.id),name:name(member.name),removed:flag(member.removed),canRemove:flag(member.canRemove),canRestore:flag(member.canRestore)}})
 if(new Set(members.map(member=>member.id)).size!==members.length)throw Error('Chat members changed.')
 return {room:id(room),title:name(row.title),kind:row.kind as ChatManagement['kind'],canDelete:flag(row.canDelete),canLeave:flag(row.canLeave),canInvite:flag(row.canInvite),members}
}
export function chatManagementPrompt(details:ChatManagement,action:ChatManagementAction){
 if(action.room!==details.room)throw Error('Chat changed.')
 const member='target'in action?details.members.find(member=>member.id===action.target):undefined
 if(action.action==='delete'&&details.canDelete)return {title:'Delete '+(details.kind==='team'?'team chat':details.kind==='room'?'chat room':'group')+'?',detail:details.kind==='team'?'This closes General and its chat rooms for everyone. Saved league results are kept.':'This closes the conversation and removes it from everyone’s Chats.',button:'Delete for everyone'}
 if(action.action==='leave'&&details.canLeave)return {title:'Leave '+(details.kind==='team'?'team chat':details.kind==='room'?'chat room':'group')+'?',detail:'You’ll lose access to this conversation. The other members can keep chatting.',button:'Leave chat'}
 if(action.action==='remove'&&member?.canRemove)return {title:'Remove '+member.name+'?',detail:'They’ll lose access to this chat.'+(details.kind==='team'?' This also removes access to its rooms.':''),button:'Remove member'}
 if(action.action==='restore'&&member?.canRestore)return {title:'Add '+member.name+' back?',detail:'They’ll regain access to this chat. Team members keep their existing team role.',button:'Add member back'}
 throw Error('Your chat permissions changed. Refresh members.')
}
