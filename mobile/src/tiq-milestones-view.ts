import {medalHtml} from './practice-awards'
import {milestones} from './tiq-milestones'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'

export function milestoneHtml(owner:string,cards:readonly ReviewCard[],today:string,rows:readonly CountedPractice[]){
 const awards=milestones(owner,cards,today,rows)
 const count=awards.filter(a=>a.earned).length
 return `<details class="tiq-milestones"><summary>TiQ milestones · ${count} / ${awards.length}</summary>
  <p>Personal bests across both formats. Sync from Performance to keep them across devices.</p>
  ${awards.map(a=>`<div data-tiqa="${a.id}" data-unlocked="${a.earned}">
   ${medalHtml({id:a.id,tier:a.earned?'Gold':''})}
   <div><small>${a.earned?'Earned':'Goal'}</small><strong>${a.title}</strong><p>${a.detail}</p></div>
  </div>`).join('')}</details>`
}
