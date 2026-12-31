import {expect,type Locator,type TestInfo} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'

// The large-text phone header combines a live date, type and fine string detail.
// Compare overall layout independently of glyph edges, then measure the frame
// and both directions of the string bed at the original screenshot resolution.
async function samples(image:Buffer,compactLab:boolean){
 const width=compactLab?14:32
 return sharp(image).removeAlpha().resize(width,width/2,{fit:'fill'}).raw().toBuffer()
}

async function checkRacket(shot:Buffer){
 const {data,info:{width,height}}=await sharp(shot).removeAlpha().raw().toBuffer({resolveWithObject:true})
 const rows=new Uint16Array(height),columns=new Uint16Array(width)
 let pixels=0,rim=0
 // Only the right side of the intro, above the three shortcut buttons.
 for(let y=Math.round(.25*height);y<.66*height;y++){
  for(let x=Math.round(.61*width);x<width-4;x++){
   const offset=3*(y*width+x),r=data[offset],g=data[offset+1],b=data[offset+2]
   pixels++
   if(b>130&&b-r>90&&b-g>32)rim++
   if(r>95&&g>110&&b>120&&b-r<66){rows[y]++;columns[x]++}
  }
 }
 expect.soft(rim/pixels,'blue racket rim').toBeGreaterThan(.018)
 expect.soft(rows.filter(n=>n>width*.10).length,'visible cross strings').toBeGreaterThanOrEqual(4)
 expect.soft(columns.filter(n=>n>height*.10).length,'visible main strings').toBeGreaterThanOrEqual(7)
}

export async function checkTennisHeader(header:Locator,tab:string,width:number,info:TestInfo){
 const label=tab+' at '+width
 const file=tab.replace(' ','-').toLowerCase()+'-'+width+'.webp'
 const baseline=await readFile(join(process.cwd(),'tests/fixtures/tennis-headers',file))
 await header.evaluate(async el=>{
  await document.fonts.ready
  await Promise.all(Array.from(el.querySelectorAll('img'),img=>img.decode()))
 })
 const clipped=await header.evaluate(el=>{
  const inset=el.getBoundingClientRect()
  return [...el.querySelectorAll<HTMLElement>('h1,button,input,select')].filter(node=>{
   const r=node.getBoundingClientRect()
   // Chromium includes visible font overhang in scrollHeight. Measure the
   // rendered heading against its frame and overflow only where it can clip.
   const style=getComputedStyle(node)
   const range=document.createRange()
   range.selectNodeContents(node)
   const text=node.tagName==='H1'?range.getBoundingClientRect():r
   return r.width&&r.height&&(r.left<inset.left-1||r.right>inset.right+1||
    r.top<inset.top-1||r.bottom>inset.bottom+1||
    text.left<inset.left-1||text.right>inset.right+1||text.top<inset.top-1||text.bottom>inset.bottom+1||
    (node.tagName!=='INPUT'&&(node.scrollWidth>node.clientWidth+1||
     (style.overflowY!=='visible'&&node.scrollHeight>node.clientHeight+1))))
  }).map(node=>node.getAttribute('aria-label')||node.textContent||node.tagName)
 })
 expect.soft(clipped,label+' clipped controls').toEqual([])
 const shot=await header.screenshot({path:info.outputPath(tab+'-'+width+'.png'),scale:'css',animations:'disabled'})
 const compactLab=tab==='My Lab'&&width===320
 if(compactLab){
  await checkRacket(shot)
  const actions=header.locator('.lab-fast button')
  await expect(actions).toHaveText(['Matches','Drills','Trophies'])
  const positions=await actions.evaluateAll(nodes=>nodes.map(node=>{
   const {top,width,height}=node.getBoundingClientRect()
   return {top,width,height}
  }))
  expect(positions.every(p=>p.top===positions[0].top&&p.height>=44&&p.width>=44),'shortcut tap targets').toBe(true)
 }
 const [reference,actual,refSize,size]=await Promise.all([
  samples(baseline,compactLab),samples(shot,compactLab),sharp(baseline).metadata(),sharp(shot).metadata(),
 ])
 const changes=Array.from(actual,(value,index)=>Math.abs(value-reference[index]))
 const mean=changes.reduce((sum,value)=>sum+value,0)/changes.length
 const outliers=changes.filter(value=>value>38).length/changes.length
 const drift=Math.abs(size.height/size.width-refSize.height/refSize.width)
 if(mean>12||outliers>.065||drift>.055){
  await info.attach(label+' reference',{body:baseline,contentType:'image/webp'})
  await info.attach(label+' actual',{body:shot,contentType:'image/png'})
 }
 expect.soft(mean,label+' overall color and layout change').toBeLessThanOrEqual(12)
 expect.soft(outliers,label+' high contrast changes').toBeLessThanOrEqual(.065)
 expect.soft(drift,label+' height relative to width').toBeLessThanOrEqual(.055)
}
