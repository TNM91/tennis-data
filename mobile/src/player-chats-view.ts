import { App } from '@capacitor/app'
import {bindTabSearch} from './tab-search'
import { Capacitor,CapacitorHttp } from '@capacitor/core'
import { Clipboard } from '@capacitor/clipboard'
import {firstWeek} from './first-week'
import {firstHitMarkup,contactSearch} from './first-hit'
import {openHitGamePlan} from './hit-game-plan'
import {shareInvitation} from './team-contacts'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  newPlayerChatInvite,playerChatInviteHref,playerChatInviteToken,type PlayerChatAction,type PlayerChatInbox,type PlayerChatRoom,
} from '../../lib/player-chats-contract'
import { playerChatApiUrl,PlayerChatError,playerChatTransport } from '../../lib/player-chats-transport'
import { teamChatCursor,teamChatMessageId } from '../../lib/team-chat-cursor'
import { html } from './html'
import { scoreCheckStates } from '../../lib/captain-score-check'
import { openScoreReview } from './captain-score-review'
import { watchTeamChat } from './team-chat-live'
import { groupPracticeStart,validPracticeLead,weeklyPracticeHeader,weeklyStarts } from '../../lib/group-practice-contract'
import {bindPracticeJoin,practiceOverview,previewWeeks,selectPracticeDate,weeklyAttendance} from './group-practice-weeks'
import { bindPracticePoll,pollBuilder,practicePollCard,type Ballot } from './group-practice-poll'
import { chatHitCard,groupPracticeCard,newGroupPracticeDraft,type ChatHitDraft,type GroupPracticeDraft } from './group-practice-card'
import {chatHitEvent,openPracticeCalendar,practiceClub,practiceEvent,samePracticeSlot,type PracticeCalendarCopy} from './group-practice-calendar'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { chatHitChangesHeader, chatHitsHeader, hitOption } from '../../lib/chat-hit-contract'
import { hittingPlanStart } from '../../lib/hitting-plan'
import { bindHitTimes, hitDraftIssue, type HitPick } from './chat-hit-times'
import { hitCalendarForChat } from './chat-hit-calendar'
import {chatHitOccurrence,type CalendarOccurrence} from './calendar-data'
import {matchButton,quickClub,quickPartner,quickPlayMarkup} from './quick-play'
import {openPartnerTimes} from './partner-times-view'
import {partnerTimesHeader} from '../../lib/partner-times'
import { openCourtDirections } from './explore-court-directions'
import { readSavedCourts } from './explore-saved-courts'
import { chatIconHeaders, firstPartyBuild } from './build-scope'
import { bindTeamChatAvatars,chatIconChange,openChatIconEditor,teamChatAvatarHtml } from './team-chat-icon'
import { bindChatIconSupport, chatIconSupportHtml } from './chat-media-rights'
import { chatInboxOrder,playerInboxKey } from './chat-inbox-order'
import {openChatManagement} from './chat-management'
import {openChatVisibilityMenu} from './chat-visibility-menu'
import {chatInviteArtwork,chatSheetButtonIcon,chatSheetHeader,chatSheetIdentity} from './chat-sheet-ui'
import {reportAdvice,reportReasons} from './chat-safety-copy'
import {nativeActionIcon} from './native-action-icons'
import websiteUi from '../generated/website-ui.json'
import './conversation-layout.css'
import {activeInvitesMarkup,bindInviteNames,openPersonalInvite,phoneInvitationButton} from './personal-invitations'
import {connectionAlerts,connectionHistory,newConnections,playerSummary,playerTools,type ConnectionIntent} from './player-connection-cards'
import {loadTiqAccount} from './tiq-account-data'
import {starterResult} from './starter-tiq'
import {personalInviteNames} from './personal-invite-names'
import {getNativeAuthStorage} from '../../lib/native-auth-storage'
import {canPickPlayers} from './team-contacts'
import {exhibitionHeader} from '../../lib/chat-exhibition'
import {exhibitionCalendar,exhibitionFields,exhibitionInvite,exhibitionMarkup,exhibitionRematch,exhibitionRequest,slotsForFourth,type ExhibitionDraft} from './group-exhibition-card'
import {exportCoachFile} from './native-coach-files'
import {loadPartnerDrill,partnerMessage,type PracticeInvitation} from './weekly-practice-invite'
import {partnerFormatsHeader,partnerPracticeHeader} from '../../lib/partner-practice'
import {attachedPractice,bindPartnerPractice,partnerPracticeCard,type TimeSuggestion} from './partner-practice-card'
import {partnerDay} from './partner-practice-day'
import {bindChallenge} from './partner-challenge'
import {notifyCalendarWeeklyRepChange} from './calendar-weekly-reps'

type ComposerPage = 'new' | 'group'
const contactSearchKey = (value:string) => value.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim()
const openConversations = new Map<HTMLDialogElement,{owner:string;refreshHit:(room:string,hit:string)=>boolean}>()

export function refreshOpenPlayerChatHit(owner:string,room:string,hit:string) {
  for (const conversation of openConversations.values()) {
    if (conversation.owner===owner && conversation.refreshHit(room,hit)) return true
  }
  return false
}

export function playerChatsForAccount(client: SupabaseClient,owner: string,active: () => boolean,browser = false) {
  return playerChatTransport(owner,async ({query,action})=>{
    const {data,error} = await client.auth.getSession()
    if (error || data.session?.user.id !== owner || !active()) throw Error('Your chat session changed.')
    const path = playerChatApiUrl(query), method = action ? 'POST' : 'GET'
    const headers = {Authorization:'Bearer '+data.session.access_token,'Cache-Control':'no-store',
      ...(browser?{}:chatIconHeaders),
      ...(firstPartyBuild&&!browser&&!query&&!action?{'X-TiQ-Connections':'1',[partnerTimesHeader]:'1'}:{}),
      ...(firstPartyBuild&&!browser&&query?.has('room')?{[chatHitsHeader]:'1',[chatHitChangesHeader]:'1',[exhibitionHeader]:'1',[weeklyPracticeHeader]:'1',[partnerPracticeHeader]:'1',[partnerFormatsHeader]:'1'}:{}),
      ...(action?{'Content-Type':'application/json'}:{})}
    const response = browser
      ? await fetch(path,{method,headers,body:action?JSON.stringify(action):undefined,cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(20000)}).then(async res=>({status:res.status,data:await res.json()}))
      : await CapacitorHttp.request({url:'https://www.tenaceiq.com'+path,method,headers,
        ...(action?{data:action}:{}),responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:20000})
    if (!active() || (await client.auth.getSession()).data.session?.user.id !== owner) throw Error('Your chat session changed.')
    return response
  })
}

export function openPlayerChats(
  client: SupabaseClient,owner: string,current: () => boolean,onClose: () => void,
  initial: { token?: string; room?: string; hit?: string; exhibition?:string; practice?:string; rematch?: string; browser?: boolean; className?: string; compose?: boolean;
    captainDraft?: { target: string; text: string }
    practiceInvite?: PracticeInvitation
    onPracticeSent?:()=>void
    openHitCalendar?:(event:CalendarOccurrence)=>void
    reschedule?: {originalStart:string;clubId:string;pick?:HitPick;picks:HitPick[];reviewOnly:boolean;replyKey?:string;onPending:(pending:boolean)=>void}
    scoreCheck?: { messageId:string; before:string; review:boolean }
    preferences?: ReturnType<typeof chatInboxOrder>; closeToSource?: boolean; firstHit?:boolean; planHit?:boolean; partnerId?:string;connection?:ConnectionIntent } = {},
) {
  const planHit=firstPartyBuild&&!initial.browser&&!!(initial.firstHit||initial.planHit)
  const dialog = document.createElement('dialog')
  dialog.className = 'team-invite-dialog player-chats-dialog'
  if (initial.className) dialog.classList.add(initial.className)
  dialog.setAttribute('aria-labelledby','player-chats-title')
  let disposed = false,busy = false,notice = '',draft = '',groupName = ''
  let targetCheck=initial.scoreCheck
  let olderCheck:PlayerChatRoom['messages'][number]|undefined
  let previewing = false,previewRevision = 0
  let refreshingFromCalendar=false
  let directDraft = initial.captainDraft
  const practiceInvite=firstPartyBuild&&!initial.browser&&initial.compose?initial.practiceInvite:undefined
  let includeClub=false,invitedPlayer=''
  let suggestion:TimeSuggestion|undefined
  const practiceDay=partnerDay()
  let partnerDrill:{dispose:()=>void;isOpen:()=>boolean;back:()=>void}|undefined
  let checkingPractice=false
  let page: 'inbox'|'room'|'invite'|'people'|ComposerPage = initial.token ? 'invite' : initial.room || initial.rematch || initial.connection || directDraft ? 'room' : initial.compose ? 'new' : 'inbox'
  let inviteReturn: ComposerPage | null = null
  let contactQuery = ''
  let hubQuery = ''
  let inbox: PlayerChatInbox | null = null,room: PlayerChatRoom | null = null
  let invitation: { group: boolean; title: string } | null = null
  let accepted: {kind:'player'|'group';id:string} | null = null
  let token = initial.token ?? '',shared: { token: string; room?: string; expiresAt: string; personalId?:string } | null = null
  const playerCard=(id:string)=>inbox?.connections?.cards.find(card=>card.id===id)
  let pending: PlayerChatAction | null = null
  type PlanMode=boolean|'quick'|{matched:string}
  let matching:ReturnType<typeof openPartnerTimes>|undefined
  let planOnOpen:PlanMode=false
  type DirectVisit={roomId:string;target:string;plan:PlanMode;invite?:string}
  let retryVisit:DirectVisit|null=null
  let live: ReturnType<typeof watchTeamChat> | null = null
  let watchedRoom: string | null = null
  let historyAnchor = 0
  let renderedRoomId: string | null = null
  let practiceDraft: GroupPracticeDraft | null = null
  let ballot: Ballot|undefined
  let exhibitionDraft:ExhibitionDraft|undefined
  let hitDraft: ChatHitDraft | null = null
  let selectedOffer: {id:string;start:string}|undefined
  function chosenStart(value:PlayerChatRoom) {
    const hit=value.hit
    if(!selectedOffer||hit?.id!==selectedOffer.id||hit.status!=='proposed'||hit.proposedBy===owner)return
    if(hit.offeredStarts?.includes(selectedOffer.start)&&Date.parse(selectedOffer.start)>Date.now())return selectedOffer.start
  }
  let rematchClub: string | undefined
  let focusHit = false
  let focusConnectionMessage=false
  let focusInvite = false
  let focusExhibition = false
  let focusPractice = false
  let practiceDeadline:ReturnType<typeof setTimeout>|undefined
  // Only remember handoffs in this chat session. A file or Google handoff doesn't confirm a save.
  const practiceCopies=new Map<string,PracticeCalendarCopy>()
  const hitCopies=new Map<string,PracticeCalendarCopy>()
  let directions: ReturnType<typeof openCourtDirections> | undefined
  let scoreReview: ReturnType<typeof openScoreReview> | undefined
  let contactTimer: ReturnType<typeof setTimeout> | undefined
  let contactWatchUntil = 0,contactRequest = 0,lastContactCheck = -Infinity,contactForeground = true
  let resumeHandle: Awaited<ReturnType<typeof App.addListener>> | undefined
  const listeners = new AbortController()
  const lastRead = new Map<string,string>()
  const selected = new Set<string>()
  const active = () => !disposed && current()
  const bindHitCalendar=firstPartyBuild&&!initial.browser?hitCalendarForChat(client,owner,active):undefined
  const transport = playerChatsForAccount(client,owner,active,initial.browser)
  const inviteNames=personalInviteNames(owner,initial.browser?undefined:getNativeAuthStorage())
  async function readInbox(){
    const revision=contactRequest
    const latest=await transport.inbox()
    if(!initial.browser&&active()&&revision===contactRequest){
      firstWeek.syncPlayers(owner,latest.contacts.length>0,!!latest.personalInvites?.length)
      await inviteNames.reconcile(latest.personalInvites,latest.connections?.history.filter(item=>!item.player))
      if(shared?.personalId&&!latest.personalInvites?.some(link=>link.id===shared?.personalId))shared=null
    }
    return latest
  }
  const preferences = initial.preferences ?? chatInboxOrder(owner)
  let iconEditor: ReturnType<typeof openChatIconEditor> | null = null
  let personalInvite:ReturnType<typeof openPersonalInvite>|undefined
  let management:ReturnType<typeof openChatManagement>|null=null,visibilityMenu:ReturnType<typeof openChatVisibilityMenu>|null=null

  function dispose() {
    disposed = true
    previewRevision++
    openConversations.delete(dialog)
    listeners.abort()
    void resumeHandle?.remove()
    clearTimeout(contactTimer)
    clearTimeout(practiceDeadline)
    practiceCopies.clear()
    iconEditor?.dispose()
    personalInvite?.dispose()
    matching?.dispose()
    management?.dispose();visibilityMenu?.dispose()
    directions?.dispose()
    scoreReview?.dispose()
    partnerDrill?.dispose()
    partnerDrill=undefined
    stopLive()
    room = null; inbox = null; pending = null; shared = null; invitation = null; accepted=null; token = ''; draft = ''
    dialog.remove()
  }
  function close() {
    if ((busy && !previewing && !refreshingFromCalendar) || !active()) return
    if(initial.reschedule&&room&&room.id===initial.room)
      initial.reschedule.onPending(room.confirmedHit?.id===initial.hit&&room.hit?.status==='proposed')
    dispose()
    onClose()
  }
  function back() {
    if(matching?.isOpen()){matching.close();return true}
    if(partnerDrill?.isOpen()){partnerDrill.back();return true}
    if(scoreReview?.isOpen()){scoreReview.close();return true}
    if(personalInvite?.isOpen()){personalInvite.close();return true}
    const cancelName=dialog.querySelector<HTMLButtonElement>('.personal-links[open] [data-name-cancel]')
    if(cancelName){cancelName.click();return true}
    if(management?.isOpen()){management.close();return true}
    if(visibilityMenu?.isOpen()){visibilityMenu.dispose();visibilityMenu=null;return true}
    if (iconEditor?.isOpen()) { iconEditor.close(); return true }
    if (directions?.isOpen()) { directions.dispose(); return true }
    if ((busy && !previewing && !refreshingFromCalendar) || !active()) return true
    if (previewing) {previewRevision++; previewing=false; busy=false}
    if (page === 'people') {
      page='room'; notice=''; pending=null; contactQuery=''; selected.clear()
      if (room) watchRoom(room.id)
      render()
      ;(dialog.querySelector<HTMLElement>('[data-player-people]')??dialog.querySelector('h2'))?.focus({preventScroll:true})
    } else if (page === 'invite' && inviteReturn) {
      page=inviteReturn; inviteReturn=null; invitation=null; token=''; pending=null; notice=''; render(true)
    } else if (page === 'inbox' || initial.compose || initial.closeToSource) close()
    else { draft=''; pending=null; shared=null; void openInbox() }
    return true
  }
  function message(error: unknown) {
    return error instanceof Error ? error.message : 'Try again.'
  }
  // Leave the current panel in place during a read. Recreating the open
  // details element can reset a phone's scroll position after layout.
  async function refreshRoom(id:string,automatic=false){
    if(initial.browser)return run(()=>loadRoom(id),!automatic,automatic)
    if(!active()||busy||room?.id!==id)return
    const panel=dialog.querySelector<HTMLFieldSetElement>('.player-chat-content')
    const button=dialog.querySelector<HTMLButtonElement>('[data-player-refresh]')
    if(!panel||!button)return
    const tools=dialog.querySelectorAll<HTMLButtonElement>('.player-chat-room-actions button,[data-player-back],[data-player-refresh]')
    const prior=room
    const priorNotice=notice
    // Disabling the fieldset during a live read can blur the control a player just returned to.
    const focused=automatic?panel.querySelector<HTMLElement>('.practice-tools button:focus'):null
    busy=true
    panel.disabled=true
    // A live read can land between touch-down and touch-up on Close. The
    // calendar can safely resume during a read, but never during a write.
    refreshingFromCalendar=!!initial.closeToSource&&page==='room'
    tools.forEach(tool=>{tool.disabled=!refreshingFromCalendar||!tool.hasAttribute('data-player-back')})
    button.removeAttribute('data-player-updates')
    button.setAttribute('aria-busy','true')
    if(!automatic)notice=''
    let updated=false
    try{
      await loadRoom(id)
      updated=true
    }catch(error){if(active())notice=message(error)}
    finally{
      refreshingFromCalendar=false
      busy=false
      if(active()&&panel.isConnected){
        if(updated&&notice===priorNotice&&JSON.stringify(room)===JSON.stringify(prior)){
          panel.disabled=Boolean(pending)
          tools.forEach(tool=>{tool.disabled=Boolean(pending)&&!tool.hasAttribute('data-player-back')})
          button.removeAttribute('aria-busy')
          if(!button.hasAttribute('data-player-updates')){
            button.title='Refresh messages'
            button.setAttribute('aria-label','Refresh')
          }
          if(!automatic)button.focus({preventScroll:true})
          else if(focused?.isConnected&&document.activeElement===document.body)focused.focus({preventScroll:true})
        }else render(!automatic)
      }
    }
  }
  async function run(work: () => Promise<void>,focus = true,keepNotice = false) {
    if (!active() || busy) return
    contactRequest++
    busy = true; if (!keepNotice) notice = ''; render()
    try { await work() }
    catch (error) { if (active()) notice = message(error) }
    finally { if (active()) { busy = false; render(focus) } }
  }
  function stopLive() {
    live?.dispose()
    live = null
    watchedRoom = null
  }
  function watchRoom(id: string) {
    if (watchedRoom === id) return
    stopLive()
    watchedRoom = id
    live = watchTeamChat(client,owner,id,()=>active() && page === 'room' && room?.id === id,async ()=>{
      const history = dialog.querySelector<HTMLElement>('.player-chat-messages')
      const readingHistory = history && history.scrollHeight - history.clientHeight - history.scrollTop > 24
      if (busy || checkingPractice || partnerDrill?.isOpen() || dialog.querySelector('[data-partner-week][open]') || iconEditor || directions?.isOpen() || scoreReview?.isOpen() || draft || suggestion || practiceDay.hasDraft() || practiceDraft || exhibitionDraft || hitDraft || readingHistory || dialog.querySelector('[data-personal-reminder] button:not([hidden]),details[open] > [data-player-report],.practice-overview[open][data-picking],.practice-reminder[open], [data-group-calendar][aria-expanded=true]') || dialog.contains(document.activeElement) && document.activeElement?.matches('input,textarea,select,summary,#chat-hit-title')) {
        const refresh = dialog.querySelector('[data-player-refresh]')
        if (refresh) {
          if(initial.browser)refresh.textContent='Check for updates'
          else {refresh.setAttribute('aria-label','Check for updates');refresh.setAttribute('title','Check for updates');refresh.setAttribute('data-player-updates','')}
        }
        return
      }
      await refreshRoom(id,true)
    },()=>undefined)
  }
  async function loadRoom(id: string,expectedPartner?:string,practiceId?:string) {
    let next
    try { next = await transport.room(id) }
    catch (error) {
      if (error instanceof PlayerChatError && error.status === 403) {
        preferences.remember(playerInboxKey(id))
        room = null
        stopLive()
      }
      throw error
    }
    if (!active()) return
    if(expectedPartner&&(next.group||!next.members.some(member=>member.id===expectedPartner)))
      throw Error('This connection changed. Reopen Contacts to check the player.')
    if(next.partnerOffer?.id!==suggestion?.offer)suggestion=undefined
    practiceDay.sync(next.partnerSessions,practiceId,!!next.partnerOffer)
    selectPracticeDate(next,practiceId??(room?.id===id?room.practice?.id:undefined))
    const editing=exhibitionDraft
    if (room?.id!==next.id || (editing?.kind==='plan'&&next.exhibitions?.some(g=>g.upcoming)) ||
        (editing?.kind==='score'&&!next.exhibitions?.some(g=>g.id===editing.id))) exhibitionDraft=undefined
    if(ballot?.id!==next.practicePoll?.id)ballot=undefined
    if(practiceDraft?.polling&&next.practicePoll!==null)practiceDraft=null
    olderCheck=undefined
    room = next; page = 'room'
    if(!initial.browser&&!next.group&&firstWeek.current(owner)?.goal==='connect'&&
       (next.confirmedHit||next.hit?.status==='accepted'||next.hit?.status==='proposed'&&next.hit.proposedBy===owner)){
      firstWeek.reach(owner,'player','contact','hit')
    }
    const last=next.messages.at(-1)
    preferences.remember(playerInboxKey(next.id),last?.scoreCheck?undefined:last)
    watchRoom(id)
    const newest = next.messages.findLast(post=>post.author!==owner)
    if (newest && lastRead.get(id)!==newest.id) {
      // Rendering an authorized room doesn't depend on the receipt. A live
      // refresh can overlap this write, so claim the message before sending.
      lastRead.set(id,newest.id)
      const receipt=transport.act({action:'read',room:next.id,id:newest.id}).catch(()=>{
        if(lastRead.get(id)===newest.id)lastRead.delete(id)
      })
      if(initial.browser)await receipt
    }
  }
  async function loadHit(id: string,hit: string) {
    await loadRoom(id)
    if (!active() || !room) return
    const confirmed = room.confirmedHit ?? room.hit
    focusHit = confirmed?.id===hit && confirmed.status==='accepted'
    if (!focusHit) notice='This hitting plan changed. Check the chat for the latest details.'
  }
  function refreshHit(id: string,hit: string) {
    if (!teamChatMessageId(id) || !teamChatMessageId(hit) || !active() || !dialog.open ||
      busy || pending || page!=='room' || room?.id!==id || practiceDraft || hitDraft ||
      iconEditor?.isOpen() || directions?.isOpen() ||
      Array.from(document.querySelectorAll('dialog[open]')).at(-1)!==dialog) return false
    // Refresh the existing room in place: keep its message draft and source navigation.
    void run(()=>loadHit(id,hit))
    return true
  }
  function openRematch(hit: string) {
    return run(async ()=>{
      const destination=await transport.rematch(hit)
      await loadRoom(destination.room)
      if (!active() || !room || room.group || room.hit===undefined) throw Error('The hitting plan couldn’t load. Refresh to try again.')
      rematchClub=destination.clubId
      if (room.hit?.status!=='accepted' && room.hit?.status!=='proposed' && !room.confirmedHit) {
        const selection=await bindHitCalendar?.suggestedStart()
        if(!active()||room?.id!==destination.room)return
        hitDraft={date:selection?.date??'',time:selection?.time??'',clubId:rematchClub,calendarPicks:selection?.calendarPicks}
        if(bindHitCalendar)notice=selection?.date?'Same club, new time. Review before sending.':'Choose a time to check against your calendar.'
      }
      focusHit=true
    })
  }
  function openInbox() {
    stopLive()
    retryVisit=null
    exhibitionDraft=undefined
    practiceDraft=null
    ballot=undefined
    hitDraft=null
    page='inbox'; room=null; invitation=null; accepted=null; token=''; shared=null; inviteReturn=null
    return run(async ()=>{ inbox=await readInbox() })
  }
  function refreshContacts(partnerId?:string,checkInvites=false) {
    return run(async ()=>{
      const prior=inbox
      inbox=await readInbox()
      if(checkInvites&&planHit&&prior){
        const known=new Set(prior.contacts.map(person=>person.id))
        if(!inbox.contacts.some(person=>!known.has(person.id))){
          notice=inbox.personalInvites?.length?'No new connections yet.':'No active invitations.'
        }
      }
      const available = new Set(inbox.contacts.map(contact=>contact.id))
      if(partnerId&&page==='new'){
        if(available.has(partnerId))selected.add(partnerId)
        else notice='Your partner isn’t in your contacts yet. Share a contact invite first.'
      }
      for (const id of selected) if (!available.has(id)) selected.delete(id)
    })
  }
  function isComposing() { return page==='new'||page==='group' }
  function canCheckContactInvite() {
    return active() && !personalInvite?.isOpen() && contactForeground && isComposing() &&
      ((shared&&!shared.room)||!!inbox?.personalInvites?.length) && document.visibilityState==='visible'
  }
  function scheduleContactCheck() {
    clearTimeout(contactTimer)
    if (canCheckContactInvite() && Date.now()<contactWatchUntil) contactTimer=setTimeout(()=>{
      void checkForNewContacts().finally(scheduleContactCheck)
    },15_000)
  }
  async function checkForNewContacts() {
    if (!canCheckContactInvite() || busy || pending || Date.now()-lastContactCheck<2000) return
    lastContactCheck=Date.now()
    const request = ++contactRequest, invite = shared?.token
    try {
      const latest = await readInbox()
      if (!canCheckContactInvite() || request!==contactRequest || shared?.token!==invite) return
      const previous = inbox?.contacts ?? []
      if (latest.contacts.length===previous.length &&
        latest.contacts.every((contact,index)=>contact.id===previous[index]?.id&&contact.name===previous[index]?.name)) return
      const added = latest.contacts.some(contact=>!previous.some(old=>old.id===contact.id))
      inbox=latest
      paintSavedPlayers()
      if (added) {
        contactWatchUntil=0
        const status = dialog.querySelector<HTMLElement>('[data-contact-update]')
        if (status) status.textContent='New contact available.'
      }
    } catch { /* The picker stays usable and Refresh contacts can report a connection error. */ }
  }
  function resumeContactCheck() {
    if (canCheckContactInvite()) void checkForNewContacts()
    if(page==='inbox'&&inbox?.personalInvites?.length&&contactForeground&&document.visibilityState==='visible'&&
      !dialog.querySelector('input:focus,.invite-name-form')&&!dialog.querySelector<HTMLInputElement>('[data-player-join] input')?.value&&
      !personalInvite?.isOpen()&&!busy&&!pending&&active()&&Date.now()-lastContactCheck>=2000){
      lastContactCheck=Date.now()
      void refreshContacts()
    }
    scheduleContactCheck()
  }
  function openComposer(next: ComposerPage) {
    if (page === next) return
    if (page !== 'new' && page !== 'group') {
      selected.clear(); groupName=''; contactQuery=''; shared=null
    } else if (next === 'new' && selected.size > 1) selected.clear()
    page=next; notice=''
    if (inbox) render(true)
    else void refreshContacts()
  }
  function openPeople() {
    if (!room?.manage || busy || pending) return
    const id=room.id
    selected.clear(); contactQuery=''; page='people'; stopLive()
    void run(async ()=>{
      const [latest,contacts] = await Promise.all([transport.room(id),readInbox()])
      if (!active()) return
      if (!latest.manage) { room=latest; page='room'; watchRoom(id); throw Error('Only the group owner can add people.') }
      room=latest; inbox=contacts
    })
  }
  function addPeople() {
    const target=room
    if (!target?.manage || !selected.size) return
    const choices=savedPlayers().filter(contact=>selected.has(contact.id))
    if (!choices.length || choices.length>31-target.members.length) {
      notice='Choose up to '+Math.max(0,31-target.members.length)+' more players.'
      render(true)
      return
    }
    void run(async ()=>{
      let reason = ''
      const added: typeof choices = []
      for (const contact of choices) {
        if (!active()) return
        try {
          await transport.act({action:'add',room:target.id,target:contact.id})
          selected.delete(contact.id)
          added.push(contact)
        } catch (error) {
          if (error instanceof PlayerChatError && error.status===403) {
            reason='Check that the remaining players are still in your contacts.'
            continue
          }
          reason=error instanceof PlayerChatError && error.status===409
            ? 'The group may be full.' : 'Check your connection and try again.'
          break
        }
      }
      if (!active()) return
      room=await transport.room(target.id).catch(()=>({...target,members:[...target.members,...added]}))
      for (const member of room.members) selected.delete(member.id)
      const result=added.length===1?'1 player added.':`${added.length} players added.`
      notice=reason?(added.length?result+' ':'')+'Some players couldn’t be added. '+reason:result
    })
  }
  function openRoom(id: string) {
    stopLive()
    exhibitionDraft=undefined
    hitDraft=null
    draft=''; room=null; shared=null; page='room'
    return run(()=>loadRoom(id))
  }
  // Leaving a read-only preview must not let its late reply repaint newer work.
  async function preview(code: string) {
    if (!active() || busy) return
    if (!code) { notice='Paste a TenAceIQ chat invite link.'; render(true); return }
    if (page!=='invite') inviteReturn=page==='new'||page==='group'?page:null
    token=code; page='invite'; invitation=null; accepted=null
    const request=++previewRevision,valid=()=>active()&&previewRevision===request&&page==='invite'
    contactRequest++; previewing=true; busy=true; notice=''; render()
    try {const result=await transport.preview(code); if(valid())invitation=result}
    catch(error) {if(valid())notice=message(error)}
    finally {if(valid()){previewing=false; busy=false; render(true)}}
  }

  // Joining succeeded. Only retry the follow-up read if connectivity drops.
  async function finishInvitation() {
    if (!accepted) return
    const {kind,id}=accepted
    if (kind==='group') {
      await loadRoom(id)
      accepted=null
    } else {
      const latest=await readInbox()
      if(active())inbox=latest
    }
  }

  // A direct chat may already exist. Retry only its read if the network drops.
  async function visitPlayer(visit:DirectVisit){
    const {roomId,target,plan,invite}=visit
    retryVisit=visit
    const handoff = directDraft?.target === target ? directDraft : undefined
    await loadRoom(roomId,invite || initial.connection?.id===target || handoff || planHit || plan==='quick'||typeof plan==='object' ? target : undefined)
    if(!active()||!room)return
    if(!plan&&initial.connection?.id===target)focusConnectionMessage=true
    if(handoff && !draft){
      draft=handoff.text
      if(practiceInvite)invitedPlayer=target
      focusConnectionMessage=true
    }
    directDraft=undefined
    accepted=null
    if(plan){
      if(room.group||room.hit===undefined){
        notice='The hitting plan couldn’t load. Try opening it again.'
        return
      }
      if(room.hit?.status!=='accepted'&&room.hit?.status!=='proposed'&&!room.confirmedHit){
        const matched=typeof plan==='object'?plan.matched:undefined
        const selection=matched?hitOption(matched):plan==='quick'?await bindHitCalendar?.suggestedStart():undefined
        if(matched){
          const [latest,check]=await Promise.all([transport.times({action:'time_check',id:target}),bindHitCalendar?.partnerWindow()])
          if(!latest.shared.includes(matched)||!check?.clear(matched)){
            notice='This time needs another check. Compare again in Contacts.'
            retryVisit=null
            return
          }
        }
        if(!active()||room?.id!==roomId)return
        const saved=readSavedCourts(owner)
        const club=plan==='quick'||matched?quickClub(saved):listedHittingClub(saved.home)
        hitDraft={date:selection?.date??'',time:selection?.time??'',clubId:club?.id??'',
          shared:matched?{player:target,start:matched,court:''}:undefined,
          calendarPicks:selection&&'calendarPicks' in selection?selection.calendarPicks:undefined}
        if(plan==='quick')notice=selection?.date?'Based on your calendar. Your partner still needs to confirm.':'Choose a time to check against your calendar.'
      }
      focusHit=true
    }
    retryVisit=null
    if(!invite)return
    focusConnectionMessage=!plan
    // An acknowledgement failure must never prevent sending a message or drafting a plan.
    void transport.act({action:'seen_connection',id:invite}).then(()=>{
      if(!active())return
      const item=inbox?.connections?.history.find(row=>row.id===invite&&row.player===target)
      if(item)item.seen=true
    }).catch(()=>undefined)
  }

  function act(input: PlayerChatAction,plan:PlanMode=false) {
    const hitChange = input.action==='hit_propose' || input.action==='hit_suggest' || input.action==='hit_reply' || input.action==='hit_cancel'
    return run(async ()=>{
      if(practiceInvite&&input.action==='direct'){
        if(page!=='new'||input.target===owner||!selected.has(input.target)||!inbox?.contacts.some(p=>p.id===input.target))
          throw Error('Choose a saved player for this practice.')
        await practiceInvite.verify()
        if(!active())return
        directDraft={target:input.target,text:partnerMessage(practiceInvite.details,includeClub)}
      }
      if(practiceInvite&&invitedPlayer&&input.action==='send'){
        if(room?.id!==input.room||room.group||!room.members.some(member=>member.id===invitedPlayer)||input.practice?.recipient!==invitedPlayer)
          throw Error('This connection changed. Reopen Contacts to check the player.')
        await practiceInvite.verify()
        if(!active())return
      }
      if(input.action==='hit_propose'&&input.matchedPlayer&&!pending){
        const latest=await bindHitCalendar?.partnerWindow()
        if(!active()||room?.id!==input.room)return
        if(!latest?.clear(hittingPlanStart(input)!.toISOString())){
          notice=latest?'This time no longer fits your calendar. Choose a different time.':'Couldn’t recheck your calendar. Try again.'
          focusHit=true
          return
        }
      }
      pending=input
      planOnOpen=plan
      let result
      try { result=await transport.act(input) }
      catch (error) {
        if (error instanceof PlayerChatError && error.status >= 400 && error.status < 500) {
          pending=null
          if(error.status===409&&'room' in input&&input.room&&(input.action.startsWith('partner_')||input.action==='send'&&input.practice)){
            suggestion=undefined
            await loadRoom(input.room).catch(()=>{room=null})
          }
          if(input.action==='score_check_reply' && room && (error.status===403||error.status===409)){
            await loadRoom(room.id).catch(()=>{room=null})
          }else if (error.status===403 && page==='room' && !hitChange) room=null
          if (error.status===409&&input.action.startsWith('exhibition_')&&room) {
            await loadRoom(room.id).catch(()=>undefined)
          }
          if (error.status===409&&input.action.startsWith('poll_')&&room) {
            ballot=undefined
            practiceDraft=null
            await loadRoom(room.id).catch(()=>undefined)
          }
          if (hitChange && (error.status===403 || error.status===409) && room) {
            hitDraft=null
            await loadRoom(room.id).catch(()=>undefined)
          }
          if(error.status===409 && input.action.startsWith('practice_') && input.action!=='practice_edit' && room){
            await loadRoom(room.id).catch(()=>undefined)
            if(input.action==='practice_weeks'&&(room.practice||room.practicePoll))practiceDraft=null
          }
          if (error.status===409 && input.action==='practice_edit' && room) {
            const attempted = practiceDraft
            await loadRoom(room.id).catch(()=>undefined)
            if (attempted?.revision !== room?.practice?.revision) practiceDraft=null
          }
        }
        throw error
      }
      if (!active()) return
      pending=null
      if (input.action==='personal_invite'||input.action==='renew_link') {
        if(!result.inviteId||!result.expiresAt)throw Error('Invite unavailable.')
        const name=input.action==='renew_link'?inviteNames.get(input.id):''
        if(name)await inviteNames.set(result.inviteId,name)
        if(!active())return
        shared={token:input.token,expiresAt:result.expiresAt,personalId:result.inviteId}
        focusInvite=true
        if(isComposing()){contactWatchUntil=Date.now()+90_000;scheduleContactCheck()}
        if(input.action==='renew_link'){
          try{await shareInvitation('connect',{title:'TenAceIQ invitation',url:playerChatInviteHref(input.token)})}
          catch{notice='Your new link is ready. Share or copy it below.'}
        }
        if(active())inbox=await readInbox()
        return
      }
      if (input.action==='favorite'||input.action==='unfavorite'||input.action==='share_rating'||input.action==='hide_rating'||input.action==='seen_connection'){
        inbox=await readInbox()
        notice=input.action==='favorite'?'Favorite saved. Favorites appear first.':input.action==='unfavorite'?'Favorite removed.':
          input.action==='share_rating'?'TiQ shared with this player.':input.action==='hide_rating'?'TiQ hidden.':''
        return
      }
      if (input.action === 'invite' && 'token' in input) {
        if (!result.expiresAt) throw Error('Invite unavailable.')
        shared={token:input.token,room:input.room,expiresAt:result.expiresAt}
        focusInvite=!initial.browser
        if (!input.room && isComposing()) {
          contactWatchUntil=Date.now()+90_000
          scheduleContactCheck()
        }
        return
      }
      if (input.action === 'group' || input.action === 'direct' || input.action === 'join') {
        shared=null
        if (result.roomId) {
          if (input.action === 'join') {
            token=''; invitation=null; inviteReturn=null
            if(!initial.browser){
              accepted={kind:'group',id:result.roomId}
              return finishInvitation()
            }
          }
          if(input.action==='direct'&&!initial.browser){
            const invite=initial.connection?.id===input.target?initial.connection.invite:
              newConnections(inbox).find(person=>person.id===input.target)?.invite
            return visitPlayer({roomId:result.roomId,target:input.target,plan,invite})
          }
          if(!accepted)page='room'
          await loadRoom(result.roomId)
          accepted=null
        } else if (input.action==='join' && result.contact) {
          token=''; invitation=null
          if(!initial.browser&&!inviteReturn){
            accepted={kind:'player',id:result.contact}
            inbox=null
            return finishInvitation()
          }
          page=inviteReturn??'inbox'; inviteReturn=null
          inbox=await readInbox()
          if ((page==='new'||page==='group') && inbox.contacts.some(contact=>contact.id===result.contact)) {
            if (page==='new') selected.clear()
            selected.add(result.contact)
            contactQuery=''
          }
          notice='Player saved to your contacts.'
        }
        return
      }
      if (input.action === 'leave' || input.action === 'forget') {
        stopLive()
        shared=null; room=null; page='inbox'; inbox=await readInbox()
        return
      }
      if(input.action==='revoke_personal'){
        if(shared?.personalId===input.id)shared=null
        if(inbox)inbox.personalInvites=inbox.personalInvites?.filter(item=>item.id!==input.id)
        if(!initial.browser&&inbox)firstWeek.syncPlayers(owner,inbox.contacts.length>0,!!inbox.personalInvites?.length)
        await inviteNames.set(input.id,'')
        notice='Invitation closed.'
        return
      }
      if (input.action === 'revoke' || input.action === 'revoke_links') {
        shared=null; notice='Invite link revoked.'; return
      }
      if (input.action === 'report') { notice='Message reported.'; return }
      if (input.action==='report_block' || input.action==='block') {
        preferences.setPreviews(false)
        const confirmation=input.action==='report_block'?'Message reported. Player blocked.':'Player blocked.'
        const group=room?.group
        stopLive()
        room=null; inbox=null; shared=null
        if(!group){page='inbox';draft='';hitDraft=null}
        try {
          if(group)await loadRoom(input.room)
          else inbox=await readInbox()
          notice=confirmation
        } catch {
          notice=confirmation+' Refresh to reload your chats.'
          page='inbox';draft='';practiceDraft=null;exhibitionDraft=undefined
        }
        return
      }
      if (input.action === 'send') {
        draft=''
        if(invitedPlayer){invitedPlayer='';notice='Practice invitation sent.';initial.onPracticeSent?.()}
      }
      if(input.action==='partner_reply'){
        suggestion=undefined
        if(input.response==='accept')notifyCalendarWeeklyRepChange(owner,true)
        notice={accept:'Practice confirmed on both calendars.',decline:'Practice declined.',withdraw:'Invitation withdrawn.',
          suggest:'Time suggested. Waiting for your partner.'}[input.response]
      }
      if(input.action==='partner_reminder')notice=input.minutes?'Private reminder saved.':'Reminder turned off.'
      if(input.action==='partner_arrival')notice='Check-in shared in chat.'
      if(input.action==='partner_recap')notice='Practice recap shared in chat.'
      if(input.action==='partner_again')notice='Invite sent. Waiting for a reply.'
      if (input.action === 'score_check_reply') notice=input.decision==='confirmed'?'Score confirmed.':'Correction sent. The captain can review the score.'
      if (hitChange) {
        if(!initial.browser&&firstWeek.current(owner)?.goal==='connect'&&
          (input.action==='hit_propose'||input.action==='hit_suggest'||input.action==='hit_reply'&&input.response==='accepted')){
          firstWeek.reach(owner,'player','contact','hit')
        }
        hitDraft=null
        notice=input.action==='hit_propose'?(input.matchedPlayer?'Invitation sent. Waiting for your partner to confirm.':'Proposal sent.'):
          input.action==='hit_suggest'?'Suggestion sent.':
          input.action==='hit_cancel'?(room?.confirmedHit&&room.hit?.id===input.id?'Suggestion withdrawn.':'Hitting plan cancelled.'):
            input.response==='accepted'?(room?.confirmedHit?'Updated on both calendars.':'Confirmed. Added to both calendars.'):
              room?.confirmedHit?'Confirmed hit kept.':'Proposal declined.'
      }
      if (input.action === 'practice_create') { practiceDraft=null; notice='Practice posted.' }
      if (input.action === 'practice_weeks') { practiceDraft=null; notice=input.starts.length+' practices posted. Sign-ups are open.' }
      if (input.action === 'practice_join_dates') {
        notice='You’re signed up for '+input.dates.length+(input.dates.length===1?' practice.':' practices.')
        try { await loadRoom(input.room) }
        catch { notice+=' Refresh the chat to see the latest list.' }
        return
      }
      if (input.action === 'practice_attendance') notice=input.attended===null?'Attendance cleared.':'Attendance saved.'
      if (input.action === 'practice_edit') { practiceDraft=null; notice='Practice updated.' }
      if (input.action === 'practice_reply') notice=input.response==='in'?'You’re on the practice list.':'Your reply is saved.'
      if (input.action === 'practice_cancel') notice='Practice cancelled.'
      if (input.action === 'practice_wait') notice='You’re on the waitlist.'
      if (input.action === 'practice_leave_queue') notice='You’ve left the waitlist.'
      if (input.action === 'practice_claim') notice='Spot claimed. You’re on the list.'
      if (input.action === 'practice_reminder') notice=input.minutes?'Your reminder is saved.':'Reminder off. You’re still signed up.'
      if (input.action.startsWith('poll_')) {
        practiceDraft=null
        ballot=undefined
        notice=input.action==='poll_create'?'Practice poll opened.':input.action==='poll_post'?'Practice posted. Sign-ups are open.':
          input.action==='poll_cancel'?'Poll cancelled.':'Availability saved.'
      }
      if (input.action.startsWith('exhibition_')) exhibitionDraft=undefined
      if (input.action==='exhibition_create') notice='Match posted. You’re in.'
      if (input.action==='exhibition_reply') notice=input.playing?'You’re in.':'You’re off the list.'
      if (input.action==='exhibition_cancel') notice='Match cancelled.'
      if (input.action==='exhibition_sub') notice='Request sent to eligible players in Updates.'
      if (input.action==='exhibition_score') notice='Your score is private.'
      if (input.action==='exhibition_clear') notice='Your score was deleted.'
      if ('room' in input && input.room) await loadRoom(input.room)
    },input.action !== 'send')
  }

  function simpleButton(label: string,attribute: string,id?: string) {
    return `<button class="secondary" type="button" ${attribute}${id?`="${html(id)}"`:''}>${label}</button>`
  }
  const contactRows = (contacts: PlayerChatInbox['contacts']) => contacts.map(contact=>
    `<li><strong>${html(contact.name)}</strong><div class="player-chat-actions">
    ${simpleButton('Message<span class="sr-only"> '+html(contact.name)+'</span>','data-player-direct',contact.id)}
    ${simpleButton('Remove<span class="sr-only"> '+html(contact.name)+'</span>','data-player-forget',contact.id)}</div></li>`).join('')
  function sharedMarkup() {
    if (!shared) return ''
    if (!initial.browser) {
      const group=!!shared.room
      const date=new Date(shared.expiresAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
      return `<section class="player-chat-invite native-share-card" aria-label="Share invitation">
        <img src="brand/social/invites/${group?'group':'connect'}-v1.jpg" width="1200" height="630" alt="${group?'Join the chat':'Let’s connect'}">
        <h3 tabindex="-1" data-invite-ready>${group?'Group invite ready':'Player invite ready'}</h3>
        <p>${group?'Anyone with this link can sign in and join the group.':shared.personalId?'Send to one player. This link works once.':'Send to one player. A new link replaces this one.'} Expires ${html(date)}.</p>
        <div class="share-options">
          <button type="button" data-player-share>${chatSheetButtonIcon('plane')}Share invite</button>
          ${simpleButton('Copy link','data-player-copy')}
        </div>
        <details class="share-details"><summary>View or revoke link</summary>
          <label>Invite link<input readonly value="${html(playerChatInviteHref(shared.token,group))}"></label>
          ${simpleButton('Revoke link','data-player-revoke')}
        </details>
      </section>`
    }
    return `<section class="player-chat-invite" aria-label="Share invitation"><label>Invite link<input readonly value="${html(playerChatInviteHref(shared.token,!!shared.room))}"></label>
      <p>Expires ${html(new Date(shared.expiresAt).toLocaleDateString())}. ${shared.room?'Anyone you share this link with can sign in and join.':'Share with one player. Creating another share link replaces this one.'}</p>
      <div class="player-chat-actions">${simpleButton('Share invite','data-player-share')}${simpleButton('Copy link','data-player-copy')}
      ${simpleButton('Revoke link','data-player-revoke')}</div></section>`
  }
  function inboxMarkup() {
    if(!initial.browser)return nativeInboxMarkup()
    const conversations = inbox?.rooms.filter(item=>!preferences.read().hidden?.includes(playerInboxKey(item.id))).map(item=>`<li>${simpleButton(teamChatAvatarHtml(item.title,item.logo)+html(item.title)+(item.unread?' <small>New</small>':''),'data-player-room',item.id)}</li>`).join('')
    return `<div class="player-chat-actions">${initial.browser?'':simpleButton('New chat','data-player-new')}${simpleButton('New group','data-player-group')}${simpleButton(initial.browser?'Connect a player':'Add contact','data-player-invite')}</div>
      ${sharedMarkup()}<form data-player-join><label>Have an invite link?<input name="invite" type="url" autocomplete="off" placeholder="Paste invite link" required></label>
      <button class="secondary" type="submit">Review invite</button></form>
      <section class="player-chat-section"><h3>Conversations</h3><ul>${conversations||'<li>No conversations yet.</li>'}</ul></section>
      <section class="player-chat-section"><h3>My players</h3><ul>${inbox?.contacts.length?contactRows(inbox.contacts):'<li>Share a contact invite to save your first player.</li>'}</ul></section>`
  }
  function nativeInboxMarkup() {
    const contacts=inbox?.contacts??[],firstContact=!!inbox&&!contacts.length&&!shared
    const conversations=inbox?.rooms.filter(item=>!preferences.read().hidden?.includes(playerInboxKey(item.id)))
    const picker=phoneInvitationButton(planHit)
    const links=activeInvitesMarkup(inbox?.personalInvites,inviteNames,dialog.querySelector<HTMLDetailsElement>('.personal-links:not(.connection-history)')?.open,!!inbox?.connections)
    if(planHit)return inbox?firstHitMarkup(inbox,hubQuery,picker,links,sharedMarkup(),!!initial.firstHit):''
    return `${connectionAlerts(inbox)}<p class="player-chat-hub-intro">Message a player or plan your next hit.</p>
      <div class="player-chat-hub-start">
        <button class="${firstContact||shared?'secondary':''}" type="button" data-player-new>${chatSheetButtonIcon('plus')}New chat</button>
        <button class="secondary" type="button" data-player-group>${chatSheetButtonIcon('members')}New group</button>
      </div>
      <section class="player-chat-section player-chat-hub-players" aria-labelledby="player-hub-players">
        <div class="player-chat-hub-section-heading"><h3 id="player-hub-players">My players${inbox?` <span class="player-chat-hub-count">${contacts.length}</span>`:''}</h3>
          ${!picker?`<button class="${firstContact?'':'secondary'}" type="button" data-player-invite>${chatSheetButtonIcon('plus')}Add contact</button>`:''}</div>
        ${picker?`<div class="invite-paths" role="group" aria-label="Invite a player">${picker}<button class="secondary" type="button" data-player-invite>${chatSheetButtonIcon('plane')}Invite by link</button></div>`:''}
        ${links}
        ${connectionHistory(inbox,inviteNames)}
        ${sharedMarkup()}
        ${firstPartyBuild&&!shared&&!newConnections(inbox).length?quickPlayMarkup(inbox,owner):''}
        ${contacts.length?`${contactSearch(hubQuery)}
          <ul class="player-chat-hub-contacts">${contacts.map(contact=>`<li data-hub-contact-name="${html(contact.name)}">
            <button type="button" class="secondary player-chat-hub-person" data-player-direct="${html(contact.id)}" aria-label="Message ${html(contact.name)}">${teamChatAvatarHtml(contact.name)}
             <span><strong>${html(contact.name)}</strong><small>${html(playerSummary(playerCard(contact.id)))}</small></span></button>
            <div class="player-chat-actions">
              ${firstPartyBuild?simpleButton('Plan a hit<span class="sr-only"> with '+html(contact.name)+'</span>','data-plan-player',contact.id):''}
              <button class="secondary" type="button" data-hub-options aria-label="More options for ${html(contact.name)}" aria-expanded="false" aria-controls="player-tools-${html(contact.id)}">${nativeActionIcon('more')}</button>
            </div>
            <div id="player-tools-${html(contact.id)}" class="player-hub-tools" hidden>${matchButton(contact.id,contact.name,playerCard(contact.id)?.matching)}${playerTools(playerCard(contact.id))}${simpleButton('Remove<span class="sr-only"> '+html(contact.name)+'</span>','data-player-forget',contact.id)}</div></li>`).join('')}</ul>`:
          inbox?.personalInvites?.length?'':`<p class="player-chat-hub-empty"${inbox?' data-first-look':''}>${inbox?'Share a contact invite to save your first player. They can sign in or create a free account.':'Your saved players will appear here.'}</p>`}
      </section>
      <section class="player-chat-section player-chat-hub-rooms" aria-labelledby="player-hub-rooms"><div class="player-chat-hub-section-heading"><h3 id="player-hub-rooms">Conversations${conversations?` <span class="player-chat-hub-count">${conversations.length}</span>`:''}</h3></div>
        ${conversations?.length?`<ul>${conversations.map(item=>`<li><button class="secondary" type="button" data-player-room="${html(item.id)}">${teamChatAvatarHtml(item.title,item.logo)}<span class="player-chat-hub-room-title">${html(item.title)}</span>${item.unread?'<small>New</small>':''}<span class="player-chat-hub-chevron" aria-hidden="true">›</span></button></li>`).join('')}</ul>`:
          `<p class="player-chat-hub-empty">${inbox?'Start a chat or create a group for your next hit.':'Your conversations will appear here.'}</p>`}
      </section>
      <form class="player-chat-hub-join" data-player-join><label>Have an invite link?<input name="invite" type="url" autocomplete="off" placeholder="Paste invite link" required></label>
        <button class="secondary" type="submit">Review invite</button></form>`
  }
  function filterHubPlayers() {
    const rows=[...dialog.querySelectorAll<HTMLElement>('[data-hub-contact-name]')],query=contactSearchKey(hubQuery)
    const quick=dialog.querySelector<HTMLElement>('.quick-play')
    if(quick)quick.hidden=!!query
    for(const row of rows)row.hidden=!contactSearchKey(row.dataset.hubContactName??'').includes(query)
    const count=rows.filter(row=>!row.hidden).length,summary=dialog.querySelector<HTMLElement>('[data-hub-search-status]')
    if(summary)summary.textContent=query?count?`${count} of ${rows.length} players`:'No contacts match. Try another name or clear the search.':''
  }
  function savedPlayers() {
    const contacts = inbox?.contacts ?? []
    if(practiceInvite)return contacts.filter(person=>person.id!==owner)
    return page==='people' ? contacts.filter(contact=>!room?.members.some(member=>member.id===contact.id)) : contacts
  }
  function contactPicker() {
    return `<fieldset class="player-chat-contact-picker"><legend>Saved players</legend>
      <label for="player-contact-search" class="sr-only">Find a saved player</label>
      <input id="player-contact-search" type="search" value="${html(contactQuery)}" maxlength="100" placeholder="Find a saved player" autocomplete="off">
      ${initial.browser?'':'<div class="player-chat-selection"><p data-player-selection role="status"></p><button class="secondary" type="button" data-player-clear-selection hidden>Clear selection</button></div>'}
      <div class="player-chat-contact-list"></div><p data-no-contact-match hidden></p>
      <p data-contact-update role="status"></p>
    </fieldset>`
  }
  function paintSavedPlayers() {
    const list = dialog.querySelector<HTMLElement>('.player-chat-contact-list')
    const empty = dialog.querySelector<HTMLElement>('[data-no-contact-match]')
    if (!list || !empty) return
    const choices = savedPlayers()
    const available = new Set(choices.map(contact=>contact.id))
    for (const id of selected) if (!available.has(id)) selected.delete(id)
    const focused = list.contains(document.activeElement) ? (document.activeElement as HTMLInputElement).value : ''
    list.innerHTML=choices.map(contact=>
      `<label class="player-chat-contact" data-contact-name="${html(contact.name)}">
        ${teamChatAvatarHtml(contact.name)}<span>${playerCard(contact.id)?.favorite?'<span class="connection-star" aria-label="Favorite">★ </span>':''}${html(contact.name)}</span>
        <input type="${page==='new'?'radio':'checkbox'}" name="players" value="${html(contact.id)}"${selected.has(contact.id)?' checked':''}>
      </label>`).join('')
    filterSavedPlayers()
    if (focused) [...list.querySelectorAll('input')].find(input=>input.value===focused)?.focus({preventScroll:true})
    updatePlayerSubmit()
  }
  function filterSavedPlayers() {
    const rows = [...dialog.querySelectorAll<HTMLLabelElement>('[data-contact-name]')]
    const empty = dialog.querySelector<HTMLElement>('[data-no-contact-match]')
    if (!empty) return
    const query=contactSearchKey(contactQuery)
    for (const row of rows) row.hidden = !contactSearchKey(row.dataset.contactName??'').includes(query)
    if(practiceInvite){
      const hiddenPick=dialog.querySelector<HTMLInputElement>('[data-contact-name][hidden] input:checked')
      if(hiddenPick){
        hiddenPick.checked=false
        selected.clear()
        updatePlayerSubmit()
      }
    }
    empty.hidden = !inbox || rows.some(row=>!row.hidden)
    empty.textContent = rows.length ? 'No saved players match.' : page==='people'
      ? 'No saved players to add. Share an invite link to bring someone in.'
      : 'No saved players yet. Add a contact to start chatting.'
  }
  function updatePlayerSubmit() {
    const submit=dialog.querySelector<HTMLButtonElement>('[data-player-pick] button[type="submit"]')
    if (submit) submit.disabled=!inbox || page!=='group'&&!selected.size
    const summary=dialog.querySelector<HTMLElement>('[data-player-selection]')
    const recipient=practiceInvite&&inbox?.contacts.find(person=>selected.has(person.id))
    if(summary)summary.textContent=recipient?'To '+recipient.name:selected.size?`${selected.size} ${selected.size===1?'player':'players'} selected`:page==='group'?'No players selected. You can invite them later.':'Choose a saved player.'
    const clear=dialog.querySelector<HTMLButtonElement>('[data-player-clear-selection]')
    if(clear)clear.hidden=!selected.size
  }
  function composerMarkup(group: boolean) {
    if(practiceInvite&&!group){
      const {details}=practiceInvite
      const preview=`<div class="partner-invite-preview">
        <strong>Private message</strong>
        <p data-partner-preview>${html(partnerMessage(details,includeClub))}</p>
        ${details.club?`<label><input type="checkbox" data-partner-club ${includeClub?'checked':''}><span>Include ${html(details.club)}</span></label>`:''}
      </div>`
      if(!inbox)return busy?'':simpleButton('Retry contacts','data-player-refresh-contacts')
      if(!savedPlayers().length)return `<p>Save a player in Chats → Contacts, then return here to invite them.</p>${simpleButton('Refresh contacts','data-player-refresh-contacts')}`
      return `${preview}<form data-player-create data-player-pick>
        ${contactPicker()}
        <button type="submit">Review in chat</button>
        <p class="partner-invite-note">Review before sending. Accepting adds the practice to both calendars. Each player logs results privately.</p>
      </form>`
    }
    const contacts = inbox?.contacts ?? []
    const name = `<label>Group name<input name="name" maxlength="80" value="${html(groupName)}" placeholder="Friday practice" required></label>`
    if (initial.browser) return `<form data-player-create>${name}
      ${contacts.length?`<fieldset><legend>Add saved players</legend>${contacts.map(contact=>
        `<label class="entry-check"><input type="checkbox" name="players" value="${html(contact.id)}"${selected.has(contact.id)?' checked':''}>${html(contact.name)}</label>`).join('')}</fieldset>`:
        '<p>Create the group, then share its invite link with your players.</p>'}
      <button type="submit">Create group</button></form>`
    const typeButton = (label: string, target: ComposerPage) =>
      `<button class="secondary" type="button" data-player-mode="${target}" aria-pressed="${page===target}">${label}</button>`
    return `<p class="player-chat-compose-intro">${group?'Name your group and choose up to 20 players. You can invite more after creating it.':'Choose a saved player to start a private chat.'}</p><div class="player-chat-modes" role="group" aria-label="Chat type">${typeButton('One player','new')}${typeButton('Group','group')}</div>
      <form data-player-create data-player-pick>
        ${group?name:''}
        ${contactPicker()}
        <button type="submit">${group?'Create group':'Start chat'}</button>
      </form>
      ${phoneInvitationButton()}
      <div class="player-chat-actions">${simpleButton(canPickPlayers()?'Invite by link':'Add contact','data-player-invite')}${simpleButton('Refresh contacts','data-player-refresh-contacts')}</div>
      ${sharedMarkup()}
      <details class="player-chat-paste-invite"><summary>Use a contact invite</summary>
        <form data-player-join><label>Invite link<input name="invite" type="url" autocomplete="off" placeholder="Paste invite link" required></label>
        <button class="secondary" type="submit">Review invite</button></form>
      </details>`
  }
  function peopleMarkup() {
    const existing=shared&&shared.room===room?.id?sharedMarkup():''
    const invite=existing&&!initial.browser?existing:`<section class="player-chat-invite">
      <h3>Invite by link</h3>
      <p>Players can sign in or create a free account, then join this group.</p>
      ${existing||simpleButton('Create invite link','data-player-group-invite')}
    </section>`
    if(!initial.browser&&inbox&&!savedPlayers().length){
      return chatSheetIdentity(room?.title??'Group chat','Group chat')+invite
    }
    return `${initial.browser?'':chatSheetIdentity(room?.title??'Group chat','Choose players to add')}<form data-player-add-many data-player-pick>
      ${contactPicker()}
      <button type="submit">Add selected players</button>
    </form>
    ${invite}`
  }
  function roomActions(value: PlayerChatRoom) {
    const isPinned=preferences.read().pinned.includes(playerInboxKey(value.id))
    return `<div class="player-chat-actions${initial.browser?'':' player-chat-room-actions'}"${initial.browser?'':' role="group" aria-label="Conversation actions"'}>
      ${simpleButton((initial.browser?'':'<span class="chat-sheet-button-icon" aria-hidden="true">'+nativeActionIcon('settings')+'</span>')+'Manage chat','data-player-management')}
      <button type="button" class="secondary" data-player-pin aria-label="${html((isPinned?'Unpin ':'Pin ')+value.title)}" title="${isPinned?'Unpin chat':'Pin chat'}" aria-pressed="${isPinned}">${initial.browser?isPinned?'Unpin chat':'Pin chat':`<span class="chat-sheet-button-icon" aria-hidden="true">${nativeActionIcon('pin')}</span>`}</button>
      ${value.manage&&!initial.browser?simpleButton(chatSheetButtonIcon('members')+'Add people','data-player-people'):''}
      ${value.manage&&initial.browser?simpleButton(shared?'Replace invite link':'Invite players','data-player-group-invite'):''}</div>`
  }
  function groupAgenda(value: PlayerChatRoom, content: string) {
    const match=value.exhibitions?.find(game=>game.upcoming)
    const practice=value.practice
    if(initial.browser||!firstPartyBuild||!value.group||practiceDraft||exhibitionDraft||
        value.practicePoll||(!match&&!practice))return content
    // Only preserve the disclosure for these exact plans in the same open room.
    const previous=value.id===renderedRoomId?dialog.querySelector<HTMLDetailsElement>('.room-agenda'):null
    const key=[match?.id,match?.startsAt,practice?.id,practice?.revision,practice?.startsAt,practice?.queue?.mine?.until].join('|')
    const directed=focusPractice||focusExhibition||!!practice?.queue?.mine?.until
    const linked=(practice&&initial.practice===practice.id)||(match&&initial.exhibition===match.id)
    // New or changed plans must surface even in a conversation with messages.
    const showOnArrival=linked||value.id===renderedRoomId||!value.messages.length
    const open=directed||(previous?.dataset.planKey===key?previous.open:showOnArrival)
    const title=practice&&match?'Practice & match':practice?'Practice':'Match'
    const startsAt=practice?.startsAt??match?.startsAt
    const time=startsAt&&!(practice&&match)?new Intl.DateTimeFormat(undefined,{
      weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
    }).format(new Date(startsAt)):''
    return `<details class="room-agenda" data-plan-key="${html(key)}"${open?' open':''}>
      <summary><span class="chat-plan-icon" aria-hidden="true">${practice?websiteUi.icons.calendar:websiteUi.icons.leagues}</span>
       <span><strong>${title}</strong>${time?'<small>'+html(time)+'</small>':''}</span>
       <span class="agenda-chevron" aria-hidden="true">${nativeActionIcon('down')}</span>
      </summary>${content}</details>`
  }

  function roomMarkup(value: PlayerChatRoom, settingsOpen=false) {
    const managed=firstPartyBuild&&!initial.browser
    const names = value.members.map(member=>`<li><strong>${html(member.name)}</strong><div class="player-chat-actions">
      ${simpleButton('Block<span class="sr-only"> '+html(member.name)+'</span>','data-player-block',member.id)}
      ${value.manage&&!managed?simpleButton('Remove<span class="sr-only"> '+html(member.name)+'</span>','data-player-remove',member.id):''}</div></li>`).join('')
    const earlier=!value.group&&value.id===initial.room&&olderCheck&&!value.messages.some(item=>item.id===olderCheck?.id)?olderCheck:undefined
    const messages = (earlier?[earlier,...value.messages]:value.messages).map(post=>`<li class="player-chat-post" data-mine="${post.author===owner}"${!value.group&&value.id===initial.room&&targetCheck?.messageId===post.id?' data-score-focus tabindex="-1"':''}>
      ${post===earlier?'<strong>Earlier score check</strong>':''}
      <div><strong>${post.author===owner?'You':html(post.name)}</strong><time datetime="${html(post.createdAt)}">${html(new Date(post.createdAt).toLocaleString())}</time></div>
      <p>${html(post.body)}</p>
      ${!value.group&&!initial.browser&&post.scoreCheck?`<section class="score-reply" data-state="${post.scoreCheck}">
       <strong>${scoreCheckStates[post.scoreCheck]}</strong>
       ${post.author!==owner&&post.scoreCheck==='pending'?`
        <button type="button" data-review-score="${html(post.id)}">Review score</button>`:''}
       </section>`:''}
      ${post.author!==owner?`<details><summary>Report message</summary><form data-player-report="${html(post.id)}">
      ${initial.browser?`<label>Reason<select name="reason"><option value="harassment">Harassment</option><option value="spam">Spam</option>
      <option value="inappropriate">Inappropriate content</option><option value="other">Other</option></select></label>`:
      `<label>Reason<select name="reason" required>${reportReasons}</select></label>
      ${reportAdvice}
      <p>TenAceIQ receives this message privately for review.</p>
      <label class="player-report-block"><input type="checkbox" name="block">Also block this player</label>
      <p>Blocking stops direct chat and hides their posts. You may still share groups or events.</p>`}
      <button type="submit" class="secondary">Report</button></form></details>`:''}</li>${post===earlier?'<li class="score-history-break">Recent messages</li>':''}`).join('')
    const choices = (inbox?.contacts??[]).filter(contact=>!value.members.some(member=>member.id===contact.id))
    const matches=managed&&value.exhibitions&&!practiceDraft?exhibitionMarkup(value.exhibitions,owner,value.manage,exhibitionDraft):''
    const canPoll=managed&&value.practicePoll===null
    const practice=value.practice===undefined||exhibitionDraft?''
      :managed&&value.practicePoll?practicePollCard(value.practicePoll,value.manage,ballot)
      :canPoll&&value.manage&&practiceDraft?.polling&&practiceDraft.poll?pollBuilder(practiceDraft.poll,practiceDraft.capacity,readSavedCourts(owner),!!value.weekly)
      :groupPracticeCard(value.practice,value.manage,practiceDraft,{native:!initial.browser,canPoll,managed,weekly:managed?value.weekly:undefined,
        copy:value.practice?practiceCopies.get(value.practice.id):undefined})
    const overview=managed&&value.group&&value.practice&&value.weekly&&!value.practicePoll&&!practiceDraft&&!exhibitionDraft
      ?practiceOverview(value.practice,value.weekly,value.manage):''
    const plans=matches&&practice&&!value.exhibitions?.length&&!value.practice&&!value.practicePoll&&!exhibitionDraft&&!practiceDraft
      ? `<div class="exhibition-launchers" role="group" aria-label="Plan with this group">
          <button class="secondary" type="button" data-practice-start aria-label="Schedule practice">
           <span class="chat-plan-icon" aria-hidden="true">${websiteUi.icons.calendar}</span>Practice
          </button>
          <button class="secondary" type="button" data-exhibition-start aria-label="Plan a match">
           <span class="chat-plan-icon" aria-hidden="true">${websiteUi.icons.leagues}</span>Match
          </button>
         </div>` : matches+overview+practice
    const attendance=managed&&value.manage&&value.weekly&&!practiceDraft&&!exhibitionDraft?weeklyAttendance(value.weekly.attendance):''
    return `${initial.browser?roomActions(value):''}
      ${groupAgenda(value,plans+attendance)}
      ${managed&&value.partnerOffer?partnerPracticeCard(value.partnerOffer,owner,suggestion):''}
      ${managed&&value.partnerSessions?.length?practiceDay.cards(value.partnerSessions,!!value.partnerOffer,value.title):''}
      ${value.hit!==undefined&&(value.hit||hitDraft||!value.partnerOffer&&!invitedPlayer)?chatHitCard(value.hit,owner,hitDraft,readSavedCourts(owner),value.confirmedHit,value.canSuggestHit===true,!initial.browser,value.canOfferTimes,chosenStart(value),hitCopies.get(value.id),!!initial.openHitCalendar):''}
      ${sharedMarkup()}
      <details class="player-chat-options"${settingsOpen?' open':''}><summary>${value.group?'Group settings':'Player settings'}</summary>
      ${managed?`<p class="player-chat-management-hint">${value.group?'Members and chat options are in Manage chat.':'Hide this conversation in Manage chat.'}</p>`:simpleButton('Hide from my chats','data-player-hide')}
      ${value.manage?`${initial.browser?'':simpleButton(value.logo?'Edit group icon':'Add group icon','data-player-icon')}
      ${simpleButton('Turn off invite links','data-player-revoke-links')}
      ${initial.browser&&choices.length?`<form data-player-add><label>Add a saved player<select name="player">${choices.map(contact=>`<option value="${html(contact.id)}">${html(contact.name)}</option>`).join('')}</select></label>
      <button class="secondary" type="submit">Add to group</button></form>`:''}`:''}
      ${value.logo&&!firstPartyBuild?chatIconSupportHtml:''}
      ${initial.browser?'':`<h3 class="player-chat-room-members-title">${managed?'Message safety':'Chat members'}</h3>`}<ul aria-label="Chat members">${names}</ul>
      ${value.group&&!managed?simpleButton(value.manage?'Delete group':'Leave group','data-player-leave'):''}</details>
      ${value.more?simpleButton('Load earlier messages','data-player-earlier'):''}
      <ol class="player-chat-messages" role="list" aria-label="Messages" tabindex="0">${messages||(initial.browser?'<li>Start the conversation.</li>':
       `<li class="conversation-start"><img src="./brand/tennis/bench-v2.webp" width="1200" height="400" alt="" decoding="async"><strong>Start the conversation.</strong><span>${value.group?'Ask who’s free and pick a court.':'Say hello or suggest a time to hit.'}</span></li>`)}</ol>
      ${invitedPlayer&&practiceInvite?attachedPractice(practiceInvite.share(invitedPlayer,includeClub)):''}
      <form data-player-send><label for="player-chat-message"${initial.browser?'':' class="sr-only"'}>Message</label><textarea id="player-chat-message" name="body" required maxlength="2400" ${initial.browser?'rows="2"':'rows="1" placeholder="Message…"'}>${html(draft)}</textarea>
      <button type="submit"${!initial.browser&&!draft.trim()?' disabled':''}>${initial.browser?'Send':chatSheetButtonIcon('send')+'<span class="sr-only">Send</span>'}</button></form>`
  }

  function invitationMarkup() {
    if(initial.browser)return invitation?`<p>${invitation.group?'Join':'Connect with'} <strong>${html(invitation.title)}</strong>.</p>
      <button type="button" data-player-accept>${invitation.group?'Join group':'Save player'}</button>`:
      token?'<p>Check who’s inviting you before joining a group or saving a player.</p><button type="button" data-player-preview-retry>'+ (previewing?'Checking invite…':'Retry invite')+'</button>':''
    if(accepted){
      const {kind,id}=accepted,group=kind==='group'
      const player=!group&&inbox?.contacts.find(contact=>contact.id===id)
      return `<section class="player-invitation-preview" data-invitation-state="accepted" aria-label="Invitation details" aria-busy="${busy}">
        ${chatInviteArtwork(accepted.kind)}
        ${player?`<div class="player-invitation-details"><h3 id="invite-identity">${html(player.name)}</h3><p>You’re in each other’s contacts.</p></div>
          <button type="button" data-player-direct="${html(player.id)}">${chatSheetButtonIcon('plane')}Message<span class="sr-only"> ${html(player.name)}</span></button>
          ${firstPartyBuild?`<button type="button" class="secondary" data-plan-player="${html(player.id)}">Plan a hit<span class="sr-only"> with ${html(player.name)}</span></button>`:''}`:
        `<div class="player-invitation-details"><p>${group?'You joined the group. Reopen the chat to see its messages.':'Your connection is saved. Refresh contacts to see the player.'}</p></div>
          <button type="button" data-retry-invitation-read>${group?'Open group chat':'Refresh contacts'}</button>`}
      </section>`
    }
    if(!token)return ''
    const state=previewing?'checking':invitation?'ready':'retry'
    const context=invitation?chatInviteArtwork(invitation.group?'group':'player'):
      chatSheetIdentity(previewing?'Checking invitation':'Check this invitation',previewing?'Finding the player or group for this link.':'Retry this link or ask the sender for a new invitation.')
    return `<section class="player-invitation-preview" data-invitation-state="${state}" aria-label="Invitation details" aria-busy="${busy}">
      ${context}
      ${invitation?`<div class="player-invitation-details"><h3 id="invite-identity">${html(invitation.title)}</h3>
        <p>${invitation.group?'Only join groups you recognize. Members can see your chat name and messages.':'Only connect with someone you know. You’ll appear in each other’s contacts. No message is sent.'}</p></div>
        <button type="button" data-player-accept>${chatSheetButtonIcon(invitation.group?'members':'plus')}${invitation.group?'Join group':'Save player'}</button>
        ${invitation.group||inviteReturn?`<p class="player-invitation-note">${invitation.group?'You can leave or hide this group later.':`After saving, you’ll return to your ${inviteReturn==='group'?'group setup':'new chat'} with this player selected.`}</p>`:''}`:
        previewing?'':'<button type="button" data-player-preview-retry>Retry invite</button>'}
    </section>`
  }

  function invitationStatus() {
    if(previewing)return 'Checking invite…'
    if(accepted)return pending?.action==='direct'||accepted.kind==='group'?'Opening chat…':'Refreshing contacts…'
    return invitation?.group?'Joining group…':'Saving player…'
  }

  function render(focus = false) {
    if (!active()) return
    const roomScroll=!initial.browser&&page==='room'&&room?.id===renderedRoomId?dialog.querySelector<HTMLElement>('.player-chat-content')?.scrollTop??0:0
    const settingsOpen = dialog.querySelector<HTMLDetailsElement>('.player-chat-options')?.open
    const openPracticeDetails=dialog.querySelector<HTMLDetailsElement>('[data-practice-players][open]')?.dataset.practicePlayers
    const openRolls=new Set(Array.from(dialog.querySelectorAll<HTMLElement>('[data-week-roll][open]'),item=>item.dataset.weekRoll))
    const showPlayers=room?.id===renderedRoomId&&!!dialog.querySelector('.practice-overview[open] [data-overview-players][aria-expanded=true]')
    const openMatches=new Set(Array.from(dialog.querySelectorAll<HTMLElement>('[data-exhibition-open][open]'),d=>d.dataset.exhibitionOpen))
    const inviteTitle=accepted?accepted.kind==='group'?'Group joined':'Player saved':invitation&&!initial.browser?invitation.group?'Group invitation':'Player invitation':'Chat invitation'
    const title = page==='room' ? room?.title ?? 'Conversation' : page==='group' ? 'New group' : page==='new' ? (practiceInvite?'Invite a partner':'New chat') : page==='people' ? 'Add people' : page==='invite' ? inviteTitle : planHit?(initial.firstHit?'Your first hit':'Plan a hit'):'Players & groups'
    const contents = page==='inbox' ? inboxMarkup() : isComposing() ? composerMarkup(page==='group') : page==='people' ? peopleMarkup() : page==='room' && room ? roomMarkup(room,settingsOpen&&room.id===renderedRoomId) :page==='invite'?invitationMarkup():''
    const sourceExit=initial.closeToSource&&page!=='people'&&!(page==='invite'&&inviteReturn)
    const backLabel = page==='inbox'||sourceExit||initial.compose&&page!=='invite'&&page!=='people'?'Close':'Back'
    const backName = backLabel==='Close'?'Close':page==='people'?'Back to group':page==='invite'&&inviteReturn?inviteReturn==='group'?'Back to new group':'Back to new chat':'Back to players &amp; groups'
    const composeSheet=!initial.browser&&(isComposing()||page==='people')
    const inviteSheet=!initial.browser&&page==='invite'
    const hubSheet=!initial.browser&&page==='inbox'
    const roomSheet=!initial.browser&&page==='room'
    dialog.classList.toggle('player-chat-compose-sheet',composeSheet)
    dialog.classList.toggle('player-chat-invite-sheet',inviteSheet)
    dialog.classList.toggle('player-chat-hub-sheet',hubSheet)
    dialog.classList.toggle('player-chat-room-sheet',roomSheet)
    dialog.classList.toggle('native-chat-sheet',composeSheet||hubSheet||roomSheet||inviteSheet)
    dialog.classList.toggle('chat-management-dialog',composeSheet||hubSheet)
    const eyebrow=hubSheet&&planHit?(initial.firstHit?'MY FIRST WEEK':'MY LAB'):inviteSheet&&accepted?.kind==='player'?'MY PLAYERS':
      roomSheet?room?.group?'GROUP CHAT':'PLAYER CHAT':'CHATS'
    const heading=composeSheet||hubSheet||roomSheet||inviteSheet?chatSheetHeader(title,eyebrow,'management',busy&&!previewing):`<header class="team-invite-heading"><h2 id="player-chats-title" tabindex="-1">${page==='room'&&room?.logo?teamChatAvatarHtml(title,room.logo):''}${html(title)}</h2>
      <div class="player-chat-header-actions">${page==='room'&&room?.manage&&!initial.browser?simpleButton('Add people','data-player-people'):''}
      <button class="secondary" type="button" data-player-back aria-label="${backName}"${busy&&!previewing?' disabled':''}>${backLabel}</button></div></header>`
    const feedback=busy?inviteSheet?invitationStatus():'Working…':notice
    dialog.innerHTML = `${heading}<p class="player-chat-feedback${inviteSheet&&previewing?' sr-only':''}" tabindex="-1" role="status">${html(feedback)}</p>
      ${pending&&!busy?simpleButton('Retry same action','data-player-retry'):''}
      ${retryVisit&&!busy?simpleButton(retryVisit.plan?'Retry opening plan':'Retry opening chat','data-retry-visit'):''}
      <fieldset class="player-chat-content"${busy||pending||retryVisit?' disabled':''}>${contents}
      ${page==='inbox'&&(!planHit||!inbox)||page==='room'&&!roomSheet?simpleButton('Refresh','data-player-refresh'):''}</fieldset>`
    if(composeSheet||hubSheet||roomSheet||inviteSheet){
      dialog.querySelector('h2')!.id='player-chats-title'
      if(inviteSheet&&dialog.querySelector('#invite-identity'))dialog.querySelector('h2')!.setAttribute('aria-describedby','invite-identity')
      const exit=dialog.querySelector<HTMLButtonElement>('[data-management-close]')!
      exit.removeAttribute('data-management-close');exit.setAttribute('data-player-back','');exit.setAttribute('aria-label',backName.replace('&amp;','&'));exit.textContent=backLabel
      if(roomSheet){
        const header=dialog.querySelector<HTMLElement>('.chat-sheet-heading')!
        header.classList.add('player-chat-room-heading')
        header.querySelector('h2')!.innerHTML=teamChatAvatarHtml(title,room?.logo)+`<span class="player-chat-room-title">${html(title)}</span>`
        const tools=document.createElement('div');tools.className='player-chat-room-header-tools';exit.replaceWith(tools);tools.append(exit)
        tools.insertAdjacentHTML('beforeend','<button type="button" class="secondary" data-player-refresh aria-label="Refresh" title="Refresh messages"><span aria-hidden="true">↻</span></button>')
        if(room)header.insertAdjacentHTML('beforeend',roomActions(room))
        header.querySelectorAll<HTMLButtonElement>('.player-chat-room-actions button,[data-player-refresh]').forEach(button=>{button.disabled=busy||Boolean(pending||retryVisit)})
      }
    }
    const click = (selector: string,handler: (button: HTMLButtonElement) => void) => {
      dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(button=>{button.onclick=()=>handler(button)})
    }
    const form = (selector: string,handler: (fields: FormData,element: HTMLFormElement) => void) => {
      dialog.querySelectorAll<HTMLFormElement>(selector).forEach(element=>{
        element.onsubmit=event=>{event.preventDefault();handler(new FormData(element),element)}
      })
    }
    const practiceList = dialog.querySelector<HTMLDetailsElement>('[data-practice-players]')
    if (practiceList && openPracticeDetails && practiceList.dataset.practicePlayers===openPracticeDetails) practiceList.open = true
    if(room?.id===renderedRoomId)dialog.querySelectorAll<HTMLDetailsElement>('[data-week-roll]').forEach(item=>{
      if(openRolls.has(item.dataset.weekRoll))item.open=true
    })
    if (room?.id===renderedRoomId) dialog.querySelectorAll<HTMLDetailsElement>('[data-exhibition-open]').forEach(d=>{
      if (openMatches.has(d.dataset.exhibitionOpen)) d.open=true
    })
    const history = dialog.querySelector<HTMLElement>('.player-chat-messages')
    if(room?.partnerOffer)bindPartnerPractice(dialog,room.id,room.partnerOffer,next=>{suggestion=next},input=>void act(input))
    if(room?.partnerSessions?.length)practiceDay.bind(dialog,room.id,room.partnerSessions,room.title,input=>void act(input))
    dialog.querySelectorAll<HTMLElement>('[data-partner-session]').forEach(card=>{
      const session=room?.partnerSessions?.find(s=>s.id===card.dataset.partnerSession)
      if(session?.myEvent)bindChallenge(card,client,owner,active,{practice:session.id,event:session.myEvent})
    })
    dialog.querySelectorAll<HTMLButtonElement>('[data-partner-drill]').forEach(button=>{
      button.onclick=async()=>{
        if(!firstPartyBuild||initial.browser||busy||checkingPractice||partnerDrill?.isOpen()||!room||room.group)return
        const id=room.id,practice=button.closest<HTMLElement>('[data-partner-session]')?.dataset.partnerSession
        const session=room.partnerSessions?.find(s=>s.id===practice)
        const status=button.parentElement?.querySelector<HTMLElement>('[role=status]')
        const currentRoom=()=>active()&&page==='room'&&room?.id===id
        const present=()=>currentRoom()&&button.isConnected&&dialog.contains(button)
        if(!present()||!session?.myEvent||!status)return
        const hint=status.textContent
        checkingPractice=true
        button.disabled=true
        status.textContent='Checking Calendar…'
        try{
          const practice=await loadPartnerDrill(client,owner,present,session)
          if(!present())return
          if(!practice){status.textContent='Practice changed. Check Calendar for the latest details.';return}
          const peers=room.members.filter(member=>member.id!==owner)
          let sent=false
          const fromPartner={session,playerId:peers.length===1?peers[0].id:undefined,onInvited:()=>{sent=true}}
          const returned=()=>{
            partnerDrill=undefined
            if(!present())return
            const progress=button.closest('[data-partner-session]')?.querySelector<HTMLDetailsElement>('[data-partner-week]')
            if(progress)progress.open=false
            button.focus({preventScroll:true})
            if(sent&&!draft&&!pending&&!practiceDay.hasDraft())void refreshRoom(id,true)
          }
          if(practice==='completed'){
            const {openPracticeCompletion}=await import('./practice-completion-view')
            if(!present())return
            status.textContent=hint
            partnerDrill=openPracticeCompletion(client,owner,currentRoom,session.myEvent,button,returned,'',fromPartner)
            return
          }
          const {openLevelUp}=await import('./level-up-view')
          if(!present())return
          status.textContent=hint
          partnerDrill=openLevelUp(client,owner,currentRoom,{view:'scheduled-focus',...practice,fromPartner,onClose:returned})
        }catch{
          if(present())status.textContent='Couldn’t check Calendar. Try again.'
        }finally{
          checkingPractice=false
          button.disabled=false
        }
      }
    })
    click('[data-partner-detach]',()=>{
      invitedPlayer=''
      render()
      dialog.querySelector<HTMLElement>('#player-chat-message')?.focus()
    })
    history?.querySelectorAll<HTMLButtonElement>('[data-review-score]').forEach(button=>{button.onclick=()=>{
      if(!active()||busy||pending||!room||room.group||scoreReview?.isOpen())return
      const source=room.id
      const post=room.messages.find(item=>item.id===button.dataset.reviewScore)??
        (room.id===initial.room&&olderCheck?.id===button.dataset.reviewScore?olderCheck:undefined)
      if(!post||post.author===owner||post.scoreCheck!=='pending')return
      scoreReview=openScoreReview(post,button,(decision,text)=>{
        if(!active()||room?.id!==source||busy||pending)return
        void act({action:'score_check_reply',room:source,id:post.id,decision,...(text?{text}:{})})
      })
    }})
    if (history) history.scrollTop = history.scrollHeight - historyAnchor
    if(roomSheet){
      const panel=dialog.querySelector<HTMLElement>('.player-chat-content')!
      panel.scrollTop=roomScroll
    }
    renderedRoomId=roomSheet?room?.id??null:null
    bindTeamChatAvatars(dialog)
    const club=dialog.querySelector<HTMLInputElement>('[data-partner-club]')
    if(club&&practiceInvite)club.onchange=()=>{
      includeClub=club.checked
      dialog.querySelector<HTMLElement>('[data-partner-preview]')!.textContent=partnerMessage(practiceInvite.details,includeClub)
    }
    bindChatIconSupport(dialog,active)
    click('[data-player-back]',()=>{back()})
    if(hubSheet){
      filterHubPlayers()
      const search=dialog.querySelector<HTMLInputElement>('#player-hub-search')
      if(search){
        bindTabSearch(search,{live:true,canClear:()=>active()&&!busy&&!pending})
        search.oninput=()=>{hubQuery=search.value;filterHubPlayers()}
      }
    }
    click('[data-player-clear-selection]',()=>{
      if(!active()||busy||pending)return
      selected.clear();dialog.querySelectorAll<HTMLInputElement>('.player-chat-contact-list input').forEach(input=>{input.checked=false});updatePlayerSubmit()
      dialog.querySelector<HTMLInputElement>('#player-contact-search')?.focus({preventScroll:true})
    })
    click('[data-player-preview-retry]',()=>{if(token)void preview(token)})
    click('[data-player-retry]',()=>{if(pending)void act(pending,planOnOpen)})
    click('[data-retry-visit]',()=>{
      const visit=retryVisit
      if(visit)void run(()=>visitPlayer(visit))
    })
    click('[data-player-people]',openPeople)
    click('[data-player-management]',button=>{
      if(!room||management?.isOpen())return
      if(draft.trim()){notice='Send or clear your draft before managing this chat.';render();return}
      button.focus({preventScroll:true})
      const target=room
      management=openChatManagement(client,owner,target.id,active,{
        hide:()=>preferences.hide(playerInboxKey(target.id)),invite:target.manage?openPeople:undefined,
        closed:result=>{
          management=null;if(!active())return
          if(['deleted','left','hidden','access'].includes(result)){preferences.remember(playerInboxKey(target.id));stopLive();room=null;shared=null;page='inbox';void openInbox()}
          else if(result==='members')void run(()=>loadRoom(target.id)).then(()=>{
            if(!initial.browser&&active()&&page==='room'&&room?.id===target.id&&Array.from(document.querySelectorAll('dialog[open]')).at(-1)===dialog)dialog.querySelector<HTMLButtonElement>('[data-player-management]')?.focus({preventScroll:true})
          })
        },
      })
    })
    click('[data-player-hide]',button=>{
      if(!room||visibilityMenu?.isOpen())return
      if(draft.trim()){notice='Send or clear your draft before hiding this chat.';render();return}
      const target=room
      visibilityMenu=openChatVisibilityMenu(target.title,!!preferences.read().hidden?.includes(playerInboxKey(target.id)),button,active,()=>{
        visibilityMenu=null;const key=playerInboxKey(target.id)
        if(preferences.read().hidden?.includes(key)){preferences.restore(key);render();return}
        preferences.hide(key);stopLive();room=null;shared=null;page='inbox';void openInbox()
      })
    })
    click('[data-player-refresh]',()=>{
      if (page==='room'&&initial.rematch&&(!room || room.hit===undefined)) void openRematch(initial.rematch)
      else if(page==='room'&&room)void refreshRoom(room.id)
      else void openInbox()
    })
    click('[data-player-new]',()=>{openComposer('new')})
    click('[data-player-group]',()=>{openComposer('group')})
    click('[data-player-mode]',button=>{const next=button.dataset.playerMode;if(next==='new'||next==='group')openComposer(next)})
    click('[data-player-refresh-contacts]',()=>{void refreshContacts(undefined,planHit)})
    click('[data-player-pin]',button=>{
      if (!room || !preferences) return
      const key=playerInboxKey(room.id)
      preferences.toggle(key)
      const pinned=preferences.read().pinned.includes(key)
      if(initial.browser)button.textContent=pinned?'Unpin chat':'Pin chat'
      button.title=pinned?'Unpin chat':'Pin chat'
      button.setAttribute('aria-pressed',String(pinned))
      button.setAttribute('aria-label',(pinned?'Unpin ':'Pin ')+room.title)
    })
    click('[data-personal-pick]',button=>{
      if (!active()||busy||pending||personalInvite?.isOpen())return
      contactRequest++
      personalInvite=openPersonalInvite(transport,inviteNames,button,active,changed=>{
        personalInvite=undefined
        if(!changed||!active())return
        void refreshContacts().then(()=>{
          if(!active())return
          if(isComposing()){contactWatchUntil=Date.now()+90_000;scheduleContactCheck()}
          const target=planHit?'[data-player-refresh-contacts], [data-plan-player], [data-personal-pick]':'[data-personal-pick]'
          dialog.querySelector<HTMLButtonElement>(target)?.focus({preventScroll:!planHit})
        })
      })
    })
    if(hubSheet&&inbox?.personalInvites?.length)bindInviteNames(dialog,inbox.personalInvites,inviteNames,active,id=>{
      if(inbox?.personalInvites?.some(link=>link.id===id))void act({action:'revoke_personal',id})
    })
    click('[data-player-invite]',()=>{void act({action:!initial.browser&&inbox?.connections?'personal_invite':'invite',token:newPlayerChatInvite()})})
    for(const list of dialog.querySelectorAll<HTMLElement>('.personal-links'))list.onclick=event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-renew-link]')
      const id=button?.dataset.renewLink
      if(!button||!id||button.disabled||busy||pending||!active())return
      const expired=inbox?.connections?.history.some(item=>!item.player&&item.id===id)
      if(!expired&&!inbox?.personalInvites?.some(item=>item.id===id))return
      const name=inviteNames.get(id)||'this player'
      if(confirm(expired?'Create a new invitation for '+name+'?':'Replace the old link for '+name+'? It will stop working, even if you cancel sharing.'))
        void act({action:'renew_link',id,token:newPlayerChatInvite()})
    }
    click('[data-connection-seen]',button=>{
      const id=button.dataset.connectionSeen
      if(id)void act({action:'seen_connection',id})
    })
    click('[data-connection-star]',button=>{
      const id=button.dataset.connectionStar
      if(id&&playerCard(id))void act({action:playerCard(id)?.favorite?'unfavorite':'favorite',id})
    })
    click('[data-connection-hide]',button=>{
      const id=button.dataset.connectionHide
      if(id)void act({action:'hide_rating',id})
    })
    click('[data-connection-tiq]',button=>{
      const id=button.dataset.connectionTiq,person=inbox?.contacts.find(p=>p.id===id)
      if(!id||!person||!active()||busy||pending)return
      button.disabled=true
      const current=()=>active()&&button.isConnected&&!busy&&!pending
      void loadTiqAccount(client,owner,current).then(({head})=>{
        if(!current())return
        if(!head){notice='Complete your TiQ assessment in My Lab first.';render(true);return}
        const rating=starterResult(head.answers).score
        if(confirm('Share your TiQ of '+rating+' with '+person.name+'? Only this score is shared. You can hide it later.'))
          void act({action:'share_rating',id,rating})
      }).catch(()=>{if(current()){notice='Couldn’t load your TiQ. Try again.';render(true)}}).finally(()=>{button.disabled=false})
    })
    click('[data-player-group-invite]',()=>{if(room)void act({action:'invite',room:room.id,token:newPlayerChatInvite()})})
    click('[data-player-icon]',button=>{
      const target=room
      if (!target?.manage || iconEditor) return
      iconEditor=openChatIconEditor({name:target.title,logo:target.logo,kind:'Group'},active,async choice=>{
        const {data}=await client.auth.getSession()
        if (!active() || data.session?.user.id!==owner) throw Error('Sign in again to update the icon.')
        const change=chatIconChange(choice)
        const path=playerChatApiUrl()+'/branding', body={room:target.id,...change}
        const headers={Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json',...chatIconHeaders}
        const response=await CapacitorHttp.post({url:'https://www.tenaceiq.com'+path,headers,data:body,responseType:'json',
          disableRedirects:true,connectTimeout:12000,readTimeout:20000})
        if (!active() || response.status!==200 || response.data?.ok!==true || response.data?.releaseScope!=='first-party' ||
          response.data?.owner!==owner || response.data?.roomId!==target.id || response.data?.hasLogo!==Boolean(choice) ||
          'preset' in change&&response.data?.preset!==change.preset) {
          throw Error('The icon change could not be confirmed. Refresh your chat.')
        }
      },changed=>{
        iconEditor=null
        if (!active()) return
        if (changed) void run(()=>loadRoom(target.id))
        else button.focus()
      })
    })
    const match=room?.exhibitions?.find(game=>game.upcoming)
    click('[data-exhibition-start]',()=>{
      exhibitionDraft={kind:'plan',date:'',time:'',spots:4,clubId:listedHittingClub(readSavedCourts(owner).home)?.id??''}
      notice='';render();dialog.querySelector<HTMLElement>('#exhibition-heading')?.focus()
    })
    click('[data-exhibition-rematch]',button=>{
      const game=room?.exhibitions?.find(g=>!g.upcoming&&g.id===button.dataset.exhibitionRematch)
      if (!room?.manage||!game||match) return
      exhibitionDraft=exhibitionRematch(game)
      notice='';render();dialog.querySelector<HTMLElement>('#exhibition-heading')?.focus()
    })
    click('[data-exhibition-dismiss]',()=>{
      const edit=exhibitionDraft
      exhibitionDraft=undefined;notice='';render()
      if (edit?.kind==='plan'&&edit.rematch) {
        const history=dialog.querySelector<HTMLDetailsElement>('.exhibition-history')
        if (history) history.open=true
        dialog.querySelector<HTMLElement>('[data-exhibition-rematch="'+edit.rematch+'"]')?.focus()
        return
      }
      dialog.querySelector<HTMLElement>(edit?.kind==='score'?'[data-exhibition-edit="'+edit.id+'"]':'[data-exhibition-start]')?.focus()
    })
    click('[data-exhibition-reply]',button=>{
      if (room&&match) void act({action:'exhibition_reply',room:room.id,id:match.id,playing:button.dataset.exhibitionReply==='in'})
    })
    click('[data-exhibition-cancel]',()=>{
      if (room?.manage&&match&&confirm('Cancel this exhibition for everyone?')) void act({action:'exhibition_cancel',room:room.id,id:match.id})
    })
    click('[data-exhibition-directions]',button=>{
      const court=listedHittingClub(match?.clubId)
      if (court&&!directions?.isOpen()) directions=openCourtDirections(court,button,active)
    })
    click('[data-exhibition-calendar]',()=>{
      if (!room||!match) return
      const id=room.id
      void run(async()=>{
        await loadRoom(id)
        const latest=room?.exhibitions?.find(g=>g.upcoming&&g.id===match.id)
        if (!active()||!latest) throw Error('This match changed. Check the latest details.')
        const calendar=exhibitionCalendar(latest)
        await exportCoachFile(owner,active,new Blob([calendar],{type:'text/calendar'}),'TenAceIQ-exhibition.ics')
        notice='Calendar file prepared. Changes won’t sync automatically.'
      })
    })
    click('[data-exhibition-sub]',()=>{
      if (room?.manage&&match?.opening&&!match.requested) {
        void act({action:'exhibition_sub',room:room.id,id:match.id,opening:match.opening})
      }
    })
    click('[data-exhibition-invite]',()=>{if (room?.manage&&match&&(slotsForFourth(match)||match.opening)) openPeople()})
    click('[data-exhibition-ask]',()=>{
      if (!match||!slotsForFourth(match)||!room) return
      const id=room.id
      void run(async()=>{
        await loadRoom(id)
        const latest=room?.exhibitions?.find(g=>g.id===match.id)
        if (!latest||!slotsForFourth(latest)) throw Error('The lineup changed. Check the latest spots.')
        if (draft.trim()) throw Error('Finish your draft before asking for a fourth.')
        draft=exhibitionInvite(latest)
      },false).then(()=>{
        const box=dialog.querySelector<HTMLTextAreaElement>('#player-chat-message')
        if (box&&draft) {box.focus();box.scrollIntoView({block:'center'})}
      })
    })
    click('[data-exhibition-edit]',button=>{
      const game=room?.exhibitions?.find(g=>g.id===button.dataset.exhibitionEdit)
      if (!game) return
      exhibitionDraft={kind:'score',id:game.id,score:game.result?.score??'',partner:game.result?.partner??''}
      notice='';render();dialog.querySelector<HTMLElement>('[data-exhibition-score] :is(input,select)')?.focus()
    })
    click('[data-exhibition-clear]',button=>{
      const id=button.dataset.exhibitionClear
      if (room&&id&&confirm('Delete your private score and update your head-to-head record?')) void act({action:'exhibition_clear',room:room.id,id})
    })
    const exhibitionForm='[data-exhibition-plan],[data-exhibition-score]'
    dialog.querySelector<HTMLFormElement>(exhibitionForm)?.addEventListener('input',event=>{
      exhibitionDraft=exhibitionFields(event.currentTarget as HTMLFormElement)
    })
    form(exhibitionForm,(_,element)=>{
      if (!room?.exhibitions) return
      exhibitionDraft=exhibitionFields(element)
      try {void act(exhibitionRequest(room.id,owner,room.exhibitions,exhibitionDraft))}
      catch(error) {notice=message(error);render(true)}
    })
    click('[data-practice-start]',()=>{practiceDraft=newGroupPracticeDraft();render();dialog.querySelector<HTMLElement>('[data-group-practice] input')?.focus()})
    if(room?.group&&room.practicePoll!==undefined&&firstPartyBuild&&!initial.browser){
      const currentRoom=room
      bindPracticePoll(dialog,currentRoom,practiceDraft,ballot,readSavedCourts(owner).home??undefined,render,
        value=>{ballot=value},act,()=>{ballot=undefined;void refreshRoom(currentRoom.id)})
    }
    click('[data-practice-edit]',()=>{
      if (!room?.practice?.revision) return
      practiceDraft=newGroupPracticeDraft(room.practice)
      render()
      dialog.querySelector<HTMLElement>('[data-group-practice] input')?.focus()
    })
    click('[data-practice-dismiss]',()=>{practiceDraft=null;render();dialog.querySelector<HTMLElement>('[data-practice-start],[data-practice-edit]')?.focus()})
    const overview=dialog.querySelector<HTMLDetailsElement>('.practice-overview')
    if(overview&&room?.practice&&room.weekly){
      const id=room.id
      overview.querySelector('[data-pick-dates]')?.addEventListener('click',()=>{
        notice=''
        const feedback=dialog.querySelector('.player-chat-feedback')
        if(feedback)feedback.textContent=''
      })
      bindPracticeJoin(overview,room.practice,room.weekly,dates=>{
        if(!active()||!overview.isConnected||room?.id!==id||busy||pending||retryVisit)return
        void act({action:'practice_join_dates',room:id,dates})
      })
    }
    const playerToggle=overview?.querySelector<HTMLButtonElement>('[data-overview-players]')
    if(overview&&playerToggle){
      const displayPlayers=(visible:boolean)=>{
        playerToggle.setAttribute('aria-expanded',String(visible))
        playerToggle.textContent=visible?'Hide players':'Show players'
        overview.querySelectorAll<HTMLElement>('.practice-agenda-players').forEach(names=>{names.hidden=!visible})
      }
      if(showPlayers)displayPlayers(true)
      playerToggle.onclick=()=>displayPlayers(playerToggle.getAttribute('aria-expanded')!=='true')
    }
    const openDate=(id:string,fromOverview:boolean)=>{
      if(!room?.practice||busy||pending||retryVisit)return
      if(overview)overview.open=false
      selectPracticeDate(room,id)
      notice=''
      if(fromOverview)focusPractice=true
      render()
      if(!fromOverview)dialog.querySelector<HTMLElement>('[data-practice-date]')?.focus({preventScroll:true})
    }
    const dates=dialog.querySelector<HTMLSelectElement>('[data-practice-date]')
    if(dates)dates.onchange=()=>openDate(dates.value,false)
    click('[data-overview-date]',button=>openDate(button.dataset.overviewDate!,true))
    const reviewAttendance=(dateId?:string,playerId?:string)=>{
      if(!room?.manage||busy||pending||retryVisit)return
      const log=dialog.querySelector<HTMLDetailsElement>('.weekly-attendance')
      if(!log)return
      if(overview)overview.open=false
      log.open=true
      const list=log.querySelector<HTMLDetailsElement>('[data-week-roll="players"]')
      const date=Array.from(log.querySelectorAll<HTMLDetailsElement>('[data-week-roll]'))
        .find(day=>day.dataset.weekRoll===dateId)
      const target=Array.from(date?.querySelectorAll<HTMLButtonElement>('[data-attendance-player]')??[])
        .find(mark=>mark.dataset.attendancePlayer===playerId)
      if(!list||!date||!target){
        log.querySelector('summary')?.focus({preventScroll:true})
        log.scrollIntoView({block:'start'})
        return
      }
      list.open=false
      date.open=true
      target.closest('[role=group]')?.scrollIntoView({block:'center'})
      target.focus({preventScroll:true})
    }
    click('[data-overview-attendance]',()=>{
      const incomplete=room?.weekly?.attendance.find(day=>day.players.some(person=>person.attended===null))
      reviewAttendance(incomplete?.id,incomplete?.players.find(person=>person.attended===null)?.id)
    })
    click('[data-review-practice]',button=>reviewAttendance(button.dataset.reviewPractice,button.dataset.reviewPlayer))
    click('[data-attendance-player]',button=>{
      const id=button.closest<HTMLElement>('[data-week-roll]')?.dataset.weekRoll
      const day=room?.weekly?.attendance.find(item=>item.id===id)
      const player=day?.players.find(person=>person.id===button.dataset.attendancePlayer)
      if(!day||!room?.manage||!player||busy||pending)return
      const here=button.dataset.attendanceState==='true'
      void act({action:'practice_attendance',room:room.id,id:day.id,player:player.id,
        previous:player.attended,attended:player.attended===here?null:here})
    })
    click('[data-practice-cancel]',()=>{
      if(!room?.practice)return
      const question=room.weekly?.later.length?'Cancel practice on '+new Date(room.practice.startsAt).toLocaleDateString()+' for everyone? Other dates stay scheduled.':'Cancel this practice for everyone?'
      if(confirm(question))void act({action:'practice_cancel',room:room.id,id:room.practice.id})
    })
    click('[data-practice-lead]',button=>{
      const practice=room?.practice,reminder=practice?.queue?.reminder
      const minutes=Number(button.dataset.practiceLead)
      if(!room?.group||practice?.mine!=='in'||!practice.revision||!reminder||!validPracticeLead(minutes))return
      if(minutes===reminder.minutes){
        const panel=button.closest('details')
        if(panel){panel.open=false;panel.querySelector('summary')?.focus()}
        return
      }
      void act({action:'practice_reminder',room:room.id,id:practice.id,revision:practice.revision,version:reminder.version,minutes})
    })
    click('[data-group-calendar]',button=>{
      const options=button.closest('.practice-tools')?.querySelector<HTMLElement>('.practice-calendar-options')
      if(!options||options.id!==button.getAttribute('aria-controls'))return
      options.hidden=!options.hidden
      button.setAttribute('aria-expanded',String(!options.hidden))
      if(!options.hidden)options.scrollIntoView({block:'nearest'})
    })
    click('[data-group-export]',button=>{
      const kind=button.dataset.groupExport
      const reviewed=room?.practice
      if(!room?.group||!reviewed||reviewed.mine!=='in'||busy||pending||
        (kind!=='apple'&&kind!=='file'&&kind!=='google'))return
      const id=room.id
      void run(async()=>{
        await loadRoom(id)
        if(!active()||room?.id!==id||!room.group)return
        const latest=room.practice
        const event=latest&&practiceEvent(latest)
        if(!latest||!event||!samePracticeSlot(reviewed,latest)){
          notice=latest&&event?'Practice changed. Review the time and court before adding it.':
            'This practice is no longer upcoming or you’re no longer on the list.'
          return
        }
        try{
          const result=await openPracticeCalendar(kind,owner,active,latest.id,event)
          if(!active()||!result)return
          if(result.offered)practiceCopies.set(latest.id,{id:latest.id,startsAt:latest.startsAt,court:latest.court})
          notice=result.message
        }catch{notice='Couldn’t open the calendar. Try again or choose another option.'}
      })
    })
    click('[data-group-directions]',button=>{
      const court=room?.practice&&practiceClub(room.practice.court)
      if(court&&!directions?.isOpen())directions=openCourtDirections(court,button,active)
    })
    clearTimeout(practiceDeadline)
    const deadline=room?.practice?.queue?.mine?.until
    const offer=dialog.querySelector<HTMLElement>('[data-practice-offer]')
    if(deadline&&offer){
      // Expire the visible offer locally, even if live updates are paused while composing.
      const expire=()=>{
        const title=offer.querySelector('strong'),message=offer.querySelector('p')
        if(title)title.textContent='This hold ended'
        if(message)message.textContent='Refresh to see if another spot is open.'
        offer.removeAttribute('data-practice-offer')
        const card=offer.closest('.practice-signup')
        card?.querySelectorAll('[data-practice-availability]').forEach(element=>element.remove())
        card?.querySelector('[data-practice-check-panel]')?.remove()
        const claim=dialog.querySelector<HTMLButtonElement>('[data-practice-queue="claim"]')
        if(claim){claim.dataset.practiceQueue='refresh';claim.textContent='Refresh practice'}
        dialog.querySelector('[data-practice-queue="leave"]')?.remove()
      }
      const remaining=Date.parse(deadline)-Date.now()
      if(remaining<=0)expire()
      else practiceDeadline=setTimeout(expire,remaining)
    }
    click('[data-practice-queue]',button=>{
      const practice=room?.practice
      if(!room?.group||!practice?.revision||!practice.queue)return
      const target={room:room.id,id:practice.id,revision:practice.revision}
      const mine=practice.queue.mine,op=button.dataset.practiceQueue
      if(op==='refresh'||(mine?.until&&Date.parse(mine.until)<=Date.now()))return void refreshRoom(room.id)
      if(op==='wait'&&!mine)void act({action:'practice_wait',...target})
      if(op==='claim'&&mine?.until)void act({action:'practice_claim',...target,ticket:mine.ticket})
      if(op==='leave'&&mine&&(!mine.until||confirm('Pass this spot to the next player and leave the waitlist?'))){
        void act({action:'practice_leave_queue',...target,ticket:mine.ticket})
      }
    })
    click('[data-practice-rsvp]',button=>{
      const response=button.dataset.practiceRsvp
      if (room?.practice && (response==='in'||response==='out')) void act({action:'practice_reply',room:room.id,id:room.practice.id,response})
    })
    function editHit(next:ChatHitDraft){
      hitDraft=next
      focusHit=!initial.browser
      render()
      if(initial.browser)dialog.querySelector<HTMLInputElement>('[data-chat-hit-form] input')?.focus()
    }
    click('[data-chat-hit-start]',()=>{
      const home=listedHittingClub(readSavedCourts(owner).home)
      editHit({date:'',time:'',clubId:rematchClub??home?.id??''})
    })
    click('[data-hit-other-time]',()=>{
      if(!hitDraft?.shared||busy||pending)return
      notice='Choose a new time. This will be a separate proposal.'
      editHit({date:hitDraft.date,time:'',clubId:hitDraft.clubId})
    })
    click('[data-hit-use-calendar]',async button=>{
      const before=hitDraft
      if(!before||before.replaces||busy||button.disabled||!bindHitCalendar)return
      button.disabled=true
      button.textContent='Checking your calendar…'
      const selection=await bindHitCalendar.suggestedStart()
      if(!active()||!button.isConnected)return
      button.disabled=false
      button.textContent='Check my times'
      if(busy||hitDraft!==before)return
      if(!selection?.date){
        const status=dialog.querySelector<HTMLElement>('[data-hit-pick-status]')
        if(status)status.textContent=selection?'No open picks found. Try another time.':'Calendar incomplete. Check again or enter a time.'
        return
      }
      editHit({...before,calendarPicks:selection.calendarPicks,
        ...(!before.time&&!before.date?{date:selection.date,time:selection.time}:{})})
    })
    click('[data-hit-option]',button=>{
      const start=button.dataset.hitOption
      if(!start||!room?.hit?.offeredStarts?.includes(start))return
      selectedOffer={id:room.hit.id,start}
      render()
      dialog.querySelector<HTMLButtonElement>('[data-hit-option][aria-pressed=true]')?.focus({preventScroll:true})
    })
    const choice=room&&chosenStart(room)
    const incoming=choice&&room?.hit?{...room.hit,...hitOption(choice)}:room?.hit
    function suggestHit(time?:string){
      const hit=incoming
      if (!hit || !room?.canSuggestHit) return
      editHit({date:hit.date,time:time??hit.time,clubId:hit.clubId,replaces:hit.id})
    }
    click('[data-chat-hit-suggest]',()=>suggestHit())
    click('[data-chat-hit-dismiss]',()=>{
      const suggesting=Boolean(hitDraft?.replaces)
      hitDraft=null;render()
      dialog.querySelector<HTMLButtonElement>(suggesting?'[data-chat-hit-suggest]':'[data-chat-hit-start]')?.focus()
    })
    const replacing=room?.confirmedHit?.id??(room?.hit?.status==='accepted'?hitDraft?.replaces:undefined)
    function addBackupTimes(starts:string[]){
      if(!room?.canOfferTimes||room.group||!hitDraft||hitDraft.replaces||hitDraft.options?.length||!starts.length||starts.length>2)return
      const first=hittingPlanStart(hitDraft)?.toISOString()
      if(!first||first>=starts[0])return
      const {date,time}=hitOption(starts[starts.length-1])
      const options=[first,...starts.slice(0,-1)].map(startsAt=>({startsAt,warning:false}))
      editHit({...hitDraft,date,time,options})
    }
    const calendarReady=!busy&&!pending&&!retryVisit
      ?bindHitCalendar?.(dialog,incoming,replacing,room?.canSuggestHit?suggestHit:undefined,addBackupTimes,
        replacing&&replacing===initial.hit?initial.reschedule?.replyKey:undefined):undefined
    click('[data-chat-hit-reply]',button=>{
      const response=button.dataset.chatHitReply
      if(response==='accepted'&&calendarReady&&!calendarReady())return
      if(!room?.hit||room.hit.id!==incoming?.id||(response!=='accepted'&&response!=='declined'))return
      if(response==='accepted'&&room.hit.offeredStarts&&(!choice||chosenStart(room)!==choice))return
      void act({action:'hit_reply',room:room.id,id:room.hit.id,response,...(response==='accepted'&&choice?{choice}:{})})
    })
    click('[data-chat-hit-cancel]',button=>{
      const hit=button.dataset.chatHitCancel==='confirmed'?room?.confirmedHit:room?.hit
      if (room && hit && confirm(hit.status==='proposed'?'Withdraw this proposal?':'Cancel this hit for both players?')) {
        void act({action:'hit_cancel',room:room.id,id:hit.id})
      }
    })
    click('[data-hit-agenda]',()=>{
      const hit=room?.confirmedHit??room?.hit
      if(!room||room.group||busy||pending||!initial.openHitCalendar||!hit||hit.room!==room.id)return
      if(draft.trim()){notice='Send or clear your message before opening Calendar.';render(true);return}
      const event=chatHitOccurrence({...hit,partner:room.title})
      if(!event)return
      close()
      initial.openHitCalendar(event)
    })
    click('[data-hit-export]',button=>{
      const kind=button.dataset.hitExport
      const reviewed=room?.confirmedHit??room?.hit
      if(!room||room.group||!reviewed||reviewed.status!=='accepted'||busy||pending||
        (kind!=='apple'&&kind!=='file'&&kind!=='google'))return
      const id=room.id
      void run(async()=>{
        await loadRoom(id)
        if(!active()||room?.id!==id||room.group)return
        const hit=room.confirmedHit??room.hit
        const event=chatHitEvent(hit)
        if(!hit||!event){
          notice='This hit is no longer confirmed or has already started.'
          return
        }
        const slot={id:hit.id,startsAt:hit.startsAt,court:hit.clubId}
        if(hit.courtNumber!==reviewed.courtNumber||!samePracticeSlot(slot,{...reviewed,court:reviewed.clubId})){
          notice='Your hit changed. Review the new time and club before saving.'
          return
        }
        try{
          const result=await openPracticeCalendar(kind,owner,active,hit.id,event,'hit')
          if(!active()||!result)return
          if(result.offered)hitCopies.set(id,slot)
          notice=result.message
        }catch{notice='Couldn’t open the calendar. Try again or choose another option.'}
      })
    })
    click('[data-chat-game-plan]',button=>{
      if(!firstPartyBuild||initial.browser||busy||pending||checkingPractice||partnerDrill?.isOpen()||!room||room.group)return
      const hit=button.dataset.chatGamePlan==='confirmed'?room.confirmedHit:room.hit
      if(hit?.status==='accepted'&&hit.room===room.id){
        partnerDrill=openHitGamePlan(client,owner,hit,button,()=>active()&&page==='room'&&room?.id===hit.room)
      }
    })
    click('[data-chat-hit-directions]',button=>{
      const hit=button.dataset.chatHitDirections==='confirmed'?room?.confirmedHit:room?.hit
      const court=listedHittingClub(hit?.clubId)
      if (court && !directions?.isOpen()) directions=openCourtDirections(court,button,active)
    })
    click('[data-player-direct]',button=>{if(button.dataset.playerDirect)void act({action:'direct',target:button.dataset.playerDirect})})
    click('[data-match-times]',button=>{
      const target=button.dataset.matchTimes
      const person=inbox?.contacts.find(c=>c.id===target)
      if(busy||pending||page!=='inbox'||!target||!person||!playerCard(target)?.matching||!bindHitCalendar||matching?.isOpen())return
      matching=openPartnerTimes(person,button,transport.times,bindHitCalendar.partnerWindow,active,(status,matched)=>{
        const card=playerCard(target)
        if(card)card.matching=status
        if(matched)void act({action:'direct',target},{matched})
        else {
          render()
          const backTo=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-match-times],[data-player-direct]'))
            .find(b=>(b.dataset.matchTimes===target||b.dataset.playerDirect===target)&&b.offsetWidth)
          backTo?.focus({preventScroll:true})
        }
      })
    })
    click('[data-quick-player]',button=>{
      const target=button.dataset.quickPlayer
      if(page==='inbox'&&target&&quickPartner(inbox,owner)?.contact.id===target)void act({action:'direct',target},'quick')
    })
    click('[data-plan-player]',button=>{if(button.dataset.planPlayer)void act({action:'direct',target:button.dataset.planPlayer},true)})
    click('[data-hub-options]',button=>{
      const tools=button.closest('li')?.querySelector<HTMLElement>('.player-hub-tools')
      if(!tools)return
      tools.hidden=!tools.hidden
      button.setAttribute('aria-expanded',String(!tools.hidden))
    })
    click('[data-player-forget]',button=>{
      if(button.dataset.playerForget && confirm('Remove this player from your contacts?'))void act({action:'forget',target:button.dataset.playerForget})
    })
    click('[data-player-room]',button=>{if(button.dataset.playerRoom)void openRoom(button.dataset.playerRoom)})
    click('[data-player-accept]',()=>{if(token)void act({action:'join',token})})
    click('[data-retry-invitation-read]',()=>{void run(finishInvitation)})
    click('[data-player-revoke]',()=>{if(shared&&(initial.browser||confirm('Revoke this invite link? Players who already joined will keep access.')))void act(shared.personalId?{action:'revoke_personal',id:shared.personalId}:{action:'revoke',token:shared.token,...(shared.room?{room:shared.room}:{})})})
    click('[data-player-revoke-links]',()=>{if(room && confirm('Turn off links to this group?'))void act({action:'revoke_links',room:room.id})})
    click('[data-player-leave]',()=>{if(room&&confirm(room.manage?'Delete this group for everyone? This closes its conversation.':'Leave this group?'))void act({action:'leave',room:room.id})})
    click('[data-player-block]',button=>{
      if(room&&button.dataset.playerBlock&&confirm('Block this player?'))void act({action:'block',room:room.id,target:button.dataset.playerBlock})
    })
    click('[data-player-remove]',button=>{
      if(room&&button.dataset.playerRemove&&confirm('Remove this player from the group?'))void act({action:'remove',room:room.id,target:button.dataset.playerRemove})
    })
    click('[data-player-copy]',()=>{if(shared)void run(async ()=>{
      await Clipboard.write({string:playerChatInviteHref(shared!.token,!!shared!.room)}); notice='Link copied.'
    })})
    click('[data-player-share]',()=>{if(shared)void run(async ()=>{
      await shareInvitation(shared!.room?'group':'connect',{title:'TenAceIQ invitation',url:playerChatInviteHref(shared!.token,!!shared!.room)})
    })})
    click('[data-player-earlier]',()=>{
      const previous=room,first=previous?.messages[0]
      if (!previous||!first) return
      if (history) historyAnchor = history.scrollHeight - history.scrollTop
      void run(async ()=>{
        const older=await transport.room(previous.id,teamChatCursor(first.createdAt,first.id))
        const seen=new Set(previous.messages.map(post=>post.id))
        room={...previous,more:older.more,messages:[...older.messages.filter(post=>!seen.has(post.id)),...previous.messages]}
        checkTargetAvailable()
      },false).finally(()=>{historyAnchor=0;dialog.querySelector<HTMLElement>('.player-chat-messages')?.focus({preventScroll:true});focusScoreCheck()})
    })
    form('[data-player-join]',fields=>{void preview(playerChatInviteToken(fields.get('invite')))})
    const composer = dialog.querySelector<HTMLFormElement>('[data-player-create],[data-player-add-many]')
    const search = composer?.querySelector<HTMLInputElement>('#player-contact-search')
    if (search) {
      search.oninput=()=>{
        contactQuery = search.value
        filterSavedPlayers()
      }
      search.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing)event.preventDefault()}
      paintSavedPlayers()
    }
    composer?.addEventListener('input',event=>{
      const input = event.target
      if (!(input instanceof HTMLInputElement)) return
      if (input.name==='name') groupName=input.value
      if (input.name!=='players') return
      if (page==='new') selected.clear()
      if (input.checked) selected.add(input.value)
      else selected.delete(input.value)
      updatePlayerSubmit()
    })
    form('[data-player-create]',fields=>{
      if (page==='new') {
        const [target] = selected
        if (target) void act({action:'direct',target})
        return
      }
      groupName=String(fields.get('name')??'').trim()
      if (!groupName) { notice='Enter a group name.';render(true);return }
      if (selected.size>20) { notice='Choose up to 20 players.';render(true);return }
      void act({action:'group',id:crypto.randomUUID(),text:groupName,members:[...selected]})
    })
    form('[data-player-add]',fields=>{if(room)void act({action:'add',room:room.id,target:String(fields.get('player'))})})
    form('[data-player-add-many]',addPeople)
    const hitFields = (fields:FormData) => ({
      date:String(fields.get('date')??''),time:String(fields.get('time')??''),clubId:String(fields.get('clubId')??''),
    })
    const hitForm=dialog.querySelector<HTMLFormElement>('[data-chat-hit-form]')
    if(hitForm&&!initial.browser)bindHitTimes(hitForm)
    hitForm?.addEventListener('input',()=>{
      if(!hitDraft)return
      const next=hitFields(new FormData(hitForm))
      if(hitDraft.shared){
        const field=hitForm.querySelector<HTMLInputElement>('[name=courtNumber]')!
        if(hitDraft.clubId!==next.clubId)field.value=''
        hitDraft.shared.court=field.value
      }
      hitDraft={...hitDraft,...next}
    })
    click('[data-hit-remove]',button=>{
      if(!hitDraft?.options)return
      editHit({...hitDraft,options:hitDraft.options.filter((_,i)=>i!==Number(button.dataset.hitRemove))})
    })
    click('[data-hit-undo]',()=>{
      if(!hitDraft?.options?.length)return
      const last=hitOption(hitDraft.options[hitDraft.options.length-1].startsAt)
      editHit({...hitDraft,date:last.date,time:last.time,options:hitDraft.options.slice(0,-1)})
    })
    function offerHit(fields:FormData,add:boolean) {
      if (!hitForm || !room || room.group || !hitDraft) return
      const next=hitFields(fields)
      const options=hitDraft.options??[]
      const start=hittingPlanStart(next)?.toISOString()
      const shared=hitDraft.shared,court=String(fields.get('courtNumber')??'').trim()
      const problem=hitDraftIssue(next,hitDraft.replaces?room.hit??undefined:undefined,room.confirmedHit)
        ||(shared&&shared.start!==start?'Compare times again in Contacts.':'')
        ||(shared&&court&&!/^[1-9]\d?$/.test(court)?'Use a court number from 1 to 99 or leave it blank.':'')
        ||(options.some(slot=>Date.parse(slot.startsAt)<=Date.now())?'Remove the time that has passed.':'')
        ||(options.some(slot=>slot.startsAt===start)?'You’ve already added this time. Pick another.':'')
      if(problem){
        const warning=hitForm.querySelector<HTMLElement>('[data-hit-issue]')
        if(warning){warning.textContent=problem;warning.focus()}
        else{notice=problem;render(true)}
        return
      }
      if(!start||calendarReady&&!calendarReady())return
      if(shared){
        if(!add)void act({action:'hit_propose',room:room.id,id:crypto.randomUUID(),...next,
          matchedPlayer:shared.player,...(court?{courtNumber:Number(court)}:{})})
        return
      }
      if(add){
        if(!room.canOfferTimes||hitDraft.replaces||options.length>=2)return
        const warning=hitForm.querySelector<HTMLElement>('[data-hit-calendar]')?.dataset.state!=='clear'
        editHit({clubId:next.clubId,date:'',time:'',calendarPicks:hitDraft.calendarPicks,options:[...options,{startsAt:start,warning}]})
        return
      }
      const request={room:room.id,id:crypto.randomUUID(),...next}
      if(options.length&&room.canOfferTimes&&!hitDraft.replaces){
        const offeredStarts=[...options.map(slot=>slot.startsAt),start].sort()
        const {date,time}=hitOption(offeredStarts[offeredStarts.length-1])
        void act({action:'hit_propose',...request,date,time,offeredStarts})
        return
      }
      void act(hitDraft.replaces?{action:'hit_suggest',replaces:hitDraft.replaces,...request}:{action:'hit_propose',...request})
    }
    click('[data-hit-add]',()=>{
      if(hitForm)offerHit(new FormData(hitForm),true)
    })
    form('[data-chat-hit-form]',fields=>offerHit(fields,false))
    const practiceFields = (fields:FormData) => ({
      weeks:Number(fields.get('weeks')??1),
      date:String(fields.get('date')??''),time:String(fields.get('time')??''),
      court:String(fields.get('court')??''),capacity:String(fields.get('capacity')??''),
    })
    const practiceForm=dialog.querySelector<HTMLFormElement>('[data-group-practice]')
    if(practiceForm&&practiceDraft){
      previewWeeks(practiceForm,practiceDraft)
      practiceForm.oninput=()=>{
        practiceDraft={...practiceDraft,...practiceFields(new FormData(practiceForm))}
        previewWeeks(practiceForm,practiceDraft)
      }
    }
    form('[data-group-practice]',fields=>{
      if (!room?.manage) return
      const next=practiceFields(fields)
      try {
        const currentPractice = room.practice
        const original = currentPractice ? newGroupPracticeDraft(currentPractice) : null
        const startsAt = original?.date===next.date && original.time===next.time && original.startsAt
          ? original.startsAt : groupPracticeStart(next.date,next.time)
        const change = {room:room.id,startsAt,court:next.court.trim(),capacity:Number(next.capacity)}
        if (practiceDraft?.revision && practiceDraft.id) {
          void act({action:'practice_edit',...change,id:practiceDraft.id,revision:practiceDraft.revision,request:crypto.randomUUID()})
        } else if(next.weeks>1&&room.weekly) {
          void act({action:'practice_weeks',room:room.id,id:crypto.randomUUID(),court:change.court,capacity:change.capacity,
            starts:weeklyStarts(next.date,next.time,next.weeks),zone:Intl.DateTimeFormat().resolvedOptions().timeZone})
        } else void act({action:'practice_create',...change,id:crypto.randomUUID()})
      } catch (error) { notice=message(error);render(true) }
    })
    dialog.querySelectorAll<HTMLFormElement>('[data-player-report]').forEach(panel=>{
      const block=panel.querySelector<HTMLInputElement>('[name=block]')
      if(block)block.onchange=()=>{
        panel.querySelector('button')!.textContent=block.checked?'Report and block':'Report'
      }
    })
    form('[data-player-report]',(fields,element)=>{
      if(room&&element.dataset.playerReport)void act({action:fields.has('block')?'report_block':'report',room:room.id,id:element.dataset.playerReport,text:String(fields.get('reason'))})
    })
    form('[data-player-send]',fields=>{
      draft=String(fields.get('body')??'')
      if(room&&draft.trim())void act({action:'send',room:room.id,id:crypto.randomUUID(),text:draft.trim(),
        ...(invitedPlayer&&practiceInvite?{practice:practiceInvite.share(invitedPlayer,includeClub)}:{})})
    })
    dialog.querySelector<HTMLTextAreaElement>('#player-chat-message')?.addEventListener('input',event=>{
      draft=(event.currentTarget as HTMLTextAreaElement).value
      if(!initial.browser){const send=dialog.querySelector<HTMLButtonElement>('[data-player-send] button');if(send)send.disabled=!draft.trim()}
    })
    if (focusInvite && !busy) {
      focusInvite=false
      const heading=dialog.querySelector<HTMLElement>('[data-invite-ready]')
      heading?.focus({preventScroll:true})
      heading?.closest('section')?.scrollIntoView({block:'nearest'})
    } else if (focusPractice && !busy) {
      focusPractice=false
      const heading=room?.group?dialog.querySelector<HTMLElement>('#group-practice-title')
        :Array.from(dialog.querySelectorAll<HTMLElement>('[data-partner-session]')).find(card=>card.dataset.partnerSession===initial.practice)?.querySelector('summary')
      heading?.focus({preventScroll:true})
      heading?.closest('section')?.scrollIntoView({block:'start'})
    } else if (focusExhibition && !busy) {
      focusExhibition=false
      dialog.querySelector<HTMLElement>('#exhibition-heading')?.focus()
    } else if(focusConnectionMessage&&!busy){
      focusConnectionMessage=false
      dialog.querySelector<HTMLElement>('#player-chat-message')?.focus()
    } else if (focusHit && !busy) {
      focusHit = false
      dialog.querySelector<HTMLElement>('#chat-hit-title')?.focus()
    } else if (focus) {
      if(inviteSheet||hubSheet&&planHit)dialog.scrollTop=0
      dialog.querySelector<HTMLElement>(notice?'[role=status]':'h2')?.focus({preventScroll:true})
    }
  }

  function checkTargetAvailable(){
    const target=targetCheck
    if(!target||!room||room.group||room.id!==initial.room||olderCheck?.id===target.messageId||room.messages.some(post=>post.id===target.messageId))return
    if(room.more)notice='Choose Load earlier messages to find this score check.'
    else {targetCheck=undefined;notice='This score check is no longer available.'}
  }
  async function findOlderCheck(){
    const target=targetCheck,latest=room
    if(!target||!latest?.more||latest.group||latest.id!==initial.room||latest.messages.some(post=>post.id===target.messageId))return
    // One bounded lookup via the normal private history endpoint. Keep the newest
    // page intact so that paging and read receipts still follow the real timeline.
    try{
      const history=await transport.room(latest.id,target.before)
      if(active()&&room===latest&&!history.group&&history.id===latest.id)
        olderCheck=history.messages.find(post=>post.id===target.messageId)
    }catch(error){
      if(error instanceof PlayerChatError&&error.status===403){room=null;stopLive();throw error}
      // Keep manual history navigation available after a network failure.
    }
  }
  function focusScoreCheck(){
    if(!targetCheck||!active()||busy||!room||room.group||room.id!==initial.room)return
    const target=dialog.querySelector<HTMLElement>('[data-score-focus]')
    if(!target)return
    const review=targetCheck.review
    targetCheck=undefined
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center'})
    // Only a currently pending request from the other captain gets this button.
    if(review)target.querySelector<HTMLButtonElement>('[data-review-score]')?.click()
  }
  if (!initial.browser) {
    document.addEventListener('visibilitychange',resumeContactCheck,{signal:listeners.signal})
    window.addEventListener('focus',resumeContactCheck,{signal:listeners.signal})
    if (Capacitor.isNativePlatform()) void App.addListener('appStateChange',state=>{
      contactForeground=state.isActive
      if (state.isActive) resumeContactCheck()
      else clearTimeout(contactTimer)
    }).then(handle=>{if(disposed)void handle.remove();else resumeHandle=handle}).catch(()=>{})
  }
  dialog.oncancel = event=>{event.preventDefault();back()}
  document.body.append(dialog); render(); dialog.showModal()
  openConversations.set(dialog,{owner,refreshHit})
  if (initial.token) void preview(initial.token)
  else if (initial.rematch) void openRematch(initial.rematch)
  else if (directDraft) void act({action:'direct',target:directDraft.target})
  else if (initial.connection) void act({action:'direct',target:initial.connection.id},initial.connection.plan)
  else if (initial.room) void run(async ()=>{
    // Only the web form embeds a contact picker. Native Add people and Back
    // request the current contacts when the user actually opens those views.
    if (initial.browser&&!initial.hit) inbox=await readInbox()
    if (initial.hit) {
      await loadHit(initial.room!,initial.hit)
      const move=initial.reschedule,hit=room?.hit
      if(!move||move.reviewOnly||!active()||!room)return
      // Revalidate against the current conversation, including a change the
      // other player may already have proposed. Never replace a pending offer.
      if(room.id!==initial.room||room.group||!room.canSuggestHit||room.confirmedHit||
         hit?.id!==initial.hit||hit.status!=='accepted'||hit.clubId!==move.clubId||
         Date.parse(hit.startsAt)!==Date.parse(move.originalStart)||Date.parse(hit.startsAt)<=Date.now()){
        notice=room.confirmedHit?.id===initial.hit&&hit?.status==='proposed'
          ?'A change is already pending. Review it with your partner.'
          :'The plan changed or can’t be moved. Check the latest details in chat.'
        return
      }
      const next=move.pick&&move.pick.start.getTime()>Date.now()?move.pick:null
      hitDraft={date:next?.date??hit.date,time:next?.time??'',clubId:hit.clubId,replaces:hit.id,calendarPicks:move.picks}
    }
    else {
      await loadRoom(initial.room!,undefined,initial.practice)
      if(targetCheck)await findOlderCheck()
      checkTargetAvailable()
      if (initial.practice) {
        focusPractice=room?.practice?.id===initial.practice||!!room?.partnerSessions?.some(s=>s.id===initial.practice)
        if (!focusPractice) notice=room?.group?'This practice is no longer upcoming. Check the group for the latest plan.':'This practice is no longer available. Check your chat for the latest plan.'
      }
      if (initial.exhibition) {
        focusExhibition=!!room?.exhibitions?.some(g=>g.upcoming&&g.id===initial.exhibition)
        if (!focusExhibition) notice='That exhibition is no longer upcoming. Check this chat for the latest plan.'
      }
    }
  }).then(focusScoreCheck)
  else if (initial.compose) void refreshContacts(initial.partnerId)
  else void openInbox()
  return {isOpen:active,close:back,back,dispose,keepWhileHidden:true}
}
