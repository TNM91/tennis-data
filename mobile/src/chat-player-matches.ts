import type {PlayerChatInbox} from '../../lib/player-chats-contract'
import {html} from './html'
import {teamChatAvatarHtml} from './team-chat-icon'
import type {ConnectionIntent} from './player-connection-cards'

/** Only use the signed-in player's current inbox. A name is never a chat or recipient ID. */
export function savedPlayerMatches(host:HTMLElement,words:(value:string)=>string[],
 open:(intent:ConnectionIntent,trigger:HTMLButtonElement)=>void){
 type Player={id:string;name:string;search:string;favorite:boolean;invite?:string}
 const firstPage=3,batch=12
 let players:Player[]=[],last='',previousQuery='',limit=firstPage,count=0,dirty=false
 function update(inbox:PlayerChatInbox|null){
  dirty=true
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
  if(previousQuery===key&&!dirty)return count
  if(previousQuery!==key)limit=firstPage
  dirty=false
  previousQuery=key
  // Prefer complete names and word starts. Keep favorites first within a tie.
  const term=query.join(' ')
  const exact:Player[]=[],prefix:Player[]=[],partial:Player[]=[]
  if(term)for(const player of players){
   if(player.search===term)exact.push(player)
   else if(query.every(word=>player.search.startsWith(word)||player.search.includes(' '+word)))prefix.push(player)
   else if(query.every(word=>player.search.includes(word)))partial.push(player)
  }
  const matches=[...exact,...prefix,...partial]
  count=matches.length
  host.hidden=!matches.length
  const list=(people:Player[])=>'<ul role="list">'+people.map(person=>{
   const name=html(person.name)
   return `<li><button type="button" class="secondary" data-message-saved="${html(person.id)}" aria-label="Message ${name}" aria-haspopup="dialog">
    ${teamChatAvatarHtml(person.name)}<span><strong><bdi>${name}</bdi></strong><small>${person.favorite?'★ Favorite · ':''}Message</small></span></button>
    <button type="button" class="secondary" data-plan-saved aria-label="Plan a hit with ${name}" aria-haspopup="dialog">Plan a hit</button></li>`
  }).join('')+'</ul>'
  const remaining=count-limit
  const markup=count?`<h3>Saved players</h3>${list(matches.slice(0,limit))}
   ${remaining>0?`<button type="button" class="secondary search-more" data-more-players>Show ${Math.min(remaining,batch)} more ${remaining===1?'player':'players'}</button>`:''}`:''
  if(last!==markup){host.innerHTML=markup;last=markup}
  const more=host.querySelector<HTMLButtonElement>('[data-more-players]')
  if(more)more.onclick=()=>{
   if(!more.isConnected||!host.contains(more))return
   const next=limit
   limit+=batch
   dirty=true
   show(query)
   host.querySelectorAll<HTMLButtonElement>('[data-message-saved]')[next]?.focus()
  }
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
