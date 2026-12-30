import type {PlayerChatInbox} from '../../lib/player-chats-contract'
import {html} from './html'
import {teamChatAvatarHtml} from './team-chat-icon'
import type {ConnectionIntent} from './player-connection-cards'

/** Only use the signed-in player's current inbox. A name is never a chat or recipient ID. */
export function savedPlayerMatches(host:HTMLElement,words:(value:string)=>string[],
 open:(intent:ConnectionIntent,trigger:HTMLButtonElement)=>void){
 type Player={id:string;name:string;search:string;favorite:boolean;invite?:string}
 let players:Player[]=[],last='',previousQuery='',count=0
 function update(inbox:PlayerChatInbox|null){
  previousQuery=''
  const favorites=new Set(inbox?.connections?.cards.filter(card=>card.favorite).map(card=>card.id))
  const invites=new Map<string,string>()
  for(const item of inbox?.connections?.history??[]){
   if(item.player&&!item.seen&&!invites.has(item.player))invites.set(item.player,item.id)
  }
  players=(inbox?.contacts??[]).map(({id,name})=>({
   id,name,search:words(name).join(' '),favorite:favorites.has(id),invite:invites.get(id),
  })).sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name))
 }
 function show(query:string[]){
  const key=JSON.stringify(query)
  if(previousQuery===key)return count
  previousQuery=key
  const matches=query.length?players.filter(player=>query.every(word=>player.search.includes(word))):[]
  count=matches.length
  host.hidden=!matches.length
  const list=(people:Player[])=>'<ul role="list">'+people.map(person=>{
   const name=html(person.name)
   return `<li><button type="button" class="secondary" data-message-saved="${html(person.id)}" aria-label="Message ${name}" aria-haspopup="dialog">
    ${teamChatAvatarHtml(person.name)}<span><strong><bdi>${name}</bdi></strong><small>${person.favorite?'★ Favorite · ':''}Message</small></span></button>
    <button type="button" class="secondary" data-plan-saved aria-label="Plan a hit with ${name}" aria-haspopup="dialog">Plan a hit</button></li>`
  }).join('')+'</ul>'
  const markup=matches.length?`<h3>Saved players</h3>${list(matches.slice(0,3))}
   ${matches.length>3?`<details><summary>Show ${matches.length-3} more</summary>${list(matches.slice(3))}</details>`:''}`:''
  if(last!==markup){host.innerHTML=markup;last=markup}
  host.querySelectorAll('li').forEach((row,index)=>{
   const {id,invite}=matches[index]
   for(const button of row.querySelectorAll('button')){
    button.onclick=()=>{
     if(button.isConnected&&host.contains(button))open({id,invite,plan:button.hasAttribute('data-plan-saved')},button)
    }
   }
  })
  return matches.length
 }
 return {update,show}
}
