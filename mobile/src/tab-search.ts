// Clear just the query. The tab's normal input handler updates results and
// preserves any independent selections such as Teams or Unread.
export function bindTabSearch(input:HTMLInputElement,options:{live?:boolean;signal?:AbortSignal;canClear?:()=>boolean}={}){
 const clear=input.parentElement!.querySelector<HTMLButtonElement>('[data-clear-query]')!
 const listeners={signal:options.signal}
 const update=()=>{clear.hidden=!input.value}
 const reset=()=>{
  if(options.canClear&&!options.canClear())return
  input.value=''
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.focus({preventScroll:true})
 }
 clear.addEventListener('click',reset,listeners)
 input.addEventListener('input',update,listeners)
 input.addEventListener('keydown',event=>{
  if(event.isComposing)return
  if(event.key==='Enter'&&options.live)input.blur()
  if(event.key==='Escape'&&input.value){
   event.preventDefault()
   event.stopPropagation()
   reset()
  }
 },listeners)
 update()
 return update
}
