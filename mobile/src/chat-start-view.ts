import websiteUi from '../generated/website-ui.json'
import {nativeActionIcon} from './native-action-icons'

type ChatStart='chat'|'create'|'join'
const choices=[
 {action:'chat',title:'New chat',detail:'Message a player or start a group.',icon:websiteUi.icons.teams},
 {action:'create',title:'Create a team',detail:'Bring your team’s chats and practices together.',icon:nativeActionIcon('members')},
 {action:'join',title:'Join team',detail:'Use an invite from your captain.',icon:nativeActionIcon('plane')},
] as const

export function openChatStart(current:()=>boolean,choose:(action:ChatStart)=>void,closed:()=>void){
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog native-chat-sheet chat-start-dialog'
 dialog.setAttribute('aria-label','New chat or team')
 let disposed=false
 const dispose=()=>{if(disposed)return;disposed=true;dialog.remove()}
 const close=()=>{if(disposed)return;dispose();closed()}
 dialog.innerHTML=`<header class="chat-sheet-heading"><div class="chat-sheet-heading-copy"><span class="chat-sheet-eyebrow">Chats</span><h2 tabindex="-1">New chat or team</h2></div><button type="button" class="secondary chat-sheet-close" data-start-close>Close</button></header>
 <div class="chat-start-choices" role="group" aria-label="Chat and team actions">${choices.map(({action,title,detail,icon})=>`<button type="button" class="secondary" data-chat-start-choice="${action}" aria-labelledby="chat-start-${action}" aria-describedby="chat-start-${action}-detail"><span class="chat-start-symbol" aria-hidden="true">${icon}</span><span class="chat-start-copy"><strong id="chat-start-${action}">${title}</strong><span id="chat-start-${action}-detail">${detail}</span></span><span class="chat-start-chevron" aria-hidden="true">›</span></button>`).join('')}</div>`
 dialog.querySelector('[data-start-close]')!.addEventListener('click',close)
 for(const choice of choices)dialog.querySelector(`[data-chat-start-choice="${choice.action}"]`)!.addEventListener('click',()=>{if(disposed||!current())return;dispose();choose(choice.action)})
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
 document.body.append(dialog);dialog.showModal();dialog.querySelector<HTMLElement>('h2')!.focus({preventScroll:true})
 return {dispose,close,isOpen:()=>!disposed}
}
