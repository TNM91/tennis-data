// A summary can span several independent permission checks. Drop all rows
// together at the earliest deadline. A manual refresh avoids polling each
// child or each past session while someone is reading a different panel.
export function bindSnapshot(panel:HTMLDetailsElement,view:HTMLElement,
 load:(valid:()=>boolean,expires:(date:string)=>void)=>Promise<void>){
 let cancel:(()=>void)|undefined
 function refresh(){
  cancel?.()
  if(!panel.open||!panel.isConnected||document.hidden)return
  let active=true,until=Date.now()+30000
  let timer:ReturnType<typeof setTimeout>
  const valid=()=>active&&panel.isConnected&&panel.open&&!document.hidden&&Date.now()<until
  cancel=()=>{
   active=false
   window.removeEventListener('offline',pause)
   clearTimeout(timer)
   view.replaceChildren()
  }
  function pause(){
   if(!active)return
   const focus=view.contains(document.activeElement)
   cancel?.()
   if(!panel.open||!panel.isConnected)return
   view.innerHTML='<p role="status">Refresh to check access and see the latest updates.</p><button type="button" class="secondary">Refresh summary</button>'
   const button=view.querySelector('button')!
   button.onclick=refresh
   if(focus)button.focus({preventScroll:true})
  }
  function expires(date:string){
   if(!active)return
   const at=Date.parse(date)
   until=Number.isFinite(at)?Math.min(until,at):0
   clearTimeout(timer)
   if(until<=Date.now())pause()
   else timer=setTimeout(pause,until-Date.now())
  }
  window.addEventListener('offline',pause)
  timer=setTimeout(pause,30000)
  void load(valid,expires).catch(()=>{if(active)pause()})
 }
 panel.ontoggle=refresh
 return refresh
}
