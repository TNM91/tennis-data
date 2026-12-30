// Refresh the first-party assets outside the packaged app, then exercise the
// actual navigation with the same synthetic accounts and layout checks as QA.
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const root=fileURLToPath(new URL('../../',import.meta.url))
const {values}=parseArgs({options:{webkit:{type:'boolean'},small:{type:'boolean'},axe:{type:'boolean'}}})
const browser=values.webkit?'webkit':'chrome'
const width=values.small?320:390
const output=join(root,'output','local-reviews')
mkdirSync(output,{recursive:true})
const dir=mkdtempSync(join(output,browser+'-'+width+'-'))
const env={...process.env,TIQ_VISUAL_REVIEW:'1',TIQ_LOCAL_PREVIEW:'1',TIQ_VISUAL_AXE:values.axe?'1':'0',
 PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4283',PLAYWRIGHT_NAVIGATION_GROUP:'all'}
const run=args=>execFileSync(process.execPath,args,{cwd:root,env,stdio:'inherit'})
run(['mobile/scripts/build-bundled.mjs','--first-party-preview'])
run([createRequire(import.meta.url).resolve('@playwright/test/cli'),'test',
 '--config=tests/playwright.native-navigation.config.ts','--project=mobile-'+browser,
 '--workers=1','--reporter=list','--grep','Native visual review at '+width+'$','--output='+dir])
const screens=[
 ['lab','My Lab'],['results','Match log'],['trophies','Trophy Case'],['training','Drills'],
 ['reply','Practice replies'],['calendar','Calendar'],['explore','Explore'],['chats','Chats'],
 ['new-chat','New chat'],['compete','Compete'],['leagues','Leagues'],['tournaments','Tournaments'],
 ['more','More'],['coach','Coach tools'],
]
const files=readdirSync(dir,{recursive:true})
const images=screens.map(([name,label],index)=>{
 const matches=files.filter(file=>file.replaceAll('\\','/').endsWith('/'+name+'.png'))
 if(matches.length!==1)throw Error('Expected one verified preview of '+label)
 const bytes=readFileSync(join(dir,matches[0]))
 if(bytes.readUInt32BE(16)!==width)throw Error('Unexpected preview size for '+label)
 return '<figure><figcaption><span>'+String(index+1).padStart(2,'0')+'</span>'+label+'</figcaption><img alt="'+label+' screen" src="data:image/png;base64,'+bytes.toString('base64')+'"></figure>'
})
const logo=readFileSync(join(root,'public/brand/approved/TenAceIQ_Light_Transparent.png')).toString('base64')
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>TenAceIQ · Local app review</title>
<style>
*{box-sizing:border-box}body{background:#051325;color:#f5faff;margin:auto;max-width:1560px;padding:clamp(16px,3.5vw,56px);font:16px system-ui,sans-serif}
header{border-bottom:1px solid #355474;margin-bottom:28px}header img{width:200px;height:auto;display:block}
p{color:#c2d7ec;line-height:1.5;margin:8px 0 22px}h1{font-size:clamp(28px,3.6vw,52px);line-height:1.1;margin:22px 0 0;letter-spacing:-.04em}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:36px 22px}
figure{margin:0;max-width:${width}px;justify-self:center}figure img{display:block;width:100%;height:auto;outline:1px solid #294665}
figcaption{font-weight:650;font-size:20px;line-height:1.4;margin-bottom:12px}span{font:600 13px ui-monospace,monospace;color:#bbf24c;margin-right:10px}
@media(max-width:600px){header img{width:178px}}
</style>
<header><img alt="TenAceIQ" src="data:image/png;base64,${logo}"><h1>More Tennis. One App.</h1>
<p>Local preview · Sample account · ${browser==='webkit'?'WebKit':'Chromium'} · ${width}px${values.small?' · Larger text':''}</p></header>
<main>${images.join('')}</main></html>`
const result=join(dir,'Review.html')
writeFileSync(result,html)
console.log(result)
