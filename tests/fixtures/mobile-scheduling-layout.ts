import {expect,type Locator} from '@playwright/test'

export async function expectSchedulingFormFits(view:Locator){
 const layout=await view.evaluate(el=>{
  const bounds=el.getBoundingClientRect(),minimumFont=Math.max(16,parseFloat(getComputedStyle(document.documentElement).fontSize)),canvas=document.createElement('canvas'),context=canvas.getContext('2d')!
  const fields=[...el.querySelectorAll<HTMLInputElement|HTMLSelectElement>('input:not([type=checkbox]),select')].filter(field=>field.getBoundingClientRect().width>0)
  const unreadable=fields.filter(field=>{
   const box=field.getBoundingClientRect(),style=getComputedStyle(field)
   return parseFloat(style.fontSize)<minimumFont||box.height<44||box.left<bounds.left||box.right>bounds.right
  }).map(field=>field.name)
  const clippedDates=fields.filter(field=>{
   if(!(field instanceof HTMLInputElement)||!['date','time'].includes(field.type)||!field.value)return false
   const style=getComputedStyle(field);context.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
   return context.measureText(field.value).width>field.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)+1
  }).map(field=>field.name)
  const unevenRows=[...el.querySelectorAll('.league-scheduler-fields')].filter(row=>{
   const controls=[...row.querySelectorAll('input,select')].map(control=>control.getBoundingClientRect())
   if(controls.length!==2||Math.abs(controls[0].left-controls[1].left)<=1)return false
   const captions=[...row.querySelectorAll('label')].map(label=>{
    const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);let text=walker.nextNode()
    while(text&&!text.textContent?.trim())text=walker.nextNode()
    if(!text)return null
    const range=document.createRange();range.selectNodeContents(text);return range.getBoundingClientRect().top
   })
   return Math.abs(controls[0].bottom-controls[1].bottom)>1||captions.length===2&&captions[0]!==null&&captions[1]!==null&&Math.abs(captions[0]-captions[1])>1
  }).map(row=>row.textContent?.trim())
  const rowMetrics=[...el.querySelectorAll('.league-scheduler-fields')].map(row=>[...row.querySelectorAll('label')].map(label=>{
   const control=label.querySelector('input,select')!,style=getComputedStyle(control),box=control.getBoundingClientRect(),caption=label.querySelector('.league-scheduler-label'),captionStyle=caption?getComputedStyle(caption):getComputedStyle(label)
   return {name:control.getAttribute('name'),top:box.top,bottom:box.bottom,height:box.height,padding:style.padding,font:style.font,lineHeight:style.lineHeight,captionFont:captionStyle.font,captionLineHeight:captionStyle.lineHeight,captionMargin:captionStyle.margin,captionHeight:caption?.getBoundingClientRect().height}
  }))
  return {width:el.clientWidth,scroll:el.scrollWidth,unreadable,clippedDates,unevenRows,rowMetrics}
 })
 expect(layout.unreadable).toEqual([])
 expect(layout.clippedDates).toEqual([])
 expect(layout.unevenRows,JSON.stringify(layout.rowMetrics)).toEqual([])
 expect(layout.scroll).toBeLessThanOrEqual(layout.width)
}
