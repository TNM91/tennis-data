import {shareArtwork} from './player-week-card'
import {exportCoachFile} from './native-coach-files'

export const medalPreview=`<details data-medal-preview><summary>Preview medal graphic</summary>
      <button type="button" hidden>Share graphic</button>
      <p role="status"></p>
    </details>`

type Award={tier:string;name:string}

// Only the public award labels and standard medal symbols enter the image.
async function medalCard(awards:Award[],symbols:SVGSVGElement[]){
 const [scene,logo]=await shareArtwork('honors-v2')
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1080
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',awards.map(a=>a.tier+' '+a.name).join(', '))
 const ctx=canvas.getContext('2d')!
 const base=ctx.createLinearGradient(0,0,700,1080)
 base.addColorStop(0,'#133b79')
 base.addColorStop(1,'#041124')
 ctx.fillStyle=base
 ctx.fillRect(0,0,1080,1080)
 ctx.drawImage(scene,0,0,1080,1080*scene.height/scene.width)
 ctx.drawImage(logo,60,60,355,355*logo.height/logo.width)
 const text=(value:string,x:number,y:number,size:number,color:string)=>{
  ctx.fillStyle=color
  ctx.font='800 '+size+'px system-ui, sans-serif'
  ctx.fillText(value,x,y,1010-x)
 }
 text('PRACTICE HONORS',60,421,38,'#baf344')
 const single=awards.length===1
 const height=560/awards.length
 const radius=single?151:Math.min(height*.38,94)
 awards.forEach(({tier,name},index)=>{
  const y=single?645:465+height*(index+.5)
  const accent=({Gold:'#ffda73',Silver:'#e0eeff',Bronze:'#ffb784',Monthly:'#93ebff',Weekly:'#c4f963'} as Record<string,string>)[tier]??'#defaff'
  ctx.fillStyle='#486994'
  ctx.fillRect(60,single?465:y-height/2,960,2)
  ctx.save()
  ctx.translate(single?540:66+radius,y)
  ctx.scale(radius/20,radius/20)
  ctx.translate(-20,-20)
  const rim=ctx.createLinearGradient(3,0,35,36)
  for(const [i,color] of [accent,'#fff',tier==='Silver'?'#526c91':tier==='Weekly'?'#547918':tier==='Monthly'?'#196e86':'#825f3e',accent,'#fff',accent].entries())rim.addColorStop(i/5,color)
  ctx.beginPath()
  ctx.arc(20,20,20,0,Math.PI*2)
  ctx.fillStyle=rim
  ctx.fill()
  ctx.beginPath()
  ctx.arc(20,20,17.6,0,Math.PI*2)
  ctx.fillStyle='#0c2348'
  ctx.fill()
  ctx.translate(4,4)
  ctx.scale(.8,.8)
  ctx.strokeStyle=ctx.fillStyle=accent
  ctx.lineJoin=ctx.lineCap='round'
  ctx.lineWidth=2
  for(const shape of symbols[index].children){
   const path=new Path2D(shape.getAttribute('d')||'')
   const n=(attr:string)=>Number(shape.getAttribute(attr))
   if(shape.localName==='circle')path.arc(n('cx'),n('cy'),n('r'),0,Math.PI*2)
   if(shape.localName==='rect')path.roundRect(n('x'),n('y'),n('width'),n('height'),n('rx'))
   if(shape.hasAttribute('fill'))ctx.fill(path)
   ctx.stroke(path)
  }
  ctx.restore()
  if(single){
   ctx.textAlign='center'
   ctx.fillStyle=accent
   ctx.font='800 44px system-ui, sans-serif'
   ctx.fillText(tier.toUpperCase(),540,874)
   ctx.fillStyle='white'
   ctx.font='800 100px system-ui, sans-serif'
   ctx.fillText(name,540,992,960)
   return
  }
  const x=102+2*radius
  text(tier.toUpperCase(),x,y-height*.065,Math.min(40,height*.26),accent)
  text(name,x,y+height*.30,Math.min(86,height*.36),'white')
 })
 return canvas
}

export function bindMedalCard(panel:HTMLElement,owner:string,current:()=>boolean,earned:Award[]){
 const fold=panel.querySelector<HTMLDetailsElement>('[data-medal-preview]')!
 const status=fold.querySelector<HTMLElement>('[role=status]')!
 const button=fold.querySelector('button')!
 let busy=false,graphic:Blob|undefined
 fold.ontoggle=async()=>{
  if(!current()||!fold.open||busy||graphic)return
  busy=true
  status.textContent='Preparing graphic…'
  try{
   const image=await medalCard(earned.map(({name,tier})=>({name,tier})),Array.from(panel.querySelectorAll<SVGSVGElement>('.practice-medal svg')))
   if(!current())return
   // Encode once while preparing the preview so sharing can begin in the tap handler.
   const blob=await new Promise<Blob|null>(resolve=>image.toBlob(resolve,'image/png'))
   if(!current())return
   if(!blob)throw Error()
   graphic=blob
   fold.insertBefore(image,button)
   button.hidden=false
   status.textContent=''
  }catch{if(current())status.textContent='Close and reopen the preview to try again.'}
  finally{busy=false}
 }
 button.onclick=async()=>{
  if(!current()||busy||!fold.open||!graphic)return
  busy=button.disabled=true
  status.textContent=''
  try{
   await exportCoachFile(owner,()=>current()&&fold.open,graphic,'TenAceIQ-practice-honors.png')
  }catch(error){
   if(current()&&!(error instanceof Error&&error.name==='AbortError'))status.textContent='Couldn’t share this graphic. Try again.'
  }finally{busy=button.disabled=false}
 }
}
