import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
const out=resolve(process.argv[2]||'output/file-reader')
const asset=async name=>(await readFile(new URL('../../../public/brand/'+name,import.meta.url))).toString('base64')
const js=(await build({entryPoints:[resolve(import.meta.dirname,'standalone.mjs')],bundle:true,write:false,platform:'browser',target:'es2022',minify:true})).outputFiles[0].text
const css=await readFile(new URL('./style.css',import.meta.url),'utf8')
await mkdir(out,{recursive:true})
await writeFile(resolve(out,'TenAceIQ-File-Reader.html'),`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Import planner · TenAceIQ</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<style>${css}</style></head>
<body><main>
<header><img alt="TenAceIQ" src="data:image/png;base64,${await asset('web/header-logo-transparent.png')}"><span>On this device</span></header>
<div class="hero"><span class="timing"><img alt="" src="data:image/webp;base64,${await asset('tennis/timing-v1.webp')}"><img class="dial" alt="" src="data:image/png;base64,${await asset('web/home-watermark.png')}"></span>
<div><small>Team tools</small><h1>Import planner</h1></div></div>
<div id="app"></div><div id="message" role="alert"></div><dialog></dialog>
</main><script>${js.replaceAll('</script','<\\/script')}</script></body></html>`)
