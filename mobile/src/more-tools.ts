import {nativeActionIcon} from './native-action-icons'

const defaults=['personalCalendar','training','account']
const storageKey=(owner:string)=>'tiq.more.shortcuts.v1.'+owner

export function clearMoreShortcuts(owner:string){
 try{localStorage.removeItem(storageKey(owner))}catch{/* Device storage unavailable. */}
}

export const moreShortcutsHtml=`
 <section class="native-section-group more-quick" aria-labelledby="more-quick-title">
  <div class="more-heading"><h2 id="more-quick-title">Shortcuts</h2>
   <button type="button" class="secondary" data-edit-shortcuts aria-label="Edit shortcuts" aria-controls="more-editor" aria-expanded="false">Edit</button>
  </div>
  <div class="more-strip"></div>
  <p role="status" data-more-status class="sr-only"></p>
  <form id="more-editor" aria-label="Edit shortcuts" hidden>
   <p>Pick three tools for this device. Pick the same tool twice to swap its position.</p>
   ${defaults.map((_,index)=>`<label><span class="more-number" aria-hidden="true">${index+1}</span><span class="sr-only">Shortcut ${index+1}</span><select></select><span class="more-chevron" aria-hidden="true">${nativeActionIcon('down')}</span></label>`).join('')}
   <div class="more-actions">
    <button type="button" class="secondary" data-reset-shortcuts>Reset</button>
    <button type="button" class="secondary" data-cancel-shortcuts>Cancel</button>
    <button type="submit">Save</button>
   </div>
  </form>
 </section>`

export function bindMoreShortcuts(host:HTMLElement,owner:string,buttons:HTMLButtonElement[],render:()=>void){
 const panel=host.querySelector<HTMLElement>('.more-quick')!
 const edit=panel.querySelector<HTMLButtonElement>('[data-edit-shortcuts]')!
 const form=panel.querySelector<HTMLFormElement>('#more-editor')!
 const strip=panel.querySelector<HTMLElement>('.more-strip')!
 const inputs=Array.from(form.querySelectorAll('select'))
 const status=panel.querySelector<HTMLElement>('[data-more-status]')!
 const heading=panel.querySelector<HTMLElement>('h2')!
 const results=host.querySelector<HTMLElement>('#app-tool-results')!
 const finder=host.querySelector<HTMLElement>('.app-tool-finder')!
 const entries=buttons.map(button=>({button,group:button.parentElement!,key:button.dataset.moreKey!,next:button.nextElementSibling}))
 const byKey=new Map(entries.map(entry=>[entry.key,entry.button]))
 let selected=defaults
 try{
  const stored:unknown=JSON.parse(localStorage.getItem(storageKey(owner))||'null')
  if(Array.isArray(stored)&&stored.length===defaults.length&&new Set(stored).size===defaults.length&&stored.every(key=>byKey.has(key)))selected=stored
 }catch{/* Fall back to the same three tools on a new or restricted device. */}

 // Move the original buttons so each tool keeps its route, focus target and single search result.
 function restoreOrder(){
  // Restore only the shortcuts, in reverse order so adjacent tools always
  // have their original next sibling back in place.
  for(let i=entries.length-1;i>=0;i--){
   const {button,group,next}=entries[i]
   if(button.parentElement===strip)group.insertBefore(button,next)
  }
 }
 let searching:boolean|undefined
 function arrange(active:boolean){
  if(searching===active)return
  searching=active
  panel.hidden=active
  if(active)restoreOrder()
  else for(const key of selected)strip.append(byKey.get(key)!)
 }
 let draft=selected.slice()
 function sync(){inputs.forEach((input,i)=>{input.value=draft[i]})}
 function announce(message:string,visible=false){
  status.classList.toggle('sr-only',!visible)
  status.textContent=message
 }
 function editing(active:boolean){
  if(active&&!inputs[0].options.length){
   // The picker is rarely opened. Build its choices only on first edit.
   const options=document.createDocumentFragment()
   for(const {key,button}of entries)options.append(new Option(button.querySelector('strong')!.textContent!,key))
   for(const input of inputs)input.append(options.cloneNode(true))
  }
  form.hidden=!active
  strip.hidden=edit.hidden=results.hidden=finder.hidden=active
  edit.setAttribute('aria-expanded',String(active))
  heading.textContent=active?'Edit shortcuts':'Shortcuts'
  if(active){
   draft=selected.slice()
   sync()
   announce('')
   inputs[0].focus({preventScroll:true})
  }else edit.focus({preventScroll:true})
 }
 for(const [i,input]of inputs.entries()){
  input.onchange=()=>{
   const other=draft.indexOf(input.value)
   if(other!==-1)draft[other]=draft[i]
   draft[i]=input.value
   sync()
   announce(other!==-1&&other!==i?'Swapped shortcuts '+(i+1)+' and '+(other+1)+'.':'')
  }
 }
 edit.onclick=()=>editing(true)
 form.querySelector<HTMLButtonElement>('[data-reset-shortcuts]')!.onclick=()=>{
  draft=defaults.slice()
  sync()
  announce('Default shortcuts selected. Save to keep them.')
 }
 form.querySelector<HTMLButtonElement>('[data-cancel-shortcuts]')!.onclick=()=>editing(false)
 form.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();editing(false)}}
 form.onsubmit=event=>{
  event.preventDefault()
  if(!panel.isConnected||form.hidden)return
  restoreOrder()
  selected=draft.slice()
  searching=undefined
  render()
  editing(false)
  try{
   localStorage.setItem(storageKey(owner),JSON.stringify(selected))
   announce('Shortcuts saved on this device.')
  }catch{announce('Shortcuts changed for this visit. This device couldn’t save them.',true)}
 }
 return {arrange}
}
