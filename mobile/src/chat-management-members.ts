import type {ChatManagement} from '../../lib/chat-management-contract'
import {html} from './html'

type Member=ChatManagement['members'][number]
export type ChatMemberFind={query:string;filter:'all'|'current'|'removed'}
const fold=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim()
const filters=[['all','All'],['current','In chat'],['removed','Removed']] as const

function visibleMembers(members:Member[],owner:string,state:ChatMemberFind){
 const words=fold(state.query).split(/\s+/).filter(Boolean)
 return members.filter(member=>(state.filter==='all'||member.removed===(state.filter==='removed'))&&words.every(word=>fold(member.name+(member.id===owner?' You':'')).includes(word)))
}
function memberRows(members:Member[],owner:string,disabled:boolean){
 return members.map(member=>`<li data-management-member-row="${member.id}" data-member-removed="${member.removed}"><span class="chat-sheet-member-avatar" aria-hidden="true">${html(Array.from(member.name.trim())[0]?.toUpperCase()||'?')}</span><span class="chat-management-person"><strong>${html(member.name)}</strong><small>${member.removed?'Removed from chat':member.id===owner?'You':'In chat'}</small></span>${member.canRemove?`<button type="button" class="secondary" data-management-member="${member.id}" data-member-action="remove" ${disabled?'disabled':''}>Remove<span class="sr-only"> ${html(member.name)}</span></button>`:member.canRestore?`<button type="button" class="secondary" data-management-member="${member.id}" data-member-action="restore" ${disabled?'disabled':''}>Add back<span class="sr-only"> ${html(member.name)}</span></button>`:''}</li>`).join('')
}
export function chatMemberFinderHtml(details:ChatManagement,state:ChatMemberFind,busy:boolean){
 const removed=details.members.filter(member=>member.removed).length,counts={all:details.members.length,current:details.members.length-removed,removed},disabled=busy?'disabled':''
 const tools=details.members.length>6||Boolean(state.query.trim())||state.filter!=='all'
 return `<section class="chat-management-finder" aria-label="Chat members"><header><h3>Members</h3><button type="button" class="secondary" data-management-refresh aria-label="Refresh members" ${disabled}>Refresh</button></header>${tools?`<label class="chat-management-search">Find a member<input type="search" data-management-search value="${html(state.query)}" maxlength="80" placeholder="Search names" autocomplete="off" autocapitalize="none" spellcheck="false" aria-controls="chat-management-members" aria-describedby="chat-management-member-status" ${disabled}></label><div class="chat-management-filters" role="group" aria-label="Filter chat members">${filters.map(([value,label])=>`<button type="button" class="secondary" data-member-filter="${value}" aria-pressed="${state.filter===value}" ${disabled}>${label} <span>${counts[value]}</span></button>`).join('')}</div><div class="chat-management-results"><p id="chat-management-member-status" data-management-member-status role="status" tabindex="-1"></p><button type="button" class="secondary" data-management-clear ${disabled}>Clear filters</button></div>`:'<p id="chat-management-member-status" class="sr-only" data-management-member-status role="status" tabindex="-1"></p>'}<ul class="chat-management-members" id="chat-management-members"></ul><p data-management-member-empty hidden></p></section>`
}
export function mountChatMemberFinder(dialog:HTMLDialogElement,details:ChatManagement,owner:string,state:ChatMemberFind,busy:boolean,ready:()=>boolean,choose:(button:HTMLButtonElement)=>void){
 const input=dialog.querySelector<HTMLInputElement>('[data-management-search]'),list=dialog.querySelector<HTMLElement>('.chat-management-members')
 if(!list)return
 const clear=dialog.querySelector<HTMLButtonElement>('[data-management-clear]'),status=dialog.querySelector<HTMLElement>('[data-management-member-status]')!,empty=dialog.querySelector<HTMLElement>('[data-management-member-empty]')!
 function update(){
  const visible=visibleMembers(details.members,owner,state)
  list!.innerHTML=memberRows(visible,owner,busy)
  const summary=state.query.trim()||state.filter!=='all'?`${visible.length} of ${details.members.length} shown`:`${details.members.length} ${details.members.length===1?'member':'members'}`
  if(status.textContent!==summary)status.textContent=summary
  empty.hidden=visible.length>0
  empty.textContent=state.query.trim()?'No members match. Try another name or clear the filters.':state.filter==='removed'?'No removed members.':state.filter==='current'?'No members are currently in this chat.':'No members are listed.'
  if(clear)clear.hidden=!state.query.trim()&&state.filter==='all'
  dialog.querySelectorAll<HTMLButtonElement>('[data-member-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.memberFilter===state.filter)))
  list!.querySelectorAll<HTMLButtonElement>('[data-management-member]').forEach(button=>{button.onclick=()=>{if(ready()&&button.isConnected&&!button.disabled)choose(button)}})
 }
 if(input)input.oninput=()=>{if(ready()&&input.isConnected){state.query=input.value.slice(0,80);update()}}
 dialog.querySelectorAll<HTMLButtonElement>('[data-member-filter]').forEach(button=>{button.onclick=()=>{
  const value=button.dataset.memberFilter
  if(!ready()||!button.isConnected||button.disabled||!filters.some(([filter])=>filter===value))return
  state.filter=value as ChatMemberFind['filter'];update();button.focus({preventScroll:true})
 }})
 if(clear&&input)clear.onclick=()=>{if(!ready()||!clear.isConnected||clear.disabled)return;state.query='';state.filter='all';input.value='';update();input.focus({preventScroll:true})}
 update()
}
