import {court} from './serve-targets'

type Point=[number,number]
type Frame={you:Point;ball:Point;partner?:Point;far?:Point;bounce?:Point;cue:string}

function sequence(id:string,pressure:boolean):Frame[]{
 const far:Point=[62,8],you:Point=[122,337],deep:Point=[54,52]
 switch(id){
  case 'serve-target-call':{
   const wide:Point=[pressure?39:43.5,130]
   return [
    {you:[106,337],ball:[99,334],cue:'Call wide from the deuce side. Start behind the baseline.'},
    {you:[106,336],ball:[113,327],cue:'Reach up to contact. Aim diagonally across the net.'},
    {you:[102,314],ball:wide,cue:pressure?'Land in the outside third of the box.':'Land in the wide half of the box.'},
    {you:[93,330],ball:[16,65],cue:'Recover toward the middle and prepare for the return.'},
   ]
  }
  case 'crosscourt-consistency':
   return [
    {you:[107,337],far:[48,8],ball:[55,15],cue:'Agree on a diagonal. Start behind the baseline.'},
    {you,far:[53,8],bounce:[110,287],ball:[117,321],cue:pressure?'Adjust to the depth of the feed. Leave room to swing.':'Move behind the bounce and set your feet.'},
    {you:[110,333],far:[47,8],ball:deep,cue:'Send the ball beyond the service line with sideline margin.'},
    {you:[103,337],far:[43,8],ball:[46,15],cue:'Recover to your ready spot. Count only your own shots.'},
   ]
  case 'volley-ready-split':
   return [
    {you:[84,256],far:[60,8],ball:[68,16],cue:'Start near the service line. Take two short steps in.'},
    {you:[84,228],far:[60,8],ball:[68,16],cue:pressure?'Split as the feeder hits. Read the side before moving.':'Split on the feed with your racket in front.'},
    {you:[92,219],far:[60,8],ball:[103,212],cue:'Meet the ball out front with a compact volley.'},
    {you:[89,216],far:[60,8],ball:[84,52],cue:'Aim deep through the middle. Finish balanced.'},
   ]
  case 'return-depth-lane':
  case 'doubles-return-first-move':{
   const pair=id==='doubles-return-first-move'
   return [
    {you,far,partner:pair?[48,249]:undefined,ball:[69,15],cue:pair?'Call crosscourt. Your partner confirms and stays clear.':'Pick a deep crosscourt lane before the serve.'},
    {you:[127,331],far:[69,25],partner:pair?[48,249]:undefined,bounce:[111,235],ball:[131,320],cue:'Split on contact. Turn early and meet the serve after the bounce.'},
    {you:[115,332],far:[58,15],partner:pair?[52,231]:undefined,ball:deep,cue:pair?'Return deep. Your partner closes on this strong return.':'Use a short swing and clear the far service line.'},
    {you:[104,333],far:[48,8],partner:pair?[58,215]:undefined,ball:[43,15],cue:pair?'Cover the next ball together. Hold back on a short return.':'Recover to ready before the server hits again.'},
   ]
  }
  default:return []
 }
}

export function drillDemoHtml(id:string,pressure:boolean){
 const frames=sequence(id,pressure)
 if(!frames.length)return ''
 const marker=(key:string,color:string,r=7)=>`<circle data-marker="${key}" r="${r}" fill="${color}" stroke="#041731" stroke-width="2"/>`
 const layer=`<path data-flight fill="none" stroke="white" stroke-width="2" stroke-dasharray="5 5"/>
  ${frames[0].far?marker('far','#84cdff'):''}
  ${frames[0].partner?marker('partner','#fff')+'<circle cx="123" cy="131" r="7" fill="#84cdff" stroke="#041731" stroke-width="2"/>':''}
  ${marker('you','#fff')}${marker('ball','#e4ff38',5)}`
 return `<details class="drill-demo" data-drill-fold="demo" data-demo-id="${id}" data-pressure="${pressure}">
  <summary>See the drill</summary>
  <div class="demo-stage">${court(id,false,pressure?3:2,0,layer)}
   <div class="demo-key"><strong data-demo-step></strong>
    <span>White · ${frames[0].partner?'Your team':'You'}</span>
    ${frames[0].far?`<span>Blue · ${frames[0].partner?'Opponents':id==='volley-ready-split'?'Feeder':id==='crosscourt-consistency'?'Partner':'Server'}</span>`:''}
    <span>Lime · Target</span></div>
  </div>
  <div class="demo-controls"><button type="button" class="secondary" data-demo-prev aria-label="Previous demo step">‹</button>
   <button type="button" data-demo-play>Play</button>
   <button type="button" class="secondary" data-demo-next aria-label="Next demo step">›</button></div>
  <p aria-live="polite" data-demo-cue></p>
 </details>`
}

export function bindDrillDemo(root:HTMLElement){
 const host=root.querySelector<HTMLDetailsElement>('[data-demo-id]')
 if(!host)return
 const frames=sequence(host.dataset.demoId!,host.dataset.pressure==='true')
 const play=host.querySelector<HTMLButtonElement>('[data-demo-play]')!
 const next=host.querySelector<HTMLButtonElement>('[data-demo-next]')!
 const prev=host.querySelector<HTMLButtonElement>('[data-demo-prev]')!
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const flight=host.querySelector('[data-flight]')!
 const markers=Array.from(host.querySelectorAll<SVGCircleElement>('[data-marker]'))
 const last=frames.length-1
 let position=0,request=0
 function paint(){
  const index=Math.floor(position),from=frames[index],to=frames[index+1]??from,t=position-index
  for(const marker of markers){
   const key=marker.dataset.marker as 'you'|'ball'|'partner'|'far'
   let a=from[key]!,b=to[key]!,p=t
   if(key==='ball'&&to.bounce&&to!==from){
    if(t<.68){b=to.bounce;p=t/.68}else{a=to.bounce;p=(t-.68)/.32}
   }else if(key!=='ball')p=t*t*(3-2*t)
   marker.setAttribute('cx',String(a[0]+(b[0]-a[0])*p))
   marker.setAttribute('cy',String(a[1]+(b[1]-a[1])*p))
  }
  flight.setAttribute('d',`M${from.ball.join(' ')}${to.bounce&&to!==from?'L'+to.bounce.join(' '):''}L${to.ball.join(' ')}`)
 }
 function controls(){
  const index=Math.floor(position)
  host!.querySelector('[data-demo-step]')!.textContent=`Step ${index+1} of ${frames.length}`
  host!.querySelector('[data-demo-cue]')!.textContent=frames[index].cue
  prev.disabled=position===0
  next.disabled=position===last
  play.textContent=request?'Pause':position===last?'Replay':motion.matches?'Step':position?'Resume':'Play'
 }
 function jump(value:number){
  cancelAnimationFrame(request);request=0
  position=Math.max(0,Math.min(last,value));paint();controls()
 }
 prev.onclick=()=>jump(Math.ceil(position)-1)
 next.onclick=()=>jump(Math.floor(position)+1)
 host.ontoggle=()=>{if(!host.open)jump(0)}
 play.onclick=()=>{
  if(request){jump(position);return}
  if(position===last)jump(0)
  else if(motion.matches){jump(Math.floor(position)+1);return}
  if(motion.matches)return
  let start=performance.now()+450
  const tick=(now:number)=>{
   if(!host.isConnected||!host.open||document.hidden||motion.matches){jump(Math.floor(position));return}
   const before=Math.floor(position)
   position=Math.min(before+1,position+Math.max(0,now-start)/1800)
   start=Math.max(start,now)
   if(position>=last){jump(last);return}
   paint()
   if(Math.floor(position)!==before){controls();start+=650}
   request=requestAnimationFrame(tick)
  }
  request=requestAnimationFrame(tick);controls()
 }
 jump(0)
}
