import {expect,type Locator,type TestInfo} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'

// Keep a readable, reviewed thumbnail per layout. Area samples smooth platform
// font hinting without masking the art or controls.
async function samples(image:Buffer){
 return sharp(image).removeAlpha().resize(32,16,{fit:'fill'}).raw().toBuffer()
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
 const native=await header.screenshot({path:info.outputPath(tab+'-'+width+'.png'),scale:'css',animations:'disabled'})
 let shot=native
 // Large-text My Lab has a date, a rating and three labelled shortcuts.
 // Keep the original capture and size checks above. Compare the artwork with
 // the same bundled typeface on Windows and Linux, independent of system fonts.
 if(tab==='My Lab'&&width===320){
  const font=await readFile(join(process.cwd(),'node_modules/next/dist/next-devtools/server/font/geist-latin.woff2'))
  await header.evaluate(async(el,bytes)=>{
   const face=new FontFace('FixtureGeist',new Uint8Array(bytes),{weight:'100 900'})
   document.fonts.add(await face.load())
   el.setAttribute('data-font-reference','')
  },Array.from(font))
  try{
   shot=await header.screenshot({
    path:info.outputPath('My Lab-320-stable.png'),scale:'css',animations:'disabled',
    style:'[data-font-reference], [data-font-reference] * { font-family: FixtureGeist !important }',
   })
  }finally{
   await header.evaluate(el=>el.removeAttribute('data-font-reference'))
  }
 }
 const [reference,actual,refSize,size]=await Promise.all([
  samples(baseline),samples(shot),sharp(baseline).metadata(),sharp(native).metadata(),
 ])
 const changes=Array.from(actual,(value,index)=>Math.abs(value-reference[index]))
 const mean=changes.reduce((sum,value)=>sum+value,0)/changes.length
 const outliers=changes.filter(value=>value>38).length/changes.length
 const drift=Math.abs(size.height/size.width-refSize.height/refSize.width)
 if(mean>12||outliers>.065||drift>.055){
  await info.attach(label+' reference',{body:baseline,contentType:'image/webp'})
  await info.attach(label+' actual',{body:shot,contentType:'image/png'})
  if(shot!==native)await info.attach(label+' system font',{body:native,contentType:'image/png'})
 }
 expect.soft(mean,label+' overall color and layout change').toBeLessThanOrEqual(12)
 expect.soft(outliers,label+' high contrast changes').toBeLessThanOrEqual(.065)
 expect.soft(drift,label+' height relative to width').toBeLessThanOrEqual(.055)
}
