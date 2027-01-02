// WebKit may draw a keyboard ring on a scripted jump even when the shortcut was tapped.
// Keep the destination focused for assistive tech and restore normal focus styles on exit.
export function focusSection(target:HTMLElement,event:MouseEvent){
 if(event.detail>0){
  target.setAttribute('data-tap-arrival','')
  target.addEventListener('blur',()=>target.removeAttribute('data-tap-arrival'),{once:true})
 }
 target.focus({preventScroll:true})
}

// My Lab fills in above the destination as requests finish. Stop following
// layout changes as soon as the player takes control of the screen.
export function focusLabDestination(target:HTMLElement,anchor:HTMLElement,block:ScrollLogicalPosition,...sections:Element[]){
 const interaction=new AbortController()
 const align=()=>anchor.scrollIntoView({block,behavior:'instant'})
 const layout=new ResizeObserver(()=>{
  if(!target.isConnected||document.activeElement!==target){stop();return}
  align()
 })
 function stop(){
  layout.disconnect()
  interaction.abort()
 }
 target.focus({preventScroll:true})
 align()
 for(const section of sections)layout.observe(section)
 target.addEventListener('blur',stop,{once:true,signal:interaction.signal})
 for(const event of ['pointerdown','wheel','keydown']){
  window.addEventListener(event,stop,{capture:true,once:true,passive:true,signal:interaction.signal})
 }
}
