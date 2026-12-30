import type {ConnectionCard,PlayerChatInbox} from '../../lib/player-chats-contract'
import {html} from './html'
import {teamChatAvatarHtml} from './team-chat-icon'
import type {PersonalInviteNames} from './personal-invite-names'

export function newConnections(inbox?:PlayerChatInbox|null){
  return inbox?.connections?.history.filter(link=>link.player&&!link.seen).flatMap(link=>{
    const player=inbox.contacts.find(person=>person.id===link.player)
    return player?[{...player,invite:link.id}]:[]
  })??[]
}

export type ConnectionIntent={id:string;invite?:string;plan:boolean}

// Keep the name and the action attached to the same verified inbox snapshot.
export function showConnectionUpdate(host:HTMLElement,inbox:PlayerChatInbox|null,
  openContacts:(trigger:HTMLButtonElement)=>void,open:(request:ConnectionIntent)=>void){
  const updates=newConnections(inbox),next=updates[0]
  host.hidden=!next
  if(!next){host.replaceChildren();return}
  const name=html(next.name)
  const markup=`<button type="button" class="secondary" data-connection-alert>
    ${teamChatAvatarHtml(next.name)}
    <span><small>${updates.length===1?'New connection':updates.length+' new connections'}</small>
    <strong><bdi>${name}</bdi> accepted your invitation</strong></span><span aria-hidden="true">›</span>
    </button>
    <div><button type="button" class="secondary" data-connection-message aria-label="Message ${name}">Message</button>
    <button type="button" class="secondary" data-connection-plan aria-label="Plan a hit with ${name}">Plan a hit</button></div>`
  if(host.dataset.invite===next.invite&&host.dataset.count===String(updates.length)&&
    host.querySelector('bdi')?.textContent===next.name&&host.childElementCount)return
  host.dataset.invite=next.invite
  host.dataset.count=String(updates.length)
  host.innerHTML=markup
  const header=host.querySelector<HTMLButtonElement>('[data-connection-alert]')!
  header.onclick=()=>openContacts(header)
  for(const button of host.querySelectorAll<HTMLButtonElement>('[data-connection-message],[data-connection-plan]')){
    button.onclick=()=>{if(button.isConnected)open({id:next.id,invite:next.invite,plan:button.hasAttribute('data-connection-plan')})}
  }
}

export function connectionAlerts(inbox?:PlayerChatInbox|null){
  const updates=newConnections(inbox)
  if(!updates.length)return ''
  const next=updates[0]
  return `<section class="connection-alert" aria-label="Invitation accepted">
    <small>NEW CONNECTION${updates.length>1?' · '+updates.length:''}</small>
    <strong dir="auto">${html(next.name)} accepted your invitation</strong>
    <div><button type="button" class="secondary" data-player-direct="${html(next.id)}">Message</button>
    <button type="button" class="secondary" data-plan-player="${html(next.id)}">Plan a hit</button>
    <button type="button" class="secondary" data-connection-seen="${html(next.invite)}">Dismiss</button></div></section>`
}

export function connectionHistory(inbox:PlayerChatInbox|null|undefined,names:PersonalInviteNames){
  const history=inbox?.connections?.history
  if(!history?.length)return ''
  return [true,false].map(accepted=>{
    const rows=history.filter(item=>!!item.player===accepted)
    if(!rows.length)return ''
    return `<details class="personal-links connection-history"><summary>${accepted?'Accepted':'Expired'} · ${rows.length}</summary>
    ${rows.map(item=>{
      const player=inbox?.contacts.find(p=>p.id===item.player)
      const name=html(player?.name||names.get(item.id)||'Invite '+item.id.slice(0,6).toUpperCase())
      const date=html(new Date(item.expiresAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}))
      return `<div class="connection-past">
        <span><strong dir="auto">${name}</strong><small>${player?'Connected':'Expired '+date}</small></span>
        ${player?`<button type="button" class="secondary" data-player-direct="${html(player.id)}" aria-label="Message ${name} from invitations">Message</button>`:
          `<button type="button" class="secondary" data-renew-link="${html(item.id)}" aria-label="Invite ${name} again">Invite again</button>`}
      </div>`
    }).join('')}</details>`
  }).join('')
}

export function playerSummary(card?:ConnectionCard){
  if(!card)return 'Message'
  if(card.matching==='matched')return 'You picked the same time'
  if(card.matching==='invited')return 'Wants to compare times'
  if(card.matching==='waiting')return 'Waiting for a time'
  if(card.matching==='different')return 'No overlap yet'
  return [card.favorite?'★ Favorite':'',card.tiq?'TiQ '+card.tiq.toFixed(1):'',
    card.played?card.played+(card.played===1?' match':' matches'):''].filter(Boolean).join(' · ')||'Message'
}

export function playerTools(card?:ConnectionCard){
  if(!card)return ''
  const id=html(card.id)
  const played=card.played===1?'1 match together':card.played+' matches together'
  const last=card.lastPlayed?' · Last played '+html(new Date(card.lastPlayed).toLocaleDateString(undefined,{month:'short',day:'numeric'})):''
  return `<section class="connection-card">
    <strong>${played}${last}</strong><small>From exhibitions you scored</small>
    ${card.tiq?`<p>Shared TiQ · ${card.tiq.toFixed(1)} / 10</p>`:''}
    <div><button type="button" class="secondary" data-connection-star="${id}" aria-pressed="${card.favorite}">
      ${card.favorite?'★ Remove favorite':'☆ Add favorite'}</button>
    <button type="button" class="secondary" data-connection-tiq="${id}">${card.shared?'Update my TiQ':'Share my TiQ'}</button>
    ${card.shared?`<button type="button" class="secondary" data-connection-hide="${id}">Hide my TiQ (${card.shared.toFixed(1)})</button>`:''}</div>
    <small>${card.shared?'Only the score you shared appears on your card.':'Your TiQ stays private until you share it with this player.'}</small>
  </section>`
}
