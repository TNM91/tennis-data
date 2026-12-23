// Brand export for the native equipment headers. Keep the six supplied WebPs
// immutable, just like the court master. All measurements use the 1200×400 art.
import {readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'

const brand=new URL('../public/brand/',import.meta.url)
const logo=new URL('web/home-watermark.png',brand)
const scene=name=>new URL('tennis/'+name+'.webp',brand)
// Mark center, width, and bounds of the retired sponsor area. Follow the weave
// vertically on fabric and along the horizontal reflection on metal surfaces.
export const equipment=[
 {source:'captain-v3',name:'captain-v4',center:[973,256],width:108,area:[912,225,1033,289]},
 {source:'leagues-v3',name:'leagues-v4',center:[990,208],width:44,area:[962,192,1018,224]},
 {source:'training-v3',name:'training-v4',center:[1013,174],width:106,area:[948,141,1082,211],repeat:10},
 {source:'tournaments-v3',name:'tournaments-v4',center:[959,329],width:54,area:[915,306,1003,351],horizontal:true,repeat:1},
 {source:'practice-v2',name:'practice-v3',center:[983,226],width:103,area:[912,190,1056,264],horizontal:true},
 {source:'pennants-v1',name:'pennants-v2',center:[861,173],width:136,area:[784,134,940,214],satin:true}
]

// Lay a small material layer under the new imprint. Use the two unprinted
// strips immediately adjacent to the old logo, preserving local light and grain.
// Never sample the mark itself or cover seams, hardware or the edge of a plaque.
function material(pixels,{area:[left,top,right,bottom],horizontal,repeat=16,satin}){
 const width=right-left,height=bottom-top,length=horizontal?width:height
 const input=Buffer.alloc(width*height*3)
 const step=horizontal?3:1200*3
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=horizontal?x:y
  const start=((top+y)*1200+left+x)*3-u*step
  const a=start-(repeat-u%repeat)*step
  const b=start+(length+repeat-1-(length-1-u)%repeat)*step
  const t=(u+.5)/length
  const edge=Math.min(x,y,width-1-x,height-1-y)
  const blend=Math.min(1,edge/5)
  for(let c=0;c<3;c++){
   let surface=pixels[a+c]*(1-t)+pixels[b+c]*t
   if(satin){
    // The pennant has diagonal folds. Interpolate the sidelight from all
    // four cloth edges instead of repeating the folds as horizontal bands.
    const at=start+u*step+c
    const l=1/(x+1)**2,r=1/(width-x)**2,up=1/(y+1)**2,down=1/(height-y)**2
    const across=pixels[at-x*3]*l+pixels[at+(width-1-x)*3]*r
    const along=pixels[start+c]*up+pixels[start+(height-1)*step+c]*down
    surface=(across+along)/(l+r+up+down)
   }
   input[(y*width+x)*3+c]=Math.round(surface*blend+pixels[start+u*step+c]*(1-blend))
  }
 }
 return {input,raw:{width,height,channels:3},left,top}
}

export async function renderEquipment(spec){
 const [master,compact]=await Promise.all([readFile(scene(spec.source)),readFile(logo)])
 const {data,info}=await sharp(master).removeAlpha().raw().toBuffer({resolveWithObject:true})
 if(info.width!==1200||info.height!==400||info.channels!==3)throw Error('Unexpected master size for '+spec.source)
 const mark=await sharp(compact).resize({width:spec.width}).png().toBuffer({resolveWithObject:true})
 const left=Math.round(spec.center[0]-mark.info.width/2),top=Math.round(spec.center[1]-mark.info.height/2)
 return sharp(master).composite([material(data,spec),{input:mark.data,left,top}])
  .webp({lossless:true,effort:5}).toBuffer()
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const spec of equipment){
  const output=await renderEquipment(spec)
  await writeFile(scene(spec.name),output)
  console.log(spec.name,output.length)
 }
}
