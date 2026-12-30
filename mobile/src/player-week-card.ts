export type WeekStat={label:string;value:string}

// Only the packaged, public art is reusable. Never share a player's canvas or data.
const images=new Map<string,Promise<HTMLImageElement>>()
function load(src:string){
 const cached=images.get(src)
 if(cached){images.delete(src);images.set(src,cached);return cached}
 const image=new Image()
 image.src=src
 const ready=image.decode().then(()=>image)
 images.set(src,ready)
 if(images.size>3)images.delete(images.keys().next().value!)
 void ready.catch(()=>{if(images.get(src)===ready)images.delete(src)})
 return ready
}
export async function shareArtwork(scene:string){
 return Promise.all([load('brand/tennis/'+scene+'.webp'),load('brand/web/header-logo-transparent.png')])
}
export const weekArtwork=()=>shareArtwork('bench-v1')

export function weekCard([scene,logo]:Awaited<ReturnType<typeof weekArtwork>>,range:string,stats:WeekStat[],monthly=false){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1080
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',[monthly?'My tennis month':'My tennis week',range,...stats.map(s=>s.label+' '+s.value)].join('. '))
 const ctx=canvas.getContext('2d')!
 const navy=ctx.createLinearGradient(0,320,800,1080)
 navy.addColorStop(0,'#123675')
 navy.addColorStop(1,'#041124')
 ctx.fillStyle=navy
 ctx.fillRect(0,0,1080,1080)
 ctx.drawImage(scene,0,0,1080,1080*scene.height/scene.width)
 ctx.drawImage(logo,58,60,345,345*logo.height/logo.width)
 const ink=(text:string,x:number,y:number,size:number,color:string,weight=750,width=940)=>{
  ctx.fillStyle=color
  ctx.font=weight+' '+size+'px system-ui, sans-serif'
  ctx.fillText(text,x,y,width)
 }
 ctx.fillStyle='#b9f342'
 ctx.fillRect(62,405,76,9)
 ink(range.toUpperCase(),162,424,40,'#c1f951')
 ink(monthly?'MY TENNIS MONTH':'MY TENNIS WEEK',58,522,monthly?78:84,'white',900)
 const award=stats.find(s=>s.label==='Court Star')
 const metrics=stats.filter(s=>s!==award)
 const twoRows=metrics.length>2
 const cols=metrics.length===1?1:2
 metrics.forEach(({label,value},index)=>{
  const wide=cols===1||(index===0&&metrics.length===3)
  const pos=metrics.length===3&&index>0?index+1:index
  const x=62+(pos%cols)*500,y=582+Math.floor(pos/cols)*202
  const width=wide?956:456
  ctx.fillStyle='#5477a9'
  ctx.fillRect(x,y,width,3)
  ink(label,x,y+(twoRows?61:84),42,'#bfdbfa',650,width)
  ink(value,x-3,y+(twoRows?156:218),twoRows?90:122,index===0?'#c1f951':'white',850,width)
 })
 if(award)ink('COURT STAR EARNED',62,metrics.length?1032:768,metrics.length?40:76,'#c1f951')
 return canvas
}
