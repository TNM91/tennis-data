import {panel} from './program-shell.js'

export function showPhoto(host,profile){
 if(!profile.cover)return
 const image=document.createElement('img')
 image.src=profile.cover
 image.alt=''
 image.className='schoolCover'
 host.append(image)
}

// Re-encode a bounded local preview. File metadata and the original never enter the profile.
async function preview(file){
 if(!file||file.size>2097152||!['image/png','image/jpeg'].includes(file.type))throw Error()
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
 if(!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)&&bytes.join()!=='137,80,78,71,13,10,26,10')throw Error()
 const bitmap=await createImageBitmap(file)
 try{
  if(bitmap.width*bitmap.height>24000000)throw Error()
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1000/bitmap.width,600/bitmap.height)
  canvas.width=Math.max(1,Math.round(scale*bitmap.width))
  canvas.height=Math.max(1,Math.round(scale*bitmap.height))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/jpeg',.85)
 }finally{bitmap.close()}
}
export function editPhoto(profile,draw){
 const body=panel('Team cover')
 body.classList.add('academy')
 body.innerHTML='<h2>Home court photo</h2><p>Choose an authorized wide photo of your courts or school colors. Leave out people, student information and schedules.</p>'+
  '<label>PNG or JPEG · up to 2 MB<input type="file" accept="image/png,image/jpeg"></label><div class="coverSample"></div>'+
  '<label class="check"><input type="checkbox">I have permission to use this photo. It contains no people or private information.</label>'+
  '<p>Visible in all three demo views until reload. Nothing is uploaded.</p><output role="status"></output>'+
  '<button class="campGo" type="button" disabled>Use photo</button><button type="button" data-remove-cover>Remove cover</button>'
 const sample=body.querySelector('.coverSample')
 const file=body.querySelector('input'),allowed=body.querySelector('[type=checkbox]'),apply=body.querySelector('.campGo')
 let cover
 const status=body.querySelector('output')
 showPhoto(sample,profile)
 allowed.onchange=()=>{apply.disabled=!cover||!allowed.checked}
 file.onchange=async()=>{
  const selected=file.files[0]
  allowed.checked=false
  cover=null
  apply.disabled=true
  sample.replaceChildren()
  if(!selected)return
  status.textContent='Preparing photo…'
  try{
   const result=await preview(selected)
   if(file.files[0]!==selected)return
   cover=result
   showPhoto(sample,{cover})
   allowed.onchange()
   status.textContent='Preview ready.'
  }catch{
   if(file.files[0]===selected)status.textContent='Choose a valid PNG or JPEG up to 2 MB and 24 megapixels.'
  }
 }
 const commit=value=>{
  profile.cover=value
  draw()
  body.closest('dialog').close()
 }
 apply.onclick=()=>{if(allowed.checked&&cover)commit(cover)}
 body.querySelector('[data-remove-cover]').onclick=()=>commit('')
}
