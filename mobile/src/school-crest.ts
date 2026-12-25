import {html} from './html'

const colors={royal:'Royal blue',forest:'Forest green',crimson:'Crimson',violet:'Violet',gold:'Gold'}
export type Crest={color:keyof typeof colors;image?:string}

// Keep only compact, locally rendered PNGs. No external URLs, SVG, filenames or metadata.
export function readCrest(value?:Crest):Crest{
 const color=value&&typeof value.color==='string'&&Object.hasOwn(colors,value.color)?value.color:'royal'
 const image=value?.image
 return typeof image==='string'&&image.length<60000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(image)
  ?{color,image}:{color}
}
export function crestHtml(school:string,value?:Crest){
 const {color,image}=readCrest(value)
 const letters=school.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()
 return image?`<img class="ws-emblem" alt="" src="${image}">`:
  `<span data-palette="${color}" class="ws-shield" aria-hidden="true">${html(letters)}</span>`
}
export function decorateSchool(host:HTMLElement,crest?:Crest){
 const mast=host.querySelector<HTMLElement>('.school-mast')
 if(!mast)return
 const choice=readCrest(crest)
 mast.dataset.palette=choice.color
 mast.querySelector('.ws-emblem')?.remove()
 if(choice.image)mast.insertAdjacentHTML('beforeend',crestHtml('',choice))
}

async function thumbnail(file:File){
 if(!file.size||file.size>2097152||!['image/png','image/jpeg'].includes(file.type))throw Error()
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
 if(file.type==='image/png'?bytes.join()!=='137,80,78,71,13,10,26,10':bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error()
 const image=await createImageBitmap(file)
 try{
  if(!image.width||!image.height||image.width*image.height>16000000)throw Error()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')!
  const scale=96/Math.max(image.width,image.height)
  const w=scale*image.width,h=scale*image.height
  ctx.drawImage(image,(96-w)/2,(96-h)/2,w,h)
  const data=canvas.toDataURL('image/png')
  if(data.length>=60000)throw Error()
  return data
 }finally{image.close()}
}

export function crestEditor(school:string,crest:Crest){
 return `<details class="ws-identity"><summary>School colors &amp; crest</summary>
   <div class="ws-color"><span data-preview-crest>${crestHtml(school,crest)}</span>
   <label>Team color<select data-color>${Object.entries(colors).map(([key,label])=>
    `<option value="${key}" ${crest.color===key?'selected':''}>${label}</option>`).join('')}</select></label></div>
   <p>Only on this device. Choose an authorized school logo without people or student details.</p>
   <input type="file" accept="image/png,image/jpeg" hidden data-file>
   <div class="ws-logo-actions"><button type="button" class="secondary" data-choose-crest>Choose logo</button>
   <button type="button" class="secondary" data-reset-crest>Use initials</button></div>
   <p role="status" data-crest-message>PNG or JPEG, up to 2 MB</p></details>`
}
export function bindCrest(host:HTMLElement,school:string,crest:Crest){
 const file=host.querySelector<HTMLInputElement>('[data-file]')!
 const color=host.querySelector<HTMLSelectElement>('[data-color]')!
 const preview=host.querySelector<HTMLElement>('[data-preview-crest]')!
 const status=host.querySelector<HTMLElement>('[data-crest-message]')!
 const draw=()=>{preview.innerHTML=crestHtml(school,crest)}
 color.onchange=()=>{crest.color=color.value as Crest['color'];draw()}
 host.querySelector<HTMLButtonElement>('[data-choose-crest]')!.onclick=()=>file.click()
 let turn=0
 host.querySelector<HTMLButtonElement>('[data-reset-crest]')!.onclick=()=>{
  turn++;delete host.dataset.preparing;delete crest.image;draw();status.textContent='Using school initials.'
 }
 file.onchange=async()=>{
  const image=file.files?.[0]
  if(!image)return
  file.value=''
  const visit=++turn
  host.dataset.preparing='true'
  status.textContent='Preparing crest…'
  try{
   const result=await thumbnail(image)
   if(!host.isConnected||visit!==turn)return
   crest.image=result
   draw();status.textContent='Ready to save on this device.'
  }catch{
   if(visit===turn)status.textContent='Choose a PNG or JPEG up to 2 MB. Your previous choice is unchanged.'
  }finally{if(visit===turn)delete host.dataset.preparing}
 }
}
