import { Share } from '@capacitor/share'
import { Clipboard } from '@capacitor/clipboard'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CapacitorHttp } from '@capacitor/core'
import { recapPreview } from './courtside-score'
import { shareRecapText } from './recap-highlights'
import {drawResultCard} from './captain-lineup-card-view'
import {exportCoachFile} from './native-coach-files'
import type {TeamRecord} from '../../lib/team-results-contract'
import { scoreCheckStates, isScoreCheckState, type CaptainRecap } from '../../lib/captain-score-check'
import { fixtureId } from '../../lib/team-fixtures-contract'
import { firstPartyTeamRooms, matchesTeamReleaseScope } from './first-party-team-transport'
import { html } from './match-details'
import { openPlayerChats, playerChatsForAccount } from './player-chats-view'
import websiteUi from '../generated/website-ui.json'

type ScoreSource = {roomId:string;teamName:string;leagueName:string;flight:string;fixtureId:string;revision:string}
type RecapActions = {
  record?:TeamRecord
  verify:()=>Promise<string>
  draft?: (full:boolean)=>string
  chatName?: string
  followUp?:{label:string;open:()=>void}
  corrected:boolean
}

export function openCaptainShare(client: SupabaseClient, owner: string, current: () => boolean,
  ...args: ['lineup',string,()=>void,verifyGamePlan?:(()=>Promise<string>)] | ['result',CaptainRecap,()=>void,ScoreSource,RecapActions]) {
  const [kind,content,onClose,source,actions]=args
  let full=true
  const message=()=>kind==='result'?(actions.corrected?'Updated result\n':'')+shareRecapText(content,full):content
  const dialog = document.createElement('dialog')
  const lineup = kind === 'lineup'
  const plan = lineup && !!source
  const verify = lineup ? source : actions.verify
  const title = plan ? 'Share game plan' : lineup ? 'Share with co-captain' : 'Share match recap'
  const invite = 'Join me on TenAceIQ\nhttps://www.tenaceiq.com/get-app'
  let chat: ReturnType<typeof openPlayerChats> | undefined
  let sharing = false
  dialog.className = 'team-invite-dialog captain-courtside'+(lineup?'':' captain-recap')
  dialog.setAttribute('aria-label', title)
  dialog.innerHTML = `
    <div class="captain-head"><span aria-hidden="true">${lineup ? websiteUi.icons.leagues : websiteUi.icons.tournaments}</span>
      <small>${lineup ? 'Private draft' : actions?.corrected?'Updated result':'Final score'}</small><h2 tabindex="-1">${title}</h2></div>
    ${kind==='result'?`
     ${content.courts.length?`<div class="recap-choices" role="group" aria-label="Share details">
      <button type="button" data-recap="summary" aria-pressed="false">Summary</button>
      <button type="button" data-recap="courts" aria-pressed="true">All courts</button>
     </div>`:''}
     <div class="recap-ticket" aria-live="polite">${recapPreview(content,true)}</div>
     ${actions.draft?`<button type="button" data-recap-team>Draft in ${html(actions.chatName||'team chat')}</button>`:''}`:
     `<div class="captain-preview">${message().split('\n').map(line => '<span>'+html(line)+'</span>').join('')}</div>`}
    ${plan?'<p>Choose your co-captain. This copy includes names and court assignments. Player records and private notes stay here.</p>':
      lineup?'<p>Share a copy with someone you trust. Only publishing changes your team’s courts.</p>':`<div class="captain-channel recap-external">
      <div class="recap-send"><button type="button" class="secondary" data-captain-text>Text or share</button>
       <button type="button" class="secondary" data-recap-copy>Copy recap</button></div>
      <p class="recap-privacy">Player names and private notes stay out of the recap.</p>
      <label class="captain-invite"><input type="checkbox" data-captain-invite> Include the app download link</label>
      <p data-invite-copy></p>
    </div>`}
    ${kind==='result'?`<details class="day-recap"><summary>Match graphic</summary><div data-recap-art></div>
      <button type="button" class="secondary" data-recap-image disabled>Share image</button>
     </details>
     ${actions.followUp?`<button type="button" class="secondary" data-team-follow-up>${html(actions.followUp.label)} <span aria-hidden="true">›</span></button>`:''}`:''}
    <div class="captain-channel">
      <label>${lineup?'My players':'Private chat · Saved contacts'}<select data-captain-recipient disabled><option>Loading contacts…</option></select></label>
      <button type="button" data-captain-open disabled>Review in private chat</button>
      ${kind==='result'?`<details class="score-request"><summary>Ask the opposing captain</summary>
        <p>Choose a saved captain of ${html(content.opponent)} to confirm the score. Highlights and invitations stay out of this request. Standings stay the same.</p>
        <button type="button" class="secondary" data-send-check disabled>Send score check</button>
        <p role="status" data-check-status></p>
        <button type="button" data-open-check hidden>Open score chat</button>
      </details>`:''}
    </div>
    ${lineup?'<div class="captain-channel"><button type="button" class="secondary" data-captain-text>Text or share</button></div>':''}
    <p role="status" tabindex="-1"></p><button type="button" class="secondary" data-captain-back>Back to ${plan ? 'game plan' : lineup ? 'lineup' : 'results'}</button>`
  const select = dialog.querySelector('select')!
  const open = dialog.querySelector<HTMLButtonElement>('[data-captain-open]')!
  const share = dialog.querySelector<HTMLButtonElement>('[data-captain-text]')!
  const team = dialog.querySelector<HTMLButtonElement>('[data-recap-team]')
  const copy = dialog.querySelector<HTMLButtonElement>('[data-recap-copy]')
  const link = dialog.querySelector<HTMLInputElement>('[data-captain-invite]')
  const status = dialog.querySelector<HTMLElement>(':scope > [role="status"]')!
  const ask = dialog.querySelector<HTMLButtonElement>('[data-send-check]')
  const view = dialog.querySelector<HTMLButtonElement>('[data-open-check]')
  const receipt = dialog.querySelector<HTMLElement>('[data-check-status]')
  const active = () => dialog.open && dialog.isConnected && current()
  const dispose = () => { chat?.dispose(); if(dialog.open)dialog.close(); dialog.remove() }
  const close = () => {
    if (chat?.isOpen()) { chat.back(); return }
    dispose()
    onClose()
  }
  dialog.oncancel = e => { e.preventDefault(); close() }
  dialog.querySelector<HTMLButtonElement>('[data-captain-back]')!.onclick = close
  document.body.append(dialog)
  dialog.showModal()
  dialog.querySelector('h2')!.focus()
  if(kind==='result'){
    const graphic=dialog.querySelector<HTMLDetailsElement>('.day-recap')!
    const preview=dialog.querySelector<HTMLElement>('[data-recap-art]')!
    const image=dialog.querySelector<HTMLButtonElement>('[data-recap-image]')!
    let generation=0
    // Text and team chat never need a canvas. Reuse only the current selection.
    function prepare(){
      if(kind!=='result'||!graphic.open||preview.childElementCount||!active())return
      const request=++generation
      image.disabled=true
      preview.textContent='Preparing graphic…'
      void drawResultCard(content,actions.record,full,actions.corrected).then(canvas=>{
        if(request!==generation||!active())return
        preview.replaceChildren(canvas)
        image.disabled=false
        image.onclick=()=>handoff(image,async()=>{
          if(request!==generation||!active())return
          const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
          if(!blob)throw Error()
          await exportCoachFile(owner,()=>active()&&request===generation,blob,'TenAceIQ-match-result.png')
        },'Couldn’t share the graphic. Try Text or share.')
      }).catch(()=>{if(active()&&request===generation)preview.textContent='Graphic unavailable. Use Text or share.'})
    }
    graphic.ontoggle=prepare
    const buttons=dialog.querySelectorAll<HTMLButtonElement>('[data-recap]')
    for(const button of buttons)button.onclick=()=>{
      if(!active()||sharing||chat?.isOpen()||button.getAttribute('aria-pressed')==='true')return
      full=button.dataset.recap==='courts'
      generation++
      image.disabled=true
      image.onclick=null
      preview.replaceChildren()
      for(const other of buttons)other.setAttribute('aria-pressed',String(button===other))
      dialog.querySelector('.recap-ticket')!.innerHTML=recapPreview(content,full)
      prepare()
      status.textContent=''
    }
  }
  if (link) link.onchange = () => {
    dialog.querySelector<HTMLElement>('[data-invite-copy]')!.textContent = link.checked ? invite : ''
    status.textContent=''
  }
  function report(note:string){
    if(!active()||!note)return
    status.textContent=note
    status.scrollIntoView({block:'nearest'})
  }
  async function handoff(button:HTMLButtonElement,send:()=>void|Promise<void>,errorText:string){
    if (!active() || sharing || chat?.isOpen()) return
    sharing = button.disabled = true
    button.setAttribute('aria-busy','true')
    if(link)link.disabled=true
    const channel=button.closest('.recap-send')??button
    channel.after(status)
    status.textContent = ''
    try {
      if(verify){
        if(plan)status.textContent='Checking the lineup and replies…'
        const reason=await verify().catch(()=>plan?'Couldn’t check the game plan. Try again.':'Couldn’t check the latest score. Try again.')
        if(!active())return
        if(reason){report(reason);return}
        status.textContent=''
      }
      await send()
    }catch(error){
      if(!/cancel|abort/i.test(String(error)))report(errorText)
    }finally{
      sharing=false
      button.disabled=plan&&!active()
      button.removeAttribute('aria-busy')
      if(link)link.disabled=false
    }
  }
  const external=()=>message()+(link?.checked?'\n\n'+invite:'')
  const draft=actions?.draft
  const follow=dialog.querySelector<HTMLButtonElement>('[data-team-follow-up]')
  const followUp=actions?.followUp
  if(follow&&followUp)follow.onclick=()=>handoff(follow,()=>{dispose();followUp.open()},'Couldn’t open team results.')
  if(team&&draft)team.onclick=()=>handoff(team,()=>report(draft(full)),'Couldn’t draft the team recap.')
  share.onclick=()=>handoff(share,async()=>{
    await Share.share({title,text:external(),dialogTitle:title})
  },lineup?'Couldn’t open sharing. Try again or use private chat.':'Couldn’t open sharing. Try Copy recap instead.')
  if(copy)copy.onclick=()=>handoff(copy,async()=>{
    await Clipboard.write({string:external()})
    report(link?.checked?'Recap and app link copied.':'Recap copied.')
  },'Couldn’t copy the recap. Try Text or share.')
  void playerChatsForAccount(client,owner,active).inbox().then(inbox => {
    if (!active()) return
    const people = inbox.contacts.filter(person => person.id !== owner)
    select.replaceChildren(new Option(people.length ? 'Choose a player' : 'No saved players', ''))
    for (const person of people) select.add(new Option(person.name, person.id))
    select.disabled = !people.length
    select.onchange = () => {
      open.disabled = !select.value
      if(ask && view && receipt){
        ask.disabled=!select.value
        ask.hidden=false
        view.hidden=true
        receipt.textContent=''
      }
    }
    if(kind==='result' && ask && view && receipt)ask.onclick=async()=>{
      const target=select.value
      if(!active()||sharing||chat?.isOpen()||!people.some(person=>person.id===target))return
      sharing=ask.disabled=select.disabled=true
      receipt.textContent='Checking captain access…'
      try{
        const {data,error}=await client.auth.getSession()
        if(!active()||error||data.session?.user.id!==owner)throw Error()
        const response=await CapacitorHttp.post({
          url:firstPartyTeamRooms,headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
          data:{action:'request_score_check',...source,target,full},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:15000,
        })
        if(!active()||(await client.auth.getSession()).data.session?.user.id!==owner)return
        if(response.status===403){
          receipt.textContent='Both captains need active roles on matching teams and a saved connection. You can still share the recap.'
          return
        }
        if(response.status===409){
          receipt.textContent='The score changed or another captain already requested a check. Reload team results.'
          return
        }
        const reply=response.data
        const state:unknown=reply?.state
        if(response.status!==200||reply?.ok!==true||!matchesTeamReleaseScope(reply,owner)||reply.roomId!==source.roomId||
           reply.revision!==source.revision||!fixtureId(reply.chatId)||!isScoreCheckState(state))throw Error()
        receipt.textContent=(reply.existing?'Already sent · ':'Sent · ')+scoreCheckStates[state]
        ask.hidden=true
        view.hidden=false
        view.onclick=()=>{
          if(!active()||sharing||chat?.isOpen()||target!==select.value)return
          chat=openPlayerChats(client,owner,active,()=>{chat=undefined;if(active())view.focus()},{room:reply.chatId,closeToSource:true})
        }
        view.focus()
      }catch{
        if(active())receipt.textContent='Couldn’t verify delivery. Retry with the same captain to avoid a duplicate.'
      }finally{sharing=ask.disabled=select.disabled=false}
    }
    open.onclick = () => {
      if (!active() || sharing || chat?.isOpen() || !people.some(person => person.id === select.value)) return
      const target=select.value
      void handoff(open,()=>{
        if(target!==select.value)return
        const text=message()
        if(kind==='result'&&text.length>2400){report('Choose Summary to fit this result in one private message.');return}
        chat = openPlayerChats(client,owner,active,() => {
          chat = undefined
          if (active()) open.focus()
        },{closeToSource:true,captainDraft:{target,text}})
      },'Couldn’t open private chat. Try again.')
    }
  }).catch(() => {
    if (active()) select.replaceChildren(new Option('Contacts unavailable', ''))
  })
  function invalidate(){
    if(!plan)return
    select.disabled=open.disabled=share.disabled=true
    status.textContent='Return to Next match and reload before sharing this plan.'
    dialog.querySelector('.captain-preview')?.replaceChildren()
  }
  return { close, dispose, invalidate }
}
