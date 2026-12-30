import type {PlayerChatInbox} from '../../lib/player-chats-contract'
import {listedHittingClub} from '../../lib/hitting-clubs'
import type {SavedCourts} from './explore-saved-courts'
import {html} from './html'

export function quickClub(saved:SavedCourts){
 return listedHittingClub(saved.home)??saved.favorites.map(listedHittingClub).find(Boolean)
}

// Compare a pair only when both players have shared a rating with one another.
// A favorite or a previous match is enough to offer a plan without sharing TiQ.
export function quickPartner(inbox:PlayerChatInbox|null|undefined,owner:string){
 if(!inbox?.connections)return
 const cards=new Map(inbox.connections.cards.map(card=>[card.id,card]))
 const options=inbox.contacts.flatMap(contact=>{
  const card=cards.get(contact.id)
  if(!card||contact.id===owner)return []
  const gap=card.tiq&&card.shared?Math.abs(card.tiq-card.shared):Infinity
  const level=gap<=.5
  if(!level&&!card.favorite&&!card.played)return []
  const reason=[card.favorite?'Favorite':'',level?'Similar shared TiQ':'',
   card.played?card.played+(card.played===1?' match together':' matches together'):''].filter(Boolean).slice(0,2).join(' · ')
  return [{contact,reason,rank:(card.favorite?4:0)+(level?2-gap:0)+(card.played?1:0),played:card.played}]
 })
 return options.sort((a,b)=>b.rank-a.rank||b.played-a.played)[0]
}

export function quickPlayMarkup(inbox:PlayerChatInbox|null|undefined,owner:string){
 const pick=quickPartner(inbox,owner)
 if(!pick)return ''
 const name=html(pick.contact.name)
 return `<section class="quick-play" aria-label="Quick Play">
  <small>QUICK PLAY</small><h3><bdi>${name}</bdi></h3>
  <p>${html(pick.reason)}</p>
  <button type="button" class="secondary" data-quick-player="${html(pick.contact.id)}" aria-label="Review a time with ${name}">Review a time <span aria-hidden="true">›</span></button>
 </section>`
}
