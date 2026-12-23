import {readFileSync} from 'node:fs'

// Follow the exact version used by the stylesheet, including offline demos.
export function inlineSchoolScenes(css){
 return css.replaceAll(/\.\/brand\/tennis\/([a-z]+-v\d+\.webp)/g,(_,name)=>{
  const scene=readFileSync(new URL('../../public/brand/tennis/'+name,import.meta.url))
  return 'data:image/webp;base64,'+scene.toString('base64')
 })
}

// The internal app, standalone demo and coach guide must work without network
// access. Only embed the current exports, never a copy from a past demo.
const sizes=new Map([
 ['web/home-watermark.png',[2400,1710]],
 ['web/header-iq-light-bg.png',[2400,1710]],
 ['web/header-logo-transparent.png',[2400,450]],
 ['web/header-logo-light-bg.png',[2400,450]],
 ['icons/favicon-32.png',[32,32]],
 ['icons/apple-touch-icon.png',[180,180]]
])
export function inlineSchoolBrand(html){
 return html.replaceAll(/(?:src|href)="\.\/brand\/([^"]+)"/g,(attr,path)=>{
  const size=sizes.get(path)
  if(!size)throw Error('Unknown Schools brand asset: '+path)
  const png=readFileSync(new URL('../../public/brand/'+path,import.meta.url))
  if(png.readUInt32BE(16)!==size[0]||png.readUInt32BE(20)!==size[1])throw Error('Check Schools brand export: '+path)
  return attr.replace('./brand/'+path,'data:image/png;base64,'+png.toString('base64'))
 })
}
