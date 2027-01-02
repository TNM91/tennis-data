import type { TeamChatOption,TeamScope } from './team-room-data'
import type { PlayerChatInbox } from '../../lib/player-chats-contract'
import type { ConnectionIntent } from './player-connection-cards'
import { savedPlayerMatches } from './chat-player-matches'
import { bindTabSearch } from './tab-search'
import { html } from './html'
import { bindTeamChatAvatars,teamChatAvatarHtml } from './team-chat-icon'
import { privateTeamRoomId,teamLeagueLabel } from '../../lib/private-team-contract'
import {openChatVisibilityMenu} from './chat-visibility-menu'
import type { ChatUnread } from './chat-unread'
import type { CoachInboxSearch } from './coach-chats-inbox'
import { coachChatInitials } from './coach-chats-data'
import websiteUi from '../generated/website-ui.json'
import { nativeActionIcon } from './native-action-icons'
import { chatTimestamp } from '../../lib/chat-timestamp'
import {Capacitor} from '@capacitor/core'
import {Haptics,ImpactStyle} from '@capacitor/haptics'

type Entry = {
  key: string; title: string; subtitle: string; icon?: string; activity?: string
  unread?: boolean; searchText?: string; searchSubtitle?: string; initials?: string
  open: (trigger:HTMLButtonElement) => void; visibilityKey?:string; parentKey?:string; team?:TeamScope
}
type Preferences = { sort: 'sections' | 'recent'; pinned: string[]; hidden?:string[] }
export type ChatInboxFilters = { query: string; unreadOnly: boolean; teamsOnly?:boolean; returnToTools?:string; searchLimit?:number }
type CoachSearch = { snapshot: () => CoachInboxSearch; open: (id:string,trigger:HTMLButtonElement) => void;
  setPins: (keys:readonly string[],toggle:(key:string)=>void) => void;
  setHidden?: (keys:readonly string[],hide:(key:string)=>void) => void }
const searchWords = (value:string) => value.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
const activityTime = new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'})
const activityDay = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'})
const activityPastYear = new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'})
const activityExact = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})

function recentActivityTime(value:string|undefined,today:Date,yesterday:Date){
  if(!value)return ''
  const date=new Date(value)
  if(!Number.isFinite(date.getTime()))return ''
  let label:string
  if(date.toDateString()===today.toDateString())label=activityTime.format(date)
  else if(date.toDateString()===yesterday.toDateString())label='Yesterday'
  else label=(date.getFullYear()===today.getFullYear()?activityDay:activityPastYear).format(date)
  const exact=activityExact.format(date)
  return `<time datetime="${html(value)}" title="${html(exact)}"><span class="sr-only">Last message: </span>${html(label)}</time>`
}

export const teamInboxKey = (scope: TeamScope) => JSON.stringify(['team',scope.teamName,scope.leagueName,scope.flight])
export const playerInboxKey = (id: string) => 'chat:'+id
export const teamRoomInboxKey = (id: string) => 'team-chat:'+id

// Keep the return point in this visit only. Never retain the old DOM, previews,
// messages or a roster snapshot when the app rechecks access to a room.
type InboxPlace={key:string;top:number;channel:boolean}
function inboxButtons(host:HTMLElement,key:string){
  return Array.from(host.querySelectorAll<HTMLButtonElement>('[data-organized-open],[data-open-team-chat]'))
    .filter(button=>button.dataset.focusKey===key)
}
export function teamInboxPlace(host:HTMLElement,scope:TeamScope):InboxPlace|undefined{
  const key=scope.chatRoomId?teamRoomInboxKey(scope.chatRoomId):teamInboxKey(scope)
  const button=inboxButtons(host,key).find(b=>b.getClientRects().length)
  if(button)return {key,top:button.getBoundingClientRect().top,channel:!!button.closest('.chats-team-channels')}
}
export function restoreTeamPlace(host:HTMLElement,place:InboxPlace){
  const rows=inboxButtons(host,place.key)
  if(place.channel){
    const drawer=rows.find(row=>row.closest('.chats-team-channels'))?.closest<HTMLDetailsElement>('details')
    if(drawer&&!drawer.closest('[hidden]'))drawer.open=true
  }
  const button=rows.find(b=>b.getClientRects().length)
  if(!button)return false
  button.focus({preventScroll:true})
  const bottom=document.querySelector('.app-navigation')?.getBoundingClientRect().top??innerHeight
  const rect=button.getBoundingClientRect()
  const top=Math.max(12,Math.min(place.top,bottom-rect.height-12))
  window.scrollBy(0,rect.top-top)
  return true
}
export const teamChatVisibilityKey=(scope:TeamScope)=>scope.chatRoomId?teamRoomInboxKey(scope.chatRoomId):privateTeamRoomId(scope.leagueName)?teamRoomInboxKey(privateTeamRoomId(scope.leagueName)):teamInboxKey(scope)
export const coachInboxKey = (id: string) => 'coach:'+id

export function chatInboxOrder(owner: string) {
  const key = 'tenaceiq:chat-inbox-order:v1:'+owner
  let current: Preferences = {sort:'sections',pinned:[]}
  // The enabled flag and snippets live only in this instance of Chats.
  const snippets=new Map<string,{at:bigint;body:string}>()
  let previews=false
  try {
    const saved = JSON.parse(localStorage.getItem(key)??'null')
    if (saved?.sort==='sections'||saved?.sort==='recent') {
      const savedPins: unknown[] = Array.isArray(saved.pinned) ? saved.pinned : []
      const pinned = savedPins.filter((id):id is string=>typeof id==='string'&&id.length<=640)
      const hidden=Array.isArray(saved.hidden)?[...new Set(saved.hidden.filter((id:unknown):id is string=>typeof id==='string'&&id.length<=640))].slice(0,1000) as string[]:[]
      current = {sort:saved.sort,pinned:[...new Set(pinned)].slice(0,30),...(hidden.length?{hidden}:{})}
    }
  } catch { /* A blocked device store still allows in-session preferences. */ }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(current)) } catch { /* Preferences remain available in the current session. */ }
  }
  return {
    read:()=>current,
    previews:()=>previews,
    setPreviews(on:boolean){previews=on;snippets.clear()},
    remember(id:string,last?:{body:string;createdAt:string}){
      snippets.delete(id)
      if(!previews||!id.startsWith('chat:')||!last)return
      const at=chatTimestamp(last.createdAt)
      const body=last.body.replace(/\s+/g,' ').trim()
      if(at===null||!body||/@|:\/\/|www\.|tenaceiq\.|(?:\d[ ().+-]*){7}/i.test(body))return
      if(snippets.size>=30)snippets.delete(snippets.keys().next().value!)
      const chars=Array.from(body)
      snippets.set(id,{at,body:chars.length>72?chars.slice(0,71).join('')+'…':body})
    },
    preview(id:string,activity?:string){
      const last=snippets.get(id)
      if(!last||!activity||last.at!==chatTimestamp(activity))return ''
      return last.body
    },
    sort(value:Preferences['sort']) { current={...current,sort:value}; save() },
    toggle(id:string) {
      current={...current,pinned:current.pinned.includes(id)?current.pinned.filter(item=>item!==id):[id,...current.pinned].slice(0,30)}
      save()
      if(Capacitor.isNativePlatform()&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        void Haptics.impact({style:ImpactStyle.Light}).catch(()=>{})
    },
    hide(id:string){if(!id||id.length>640)return;snippets.delete(id);current={...current,hidden:[...new Set([...(current.hidden??[]),id])].slice(-1000)};save()},
    restore(id:string){const hidden=(current.hidden??[]).filter(key=>key!==id);current={sort:current.sort,pinned:current.pinned,...(hidden.length?{hidden}:{})};save()},
  }
}

export function orderedChatInbox(entries: Entry[], order: Preferences) {
  const index = new Map(entries.map(entry=>[entry.key,entry]))
  const pinned = order.pinned.flatMap(key=>index.get(key)??[])
  const pinnedKeys = new Set(order.pinned)
  const recent = entries.filter(entry=>!pinnedKeys.has(entry.key)).map(entry=>({
    entry, time:entry.activity ? chatTimestamp(entry.activity) : null,
  })).sort((a,b)=>{
    if(a.time===b.time)return a.entry.title.localeCompare(b.entry.title)
    if(a.time===null)return 1
    if(b.time===null)return -1
    return a.time>b.time?-1:1
  }).map(({entry})=>entry)
  return {pinned,recent}
}

export function mountChatInboxOrder(
  host: HTMLElement, teamOptions: TeamChatOption[], preferences: ReturnType<typeof chatInboxOrder>,
  load: () => Promise<PlayerChatInbox>, openPlayer: (id:string,trigger:HTMLButtonElement) => void,
  openTeam: (scope:TeamScope,tools?:boolean) => void,
  filters: ChatInboxFilters, coach: CoachSearch, refreshSources: () => Promise<unknown>,
  openContact: (intent:ConnectionIntent,trigger:HTMLButtonElement)=>void,
) {
  const pinned = host.querySelector<HTMLElement>('[data-chats-pinned]')!
  const recent = host.querySelector<HTMLElement>('[data-chats-recent]')!
  const recentList = recent.querySelector('ul')!
  const recentRefresh = recent.querySelector<HTMLButtonElement>('[data-recent-refresh]')!
  const recentStatus = recent.querySelector<HTMLElement>('[role="status"]')!
  const conversations = host.querySelector<HTMLElement>('[data-chats-players]')!
  const teamsSection = host.querySelector<HTMLElement>('#chats-team-inbox')!
  const coachSection = host.querySelector<HTMLElement>('[data-coach-chats]')!
  const results = host.querySelector<HTMLElement>('[data-chats-find]')!
  const matchesList=results.querySelector<HTMLElement>('[data-chat-matches]')!
  const moreChats=results.querySelector<HTMLButtonElement>('[data-more-chats]')!
  const heading = results.querySelector<HTMLElement>('h2')!
  const search = host.querySelector<HTMLInputElement>('#chat-inbox-search')!
  const unreadOnly = host.querySelector<HTMLButtonElement>('[data-inbox-unread]')!
  const teamsOnly=host.querySelector<HTMLButtonElement>('[data-inbox-teams]')!
  const teamTools=results.querySelector<HTMLElement>('[data-team-shortcuts]')!
  const scope=host.querySelector<HTMLElement>('#chat-search-scope')!
  const clear=results.querySelector<HTMLButtonElement>('[data-inbox-clear]')!
  const addContact=results.querySelector<HTMLButtonElement>('[data-inbox-contacts]')!
  const saved=savedPlayerMatches(results.querySelector<HTMLElement>('.chat-player-matches')!,searchWords,openContact)
  const retry = results.querySelector<HTMLButtonElement>('[data-inbox-retry]')!
  const status = results.querySelector<HTMLElement>('[role="status"]')!
  const sort = host.querySelector<HTMLSelectElement>('[data-chat-inbox-order]')!
  const toolbar = sort.closest<HTMLElement>('.chats-inbox-toolbar')!
  const hiddenToggle=host.querySelector<HTMLButtonElement>('[data-chat-inbox-hidden]')
  const previewToggle=host.querySelector<HTMLButtonElement>('[data-chat-previews]')!
  const previewInfo=host.querySelector<HTMLElement>('#chat-preview-info')!
  let showHidden=false,visibilityMenu:ReturnType<typeof openChatVisibilityMenu>|null=null
  const signal = new AbortController()
  const alive = () => sort.isConnected && !signal.signal.aborted
  const teamRows = Array.from(teamsSection.querySelectorAll<HTMLElement>('[data-chat-team-row]'))
  const teamEntries = teamOptions.map((team):Entry=>({
    key:teamInboxKey(team),visibilityKey:teamChatVisibilityKey(team),title:team.teamName,activity:team.activityAt,
    subtitle:[teamLeagueLabel(team),team.flight].filter(Boolean).join(' · '),searchText:'General',
    searchSubtitle:['General',teamLeagueLabel(team),team.flight].filter(Boolean).join(' · '),icon:team.teamLogoUrl,
    team,open:()=>openTeam(team),
  }))
  teamRows.forEach((row,index)=>{
    const button=row.querySelector<HTMLButtonElement>('[data-open-team-chat]')
    if(button&&teamEntries[index])button.dataset.focusKey=teamEntries[index].key
  })
  let players: Entry[] = []
  let teamChats: Entry[][] = []
  let playerRequest:Promise<void>|null = null
  let refreshRequest:Promise<void>|null = null
  let pendingPlayerRefresh=false
  let playerStatus: 'loading'|'ready'|'unavailable' = 'loading'
  let refreshing = false
  let summary: ChatUnread|null = null
  let teamUnread = new Map<string, number>()
  let generalUnread = new Map<string, number>()
  const renderedLists = new WeakMap<HTMLElement,string>()
  search.value=filters.query
  const syncClear=bindTabSearch(search,{live:true,signal:signal.signal})
  function hiddenBy(entry:Entry,keys:ReadonlySet<string>){
    return keys.has(entry.visibilityKey??entry.key)||!!entry.parentKey&&keys.has(entry.parentKey)
  }
  function visibility(entry:Entry,trigger:HTMLElement){
    if(!alive()||visibilityMenu?.isOpen())return
    const hidden=hiddenBy(entry,new Set(preferences.read().hidden))
    visibilityMenu=openChatVisibilityMenu(entry.title,hidden,trigger,alive,()=>{
      visibilityMenu=null
      if(hidden){preferences.restore(entry.visibilityKey??entry.key);if(entry.parentKey)preferences.restore(entry.parentKey)}
      else preferences.hide(entry.visibilityKey??entry.key)
      paint();search.focus({preventScroll:true})
    })
  }
  function pinButton(entry:Entry,isPinned:boolean){
    return `<button type="button" class="secondary chat-pin" data-organized-pin aria-label="${html((isPinned?'Unpin ':'Pin ')+entry.title)}" aria-pressed="${isPinned}">${nativeActionIcon('pin')}</button>`
  }
  function fillList(list:HTMLElement,entries:Entry[],pins:ReadonlySet<string>,nested=false){
    const today=new Date(),yesterday=new Date(today)
    yesterday.setDate(today.getDate()-1)
    const markup=entries.map(entry=>{
      let avatar=teamChatAvatarHtml(entry.title,entry.icon)
      if(entry.initials)avatar=`<span class="chats-team-avatar" aria-hidden="true">${html(entry.initials)}</span>`
      else if(nested&&!entry.icon)avatar=`<span class="chats-team-avatar chat-team-channel-icon" aria-hidden="true">${websiteUi.icons.teams}</span>`
      const timestamp=recentActivityTime(entry.activity,today,yesterday)
      const snippet=!showHidden&&!entry.unread&&playerStatus==='ready'?preferences.preview(entry.key,entry.activity):''
      const subtitle=nested?timestamp:`<span class="chats-row-meta"><span>${html(entry.subtitle)}</span>${timestamp}</span>`
        +(snippet?`<span class="chat-last-message">${html(snippet)}</span>`:'')
      const action=filters.teamsOnly&&entry.team
        ?`<button type="button" class="secondary chat-pin chat-team-tools" data-organized-tools aria-label="${html('Open team tools for '+entry.title+' · '+entry.subtitle)}"><span aria-hidden="true">${nativeActionIcon('settings')}</span>Tools</button>`
        :`<button type="button" class="secondary chat-pin chat-more-options" data-organized-options aria-label="${html('Chat options for '+entry.title)}">⋯</button>`
      return `<li class="chat-organized-row"><button type="button" class="secondary chats-team-card" data-organized-open>
        ${avatar}<span class="chats-team-copy"><strong>${html(entry.title)}</strong>${subtitle}</span>
        <span class="chat-unread-badge" data-organized-unread hidden></span><span aria-hidden="true">›</span>
        </button>${showHidden?`<button type="button" class="secondary chat-pin" data-organized-restore aria-label="${html('Restore '+entry.title+' to chats')}">${nativeActionIcon('back')}</button>`:pinButton(entry,pins.has(entry.key))+action}</li>`
    }).join('')
    const unchanged=renderedLists.get(list)===markup
    if(!unchanged){list.innerHTML=markup;renderedLists.set(list,markup)}
    list.querySelectorAll<HTMLLIElement>('li').forEach((row,index)=>{
      const open = row.querySelector<HTMLButtonElement>('[data-organized-open]')!
      const entry=entries[index]
      open.dataset.focusKey=entry.key
      open.onclick=()=>entry.open(open)
      const pin=row.querySelector<HTMLButtonElement>('[data-organized-pin]')
      if(pin){pin.dataset.focusKey=entry.key;pin.onclick=()=>toggle(entry.key)}
      const options=row.querySelector<HTMLButtonElement>('[data-organized-options],[data-organized-restore]')
      if(options){options.dataset.focusKey=entry.key;options.onclick=()=>visibility(entry,options)}
      const tools=row.querySelector<HTMLButtonElement>('[data-organized-tools]')
      if(tools){
        tools.dataset.focusKey=entry.key
        tools.onclick=()=>{
          if(!alive()||!tools.isConnected||!entry.team)return
          filters.returnToTools=entry.key
          openTeam(entry.team,true)
        }
      }
    })
    if(!unchanged)bindTeamChatAvatars(list)
  }
  function section(element:HTMLElement,entries:Entry[],pins:ReadonlySet<string>){
    element.hidden=entries.length===0
    fillList(element.querySelector('ul')!,entries,pins)
  }
  function paintUnread(){
    const unread=new Map(players.filter(entry=>entry.unread).map(entry=>[entry.key,'New']))
    for(const [key,count] of teamUnread) if(count)unread.set(key,count===100?'99+':String(count))
    if(summary?.coach?.available){
      for(const {id,unread:count} of summary.coach.connections)if(count)unread.set(coachInboxKey(id),count===100?'99+':String(count))
    }
    for(const button of host.querySelectorAll<HTMLButtonElement>('[data-organized-open]')){
      const badge=button.querySelector<HTMLElement>('[data-organized-unread]')!
      const key=button.dataset.focusKey!
      const count=button.closest('[data-chats-find]')?generalUnread.get(key):undefined
      badge.textContent=count===undefined?unread.get(key)??'':count===100?'99+':String(count||'')
      badge.hidden=!badge.textContent
      if(badge.textContent && badge.textContent!=='New')badge.setAttribute('aria-label',badge.textContent+' unread messages')
      else badge.removeAttribute('aria-label')
    }
  }
  function coachEntries(snapshot:CoachInboxSearch):Entry[]{
    const counts=new Map(summary?.coach?.connections.map(connection=>[connection.id,connection]))
    return snapshot.connections.map(connection=>({
      key:coachInboxKey(connection.id),title:connection.name,initials:coachChatInitials(connection.name),
      subtitle:connection.role==='coach'?'Your player':connection.name==='Your coach'?'Coach chat':'Your coach',
      searchText:'coach player',activity:counts.get(connection.id)?.activityAt,
      unread:Boolean(counts.get(connection.id)?.unread),
      open:trigger=>coach.open(connection.id,trigger),
    }))
  }
  function hasUnread(entry:Entry){
    return entry.unread||Boolean(generalUnread.get(entry.key)??teamUnread.get(entry.key))
  }
  function searchResults(entries:Entry[],query:string[],order:ReturnType<typeof preferences.read>){
    const matches=entries.flatMap(entry=>{
      const title=searchWords([entry.title,entry.subtitle,entry.searchText].filter(Boolean).join(' ')).join(' ')
      if(!query.every(word=>title.includes(word))||filters.unreadOnly&&!hasUnread(entry))return []
      return [{...entry,subtitle:filters.teamsOnly&&entry.team?entry.subtitle:entry.searchSubtitle??entry.subtitle}]
    })
    const ordered=orderedChatInbox(matches,order)
    return [...ordered.pinned,...ordered.recent]
  }
  const pinSelector='[data-organized-pin],[data-chat-pin-team],[data-organized-options],[data-team-hide],[data-organized-restore]'
  const openSelector='[data-organized-open],[data-coach-chat]'
  function toggle(key:string) {
    if (!alive()) return
    preferences.toggle(key)
    paint()
    Array.from(host.querySelectorAll<HTMLButtonElement>(pinSelector))
      .find(button=>button.dataset.focusKey===key&&button.getClientRects().length)?.focus()
  }
  function paint(){
    if(!alive())return
    const focused=document.activeElement
    const focusedKey=focused instanceof HTMLButtonElement&&host.contains(focused)?focused.dataset.focusKey:null
    const focusedSelector=focused instanceof HTMLButtonElement&&focused.matches('[data-organized-tools]')?'[data-organized-tools]':
      focused instanceof HTMLButtonElement&&focused.matches(openSelector)?openSelector:pinSelector
    const words=searchWords(filters.query)
    const teams=!!filters.teamsOnly
    const finding=teams||showHidden||words.length>0||filters.unreadOnly
    const order=preferences.read(), grouped=order.sort==='sections'
    const hidden=new Set(order.hidden),pins=new Set(order.pinned)
    const isHidden=(entry:Entry)=>hiddenBy(entry,hidden)
    const coachSnapshot=coach.snapshot()
    const allEntries=[...teamEntries,...teamChats.flat(),...players,...coachEntries(coachSnapshot)]
    const entries=allEntries.filter(entry=>(!teams||entry.team||entry.parentKey)&&isHidden(entry)===showHidden)
    // Count the same visible conversations as the Unread filter, never a team's aggregate twice.
    const count=words.length||showHidden?0:entries.filter(hasUnread).length
    const badge=unreadOnly.querySelector<HTMLElement>('[data-unread-total]')
    if(badge){
      badge.hidden=!count
      badge.textContent=count>99?'99+':String(count||'')
      if(count)unreadOnly.setAttribute('aria-description',count+(count===1?' unread chat':' unread chats'))
      else unreadOnly.removeAttribute('aria-description')
    }
    const {pinned:favorite,recent:available}=finding?{pinned:[],recent:[]}:orderedChatInbox(entries,order)
    teamsSection.hidden=finding||!grouped
    coachSection.hidden=finding||!grouped&&coachSnapshot.connections.length>0
    results.hidden=!finding
    toolbar.hidden=finding&&!showHidden
    if(hiddenToggle){
      hiddenToggle.textContent=showHidden?'Back to chats':'Hidden'
      hiddenToggle.setAttribute('aria-label',showHidden?'Back to chats':'Hidden chats')
      hiddenToggle.setAttribute('aria-pressed',String(showHidden))
    }
    unreadOnly.setAttribute('aria-pressed',String(filters.unreadOnly))
    teamsOnly.setAttribute('aria-pressed',String(teams))
    teamTools.hidden=!teams
    clear.hidden=showHidden||(!teams&&!filters.unreadOnly)
    search.placeholder=teams?'Search teams':showHidden?'Hidden chats':filters.unreadOnly?'Unread chats':'Chats or players'
    scope.textContent=teams?'Search teams and team rooms.':showHidden?'Search hidden chats.':
      filters.unreadOnly?'Search unread chats.':'Search conversations, teams and saved players.'
    sort.parentElement!.hidden=showHidden
    previewToggle.hidden=showHidden
    previewToggle.setAttribute('aria-pressed',String(preferences.previews()))
    previewInfo.hidden=finding||!preferences.previews()
    sort.value=order.sort
    section(pinned,favorite,pins)
    recent.hidden=finding||grouped
    fillList(recentList,recent.hidden?[]:available,pins)
    const loading=playerStatus==='loading'||coachSnapshot.status==='loading'
    const incomplete=playerStatus==='unavailable'||coachSnapshot.status==='unavailable'||summary===null||summary.coach?.available===false
    recentRefresh.disabled=refreshing
    let recentMessage=''
    if(refreshing)recentMessage='Refreshing chats…'
    else if(loading&&!available.length)recentMessage='Loading chats…'
    else if(!loading&&incomplete)recentMessage='Some chats couldn’t be checked.'
    else if(!loading&&!available.length)recentMessage='No unpinned chats.'
    if(recentStatus.textContent!==recentMessage)recentStatus.textContent=recentMessage
    section(conversations,!finding&&grouped?players.filter(entry=>!isHidden(entry)&&!pins.has(entry.key)):[],pins)
    coach.setPins(order.pinned,toggle)
    coach.setHidden?.(order.hidden??[],key=>{const entry=allEntries.find(entry=>entry.key===key);if(entry)visibility(entry,document.activeElement instanceof HTMLElement?document.activeElement:search)})
    const canFindPlayers=!showHidden&&!teams&&!filters.unreadOnly&&words.length>0
    const savedCount=saved.show(canFindPlayers?words:[])
    if(finding){
      const matched=searchResults(entries,words,order)
      results.toggleAttribute('data-players-only',!!savedCount&&!matched.length)
      heading.textContent=teams?'Team chats':showHidden?'Hidden chats':words.length?'Search results':'Unread chats'
      const count=matched.length===1?'1 chat found':`${matched.length} chats found`
      const summaryText=[matched.length?count:'',savedCount?`${savedCount} saved player${savedCount===1?'':'s'}`:''].filter(Boolean).join(' · ')
      let report=summaryText
      if(teams){
       if(!summary)report='Some team rooms couldn’t be checked.'
       else if(!matched.length)report=words.length?'No team chats match your search.':
        filters.unreadOnly?'No unread team chats.':'Create a team or join with a captain’s invite.'
      }else if(loading)report=summaryText?summaryText+' · Checking more chats…':'Finding chats…'
      else if(incomplete)report=[summaryText,'Some chats couldn’t be checked.'].filter(Boolean).join(' · ')
      else if(matched.length&&coachSnapshot.more)report+=' · Search includes your latest coach connections.'
      else if(!summaryText)report=showHidden?'No hidden chats match the conversations loaded here.':
       coachSnapshot.more?'No matches in the chats loaded here.':words.length?'No chats match your search.':'You’re all caught up.'
      if(!showHidden&&filters.unreadOnly&&words.length&&!matched.length&&!incomplete&&!loading&&!coachSnapshot.more){
       report=teams?'No unread team chats match. Turn off Unread to include read messages.':'No unread chats match. Turn off Unread to include read messages.'
      }
      if(status.textContent!==report)status.textContent=report
      retry.hidden=teams?summary!==null:!incomplete||loading
      addContact.hidden=!canFindPlayers||!!savedCount||!!matched.length||incomplete||loading
      // A broad search should surface saved players without scrolling through
      // every team and group first. Keep the expanded range on Back.
      const limit=words.length?(filters.searchLimit??(savedCount?3:8)):matched.length
      const remaining=matched.length-limit
      fillList(matchesList,matched.slice(0,limit),pins)
      moreChats.hidden=remaining<=0
      if(remaining>0){
       moreChats.textContent='Show '+Math.min(12,remaining)+' more '+(remaining===1?'chat':'chats')
       moreChats.onclick=()=>{
        if(!alive())return
        filters.searchLimit=limit+12
        paint()
        matchesList.querySelectorAll<HTMLButtonElement>('[data-organized-open]')[limit]?.focus()
       }
      }else moreChats.onclick=null
    }else if(matchesList.childElementCount){
      fillList(matchesList,[],pins)
      moreChats.onclick=null
      moreChats.hidden=true
    }
    const today=new Date(),yesterday=new Date(today)
    yesterday.setDate(today.getDate()-1)
    teamRows.forEach((row,index)=>{
      const entry=teamEntries[index], pin=row.querySelector<HTMLButtonElement>('[data-chat-pin-team]')!
      const meta=row.querySelector<HTMLElement>('.chats-team-copy>span')!
      const details='<span>'+html(entry.subtitle)+'</span>'+recentActivityTime(entry.activity,today,yesterday)
      if(renderedLists.get(meta)!==details){
        meta.className='chats-row-meta'
        meta.innerHTML=details
        renderedLists.set(meta,details)
      }
      row.toggleAttribute('data-chat-hidden',isHidden(entry))
      let options=row.querySelector<HTMLButtonElement>('[data-team-hide]')
      if(!options){options=document.createElement('button');options.type='button';options.className='secondary chat-pin chat-more-options';options.setAttribute('data-team-hide','');options.textContent='⋯';pin.parentElement!.append(options)}
      options.setAttribute('aria-label','Chat options for '+entry.title);options.dataset.focusKey=entry.key
      options.onclick=()=>visibility(entry,options!)
      const isPinned=order.pinned.includes(entry.key)
      pin.parentElement!.toggleAttribute('data-team-pinned',isPinned)
      pin.setAttribute('aria-label',(isPinned?'Unpin ':'Pin ')+entry.title)
      pin.setAttribute('aria-pressed',String(isPinned))
      pin.dataset.focusKey=entry.key
      pin.onclick=()=>toggle(entry.key)
      const chats=teamChats[index]??[]
      const nested=row.querySelector<HTMLUListElement>('[data-team-channels]')!
      const visibleChats=chats.filter(chat=>!isHidden(chat)&&!pins.has(chat.key))
      nested.parentElement!.hidden=visibleChats.length===0
      nested.parentElement!.querySelector('summary')!.textContent=isPinned?`${entry.title} chats`:'Team chats'
      fillList(nested,visibleChats,pins,true)
      row.toggleAttribute('data-team-pinned',isPinned&&visibleChats.length===0)
    })
    paintUnread()
    if(focusedKey&&(document.activeElement!==focused||!focused?.getClientRects().length)){
      const replacement=Array.from(host.querySelectorAll<HTMLButtonElement>(focusedSelector))
        .find(button=>button.dataset.focusKey===focusedKey&&button.getClientRects().length)
      ;(replacement??search).focus({preventScroll:true})
    }
  }
  function paintActivity(){
   if(!alive())return
   // Leave the newest row in view when the reader is at the top of Recent.
   if(recent.hidden||recentList.getBoundingClientRect().top>=0){paint();return}
   const rows=Array.from(recentList.querySelectorAll<HTMLButtonElement>('[data-organized-open]'))
   const visible=rows.flatMap(row=>{
    const bounds=row.getBoundingClientRect()
    return bounds.bottom>0&&bounds.top<window.innerHeight?[{key:row.dataset.focusKey,top:bounds.top}]:[]
   })
   paint()
   const updated=new Map(Array.from(recentList.querySelectorAll<HTMLButtonElement>('[data-organized-open]'),row=>[row.dataset.focusKey,row]))
   for(const anchor of visible){
    const row=updated.get(anchor.key)
    if(!row)continue
    const delta=row.getBoundingClientRect().top-anchor.top
    if(Math.abs(delta)>=1)window.scrollBy(0,delta)
    break
   }
  }
  const refresh=()=>{
   if(playerRequest)return playerRequest
   playerStatus='loading'
   paint()
   playerRequest=load().then(inbox=>{
    if(!alive())return
    playerStatus='ready'
    saved.update(inbox)
    players=inbox.rooms.map(room=>({
      key:playerInboxKey(room.id),title:room.title,subtitle:room.group?'Group chat':'Direct message',
      icon:room.logo,unread:room.unread,activity:room.activityAt,open:button=>openPlayer(room.id,button),
    }))
    paintActivity()
   }).catch(()=>{
    if(!alive())return
    playerStatus='unavailable'
    saved.update(null)
    paintActivity()
   }).finally(()=>{
    playerRequest=null
    if(pendingPlayerRefresh&&alive()){
     pendingPlayerRefresh=false
     void refresh()
    }
   })
   return playerRequest
  }
  sort.addEventListener('change',()=>{preferences.sort(sort.value==='recent'?'recent':'sections');paint()}, {signal:signal.signal})
  previewToggle.addEventListener('click',()=>{preferences.setPreviews(!preferences.previews());paint()},{signal:signal.signal})
  hiddenToggle?.addEventListener('click',()=>{delete filters.searchLimit;showHidden=!showHidden;paint();heading.focus({preventScroll:true})},{signal:signal.signal})
  search.addEventListener('input',()=>{delete filters.searchLimit;filters.query=search.value.slice(0,160);paint()},{signal:signal.signal})
  unreadOnly.addEventListener('click',()=>{delete filters.searchLimit;filters.unreadOnly=!filters.unreadOnly;paint()},{signal:signal.signal})
  teamsOnly.addEventListener('click',()=>{
    delete filters.searchLimit
    filters.teamsOnly=!filters.teamsOnly
    showHidden=false
    paint()
  },{signal:signal.signal})
  clear.addEventListener('click',()=>{
    delete filters.searchLimit
    filters.teamsOnly=false
    filters.query=search.value=''
    syncClear()
    filters.unreadOnly=false
    paint()
    search.focus()
  },{signal:signal.signal})
  function refreshAll(manual=false){
    if(!alive())return
    if(refreshRequest)return refreshRequest
    const returnFocus=manual&&document.activeElement===recentRefresh
    refreshing=manual
    refreshRequest=Promise.allSettled([refreshSources(),refresh()]).then(()=>{
     refreshing=false
     refreshRequest=null
     paintActivity()
     if(returnFocus&&alive()&&!recent.hidden&&document.activeElement===document.body)recentRefresh.focus({preventScroll:true})
    })
    return refreshRequest
  }
  retry.addEventListener('click',()=>{search.focus();void refreshAll(true)},{signal:signal.signal})
  recentRefresh.addEventListener('click',()=>void refreshAll(true),{signal:signal.signal})
  paint()
  void refresh()
  return {
   dispose:()=>{signal.abort();visibilityMenu?.dispose()},
   refreshAfterConversation(){
    if(playerRequest)pendingPlayerRefresh=true
    else void refresh()
   },
   refreshAll,refreshCoach:paintActivity,updateUnread(value:ChatUnread|null){
    if(!alive())return
    summary=value
    const counts=new Map(value?.teams.map(team=>[teamInboxKey(team),team]))
    for(const entry of teamEntries){
      const activity=counts.get(entry.key)?.activityAt
      if(activity!==undefined)entry.activity=activity??undefined
    }
    teamUnread=new Map(Array.from(counts,([key,team])=>[key,team.unread]))
    generalUnread=new Map(Array.from(counts,([key,team])=>[key,team.generalUnread??team.unread]))
    teamChats=teamOptions.map((team,index)=>{
      const detail=counts.get(teamEntries[index].key)
      return (detail?.rooms??[]).map(chat=>{
        const key=teamRoomInboxKey(chat.id)
        teamUnread.set(key,chat.unread)
        return {
          key,parentKey:teamChatVisibilityKey(team),title:chat.name,subtitle:team.teamName,
          searchText:[teamLeagueLabel(team),team.flight].join(' '),
          searchSubtitle:[team.teamName,teamLeagueLabel(team),team.flight].filter(Boolean).join(' · '),
          icon:chat.logo??team.teamLogoUrl,activity:chat.activityAt,
          open:()=>openTeam({...team,chatRoomId:chat.id}),
        }
      })
    })
    paintActivity()
  } }
}
