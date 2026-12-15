import {chatSheetHeader,chatSheetIdentity} from './chat-sheet-ui'

export function openChatVisibilityMenu(title:string,hidden:boolean,trigger:HTMLElement,current:()=>boolean,change:()=>void){
 const dialog=document.createElement('dialog');dialog.className='chat-post-dialog chat-management-dialog native-chat-sheet';dialog.setAttribute('aria-label','Chat visibility')
 let disposed=false
 const dispose=()=>{if(disposed)return;disposed=true;dialog.remove()}
 const close=()=>{dispose();if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 dialog.innerHTML=`${chatSheetHeader(hidden?'Restore chat':'Hide chat','YOUR CHATS','visibility')}${chatSheetIdentity(title,'Visibility on this device')}<p>${hidden?'Show this conversation in Chats again. This does not rejoin a conversation you left.':'Remove this conversation from your Chats on this device. You stay joined and may still receive alerts. You can restore it from Hidden chats.'}</p><button type="button" data-visibility-change>${hidden?'Restore to chats':'Hide from my chats'}</button>`
 dialog.querySelector('[data-visibility-close]')!.addEventListener('click',close)
 dialog.querySelector('[data-visibility-change]')!.addEventListener('click',()=>{if(disposed||!current())return;dispose();change()})
 dialog.oncancel=event=>{event.preventDefault();close()};document.body.append(dialog);dialog.showModal();dialog.querySelector<HTMLElement>('h2')?.focus()
 return {dispose,isOpen:()=>!disposed}
}
