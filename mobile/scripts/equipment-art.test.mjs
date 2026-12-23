import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import sharp from 'sharp'
import {equipment} from '../../scripts/build-equipment-art.mjs'
import {inlineSchoolScenes} from './school-brand.mjs'

const load=path=>readFile(new URL('../../'+path,import.meta.url))
const scene=name=>load('public/brand/tennis/'+name+'.webp')

test('All six equipment headers retain the current TiQ Solid mark and the original scene outside its imprint',async()=>{
 const mark=await load('public/brand/web/home-watermark.png')
 const css=await load('mobile/src/premium-surfaces.css')
 assert.equal(equipment.length,6)
 for(const {name,source,width,area,center} of equipment){
  assert.ok(css.includes('/tennis/'+name+'.webp'),name)
  assert.ok(!css.includes('/tennis/'+source+'.webp'),source)
  const original=await sharp(await scene(source)).removeAlpha().raw().toBuffer()
  const {data,info}=await sharp(await scene(name)).removeAlpha().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[1200,400,3])
  const stamp=await sharp(mark).resize({width}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const x=Math.round(center[0]-width/2),y=Math.round(center[1]-stamp.info.height/2)
  let coverage=0
  for(let i=0;i<stamp.data.length;i+=4){
   const alpha=stamp.data[i+3]/255
   if(!alpha)continue
   coverage+=alpha
   const dest=((y+Math.floor(i/4/width))*1200+x+(i/4)%width)*3
   for(let c=0;c<3;c++){
    const background=data[dest+c]-stamp.data[i+c]*alpha
    assert.ok(background>=-1&&background<=255*(1-alpha)+1,name+' imprint')
   }
  }
  // The white and lime surfaces cover ~56% including antialiased edges.
  const ratio=coverage/(width*stamp.info.height)
  assert.ok(ratio>.55&&ratio<.58,name+' mark coverage')
  for(let row=0;row<400;row++){
   const start=row*3600,end=start+3600
   const inBand=row>=Math.min(y,area[1])&&row<Math.max(y+stamp.info.height,area[3])
   const left=inBand?start+3*Math.min(x,area[0]):end
   const right=inBand?start+3*Math.max(x+width,area[2]):end
   assert.ok(original.subarray(start,left).equals(data.subarray(start,left)),name+' left edge '+row)
   assert.ok(original.subarray(right,end).equals(data.subarray(right,end)),name+' right edge '+row)
  }
 }
})

test('Offline Schools and league victory cards use the current team and practice artwork',async()=>{
 const css=inlineSchoolScenes((await load('mobile/scripts/schools/styles.css')).toString())
 assert.ok(!css.includes('./brand/tennis/'))
 for(const name of ['practice-v3','pennants-v2'])assert.ok(css.includes((await scene(name)).toString('base64')),name)
 const victory=await load('mobile/src/victory-card.ts')
 assert.ok(victory.includes('pennants-v2'))
 assert.ok(!victory.includes('pennants-v1'))
})
