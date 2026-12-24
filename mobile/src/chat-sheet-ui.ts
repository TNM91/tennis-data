import {html} from './html'
import {nativeActionIcon} from './native-action-icons'

/** Shared presentation for chat access, member and visibility sheets. */
export function chatSheetHeader(title:string,eyebrow:string,close:'invite'|'management'|'visibility'|'team',disabled=false,pending=false){
 const control=close==='invite'?'id="captain-invite-close"':close==='team'?'id="team-invite-close"':close==='management'?'data-management-close':'data-visibility-close'
 return `<header class="chat-sheet-heading ${close==='invite'?'team-invite-heading':'chat-management-heading'}"><div class="chat-sheet-heading-copy"><span class="chat-sheet-eyebrow">${html(eyebrow)}</span><h2 tabindex="-1">${html(title)}</h2></div><button type="button" class="secondary chat-sheet-close" ${control} ${disabled?'disabled':''}>${pending?'Close and check later':'Close'}</button></header>`
}

export function chatInviteArtwork(kind:'player'|'group'|'team'){
 const scene={player:'bench-v1',group:'pennants-v2',team:'captain-v4'}[kind]
 return `<div class="chat-invite-art" aria-hidden="true">
  <img src="brand/tennis/${scene}.webp" width="1200" height="400" alt="">
  ${kind==='player'?'<img class="chat-invite-mark" src="brand/web/home-watermark.png" alt="">':''}
 </div>`
}

export function chatSheetIdentity(title:string,detail:string,kind:'members'|'profile'='members'){
 return `<div class="chat-sheet-identity"><span class="chat-sheet-emblem" aria-hidden="true">${nativeActionIcon(kind)}</span><div class="chat-sheet-identity-copy"><strong>${html(title)}</strong><span>${html(detail)}</span></div></div>`
}

export function chatSheetButtonIcon(kind:'plus'|'send'|'back'|'members'|'plane'){
 return `<span class="chat-sheet-button-icon" aria-hidden="true">${nativeActionIcon(kind)}</span>`
}
