import {chatIconFromValue, chatIconPresets, readChatIconPreset, type ChatIconPreset} from '../../lib/chat-icon-presets'
import websiteUi from '../generated/website-ui.json'
import {html} from './html'
import {chatSheetHeader} from './chat-sheet-ui'

export function chatIconArtwork(preset: ChatIconPreset) {
 const icon = chatIconPresets.find(entry => entry.id === preset)!
 return `<span class="chat-preset-art" data-chat-preset="${preset}" aria-hidden="true">${websiteUi.icons[icon.glyph]}</span>`
}

export function openPresetChatIcon(
 subject: {name: string; logo?: string; kind: 'Team' | 'Group' | 'Channel'},
 current: () => boolean, save: (preset: ChatIconPreset | null) => Promise<void>, onClose: (changed: boolean) => void,
) {
 const {name, logo, kind} = subject
 const previous = chatIconFromValue(logo) ?? 'initials'
 const initial = html(Array.from(name.trim())[0]?.toUpperCase() || '?')
 const label = kind.toLowerCase()
 const dialog = document.createElement('dialog')
 dialog.className = 'captain-lineup-dialog team-chat-icon-dialog chat-preset-dialog chat-management-dialog native-chat-sheet'
 dialog.setAttribute('aria-labelledby', 'chat-preset-title')
 const artwork = (preset:ChatIconPreset|null) => preset ? chatIconArtwork(preset) : `<span class="chat-preset-art" aria-hidden="true">${initial}</span>`
 const previousLabel = chatIconPresets.find(icon=>icon.id===previous)?.label ?? 'Initials'
 dialog.innerHTML = `${chatSheetHeader(kind === 'Channel' ? 'Chat icon' : kind + ' chat icon','CHAT IDENTITY','management')}
 <div class="chat-sheet-identity chat-preset-preview"><span class="chat-preset-preview-art" data-icon-preview aria-hidden="true">${artwork(previous==='initials'?null:previous)}</span><div class="chat-sheet-identity-copy"><strong>${html(name)}</strong><span data-icon-description>${previousLabel} · Current icon</span></div></div>
 <form>
  <fieldset class="chat-preset-options"><legend>Choose an icon</legend>
   ${chatIconPresets.map(icon => `<label><input name="preset" type="radio" value="${icon.id}" ${previous === icon.id ? 'checked' : ''}>
    ${chatIconArtwork(icon.id)}<span>${icon.label}</span><span class="chat-preset-selected" aria-hidden="true">✓</span></label>`).join('')}
   <label><input name="preset" type="radio" value="initials" ${previous === 'initials' ? 'checked' : ''}>
    <span class="chat-preset-art" aria-hidden="true">${initial}</span><span>Initials</span><span class="chat-preset-selected" aria-hidden="true">✓</span></label>
  </fieldset>
  <p role="status"></p>
  <div class="team-chat-icon-actions"><button type="submit" aria-label="Save ${label} icon" disabled>Save icon</button></div>
 </form>`
 dialog.querySelector('h2')!.id='chat-preset-title'
 const form = dialog.querySelector('form')!
 const options = form.querySelector('fieldset')!
 const button = form.querySelector<HTMLButtonElement>('button')!
 const dismiss = dialog.querySelector<HTMLButtonElement>('[data-management-close]')!
 dismiss.setAttribute('aria-label',`Close ${label} icon editor`)
 const status = form.querySelector<HTMLElement>('[role="status"]')!
 let busy = false, disposed = false
 const dispose = () => { if(disposed)return;disposed = true; dialog.remove() }
 const close = (changed = false) => { if (!disposed) { dispose(); onClose(changed) } }
 const selection = () => new FormData(form).get('preset')
 const syncSelection = () => {
  const value=selection(),preset=value==='initials'?null:readChatIconPreset(value)
  button.disabled=busy||value===previous||preset===undefined
  if(preset===undefined)return
  const choice=chatIconPresets.find(icon=>icon.id===preset)?.label??'Initials'
  dialog.querySelector('[data-icon-preview]')!.innerHTML=artwork(preset)
  dialog.querySelector('[data-icon-description]')!.textContent=choice+(value===previous?' · Current icon':' · Preview')
  status.setAttribute('role','status');status.textContent=value===previous?'':choice+' selected. Save to update your chat icon.'
 }
 form.onchange = () => { if(!busy&&!disposed&&current())syncSelection() }
 form.onsubmit = async event => {
  event.preventDefault()
  const value = selection()
  const preset = value === 'initials' ? null : readChatIconPreset(value)
  if (busy || disposed || !current() || value === previous || preset === undefined) return
  busy = true; options.disabled = true; button.disabled = true; dismiss.disabled = true;button.textContent='Saving…'
  status.setAttribute('role','status')
  status.textContent = 'Saving icon…'
  try {
   await save(preset)
   if (current()) close(true)
  } catch (error) {
   if (current() && !disposed) { status.setAttribute('role','alert');status.textContent = error instanceof Error ? error.message : 'Couldn’t save the icon. Try again.' }
  } finally {
   busy = false
   if (current() && !disposed) { options.disabled = false; button.disabled = selection()===previous; dismiss.disabled = false;button.textContent='Save icon' }
  }
 }
 dismiss.onclick = () => { if (!busy) close() }
 dialog.oncancel = event => { event.preventDefault(); if (!busy) close() }
 document.body.append(dialog); dialog.showModal(); dialog.querySelector('h2')!.focus({preventScroll: true})
 return {isOpen: () => !disposed, close: () => { if (!busy) close() }, dispose, keepWhileHidden: true}
}
