import type {PlayerChatInbox} from '../../lib/player-chats-contract'
import {html} from './html'
import {chatInviteArtwork,chatSheetButtonIcon} from './chat-sheet-ui'
import {newConnections} from './player-connection-cards'
import {teamChatAvatarHtml} from './team-chat-icon'
import './first-hit.css'

export function contactSearch(query:string){
 return `<div class="player-chat-hub-search tool-query"><label class="sr-only" for="player-hub-search">Find a contact</label>
  <input id="player-hub-search" type="search" maxlength="100" autocomplete="off" enterkeyhint="done" placeholder="Find a contact" value="${html(query)}">
  <button class="secondary" type="button" data-hub-clear data-clear-query aria-label="Clear search" hidden>Clear</button></div>
  <p class="player-chat-hub-search-status" data-hub-search-status aria-live="polite" aria-atomic="true"></p>`
}

// Present the existing invitation and hit actions together. Opening this sheet
// or checking a link never creates a chat, picks a contact or sends an offer.
export function firstHitMarkup(inbox:PlayerChatInbox,query:string,picker:string,links:string,share:string,firstWeek=true){
 const fresh=new Set(newConnections(inbox).map(person=>person.id))
 const people=[...inbox.contacts].sort((a,b)=>Number(fresh.has(b.id))-Number(fresh.has(a.id)))
 const ready=people.length>0
 const title=ready?'Choose a partner':links?'Waiting to connect':'Invite a friend'
 const hint=ready?'Offer up to three times at one club. Your partner picks one.':
  links?'When your friend accepts, choose a club and offer times to play.':
  'Share one private link. Your friend can join for free, then you can pick a club and time together.'
 const players=ready?`${people.length>4||query?contactSearch(query):''}
  <ul class="first-hit-players">${people.map(person=>`<li data-hub-contact-name="${html(person.name)}">
   <button class="secondary" type="button" data-plan-player="${html(person.id)}" aria-label="Plan a hit with ${html(person.name)}">
    ${teamChatAvatarHtml(person.name)}
    <span><strong dir="auto">${html(person.name)}</strong>${fresh.has(person.id)?'<small>Just connected</small>':''}</span>
    <span>Plan a hit <span aria-hidden="true">›</span></span>
   </button></li>`).join('')}</ul>`:''
 const invite=`<div class="first-hit-invite" role="group" aria-label="Invite a player">${picker}
  <button type="button" ${picker?'class="secondary"':''} data-player-invite>${chatSheetButtonIcon('plane')}Create invite link</button></div>`
 return `<div class="first-hit" role="region" aria-label="${firstWeek?'First hit':'Hitting partners'}">
   ${share||`${chatInviteArtwork('player')}
    <div class="first-hit-copy"><small>${firstWeek?'STEP '+(ready?2:1)+' OF 2':'PRIVATE INVITE'}</small><h3>${title}</h3><p>${hint}</p></div>`}
   ${links?'<button type="button" class="secondary" data-player-refresh-contacts>Check for replies</button>':''}
   ${players}
   ${links}
   ${share?'':ready||links?`<details class="first-hit-more"><summary>Invite someone else</summary>${invite}</details>`:invite}
  </div>`
}
