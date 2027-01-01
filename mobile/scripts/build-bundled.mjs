import './build-website-ui.mjs'
import {compactPalette,poolStrings} from './native-compact.mjs'
import {inlineSchoolBrand,inlineSchoolScenes} from './school-brand.mjs'
import {scopeNativeStyles} from './style-scope.mjs'
import {nativeWebsiteAdapters} from './native-website-adapters.mjs'
import {createHash} from 'node:crypto'
import { build,transform } from 'esbuild'
import {nativeUiTemplates} from './native-ui-templates.mjs'
import { mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {nativeBundleTarget} from './native-bundle-target.mjs'
import {nativeMembershipAdapter} from './native-membership-adapter.mjs'
import {nativeCompetitionPublishAdapter} from './native-competition-publish-adapter.mjs'
import {offlineTennisGifs} from './native-gif-catalog.mjs'

const root = new URL('../', import.meta.url)
const {preview,fullApp,firstParty,tournamentPractice,android,distribution,schoolsBeta,capacitorConfig} = nativeBundleTarget(process.argv.slice(2))
const schoolsPilot = process.argv.includes('--schools-pilot')
const schoolsDemo = schoolsBeta || (fullApp && !android && distribution === 'internal')
if (schoolsPilot && !preview) throw Error('Schools requires --first-party-preview')
const output = new URL(schoolsPilot ? '../.next/mobile-schools-preview/' : preview ? '../.next/mobile-first-party-preview/' : 'bundled/', root)
const compact = firstParty && !android && (preview || distribution==='internal')
const result = await build({
  entryPoints: [fileURLToPath(new URL('src/main.ts', root))],
  outfile: fileURLToPath(new URL('app.js', output)),
  loader:{'.module.css':'local-css'}, jsx:'automatic',
  bundle: true, platform: 'browser', format: 'esm', target: 'es2022', minify: true, charset:compact?'utf8':'ascii',
  define:{TIQ_SCHOOLS_PILOT:String(schoolsPilot||schoolsBeta),TIQ_SCHOOLS_DEMO:String(schoolsDemo),TIQ_SCHOOLS_BETA:String(schoolsBeta),TIQ_FIRST_PARTY_BUILD:String(firstParty),TIQ_TOURNAMENT_PRACTICE:String(tournamentPractice)},
  metafile:firstParty,
  write:!firstParty,
  plugins:[nativeMembershipAdapter(android),nativeCompetitionPublishAdapter(android,tournamentPractice),nativeWebsiteAdapters(),offlineTennisGifs,nativeUiTemplates],
})
if (firstParty) {
  const inputs = Object.values(result.metafile.outputs).flatMap(file => Object.entries(file.inputs))
  const externalImports = inputs.filter(([name, input]) => /(?:^|\/)data-import[^/]*\.ts$/.test(name) && input.bytesInOutput > 0)
  if (externalImports.length) {
    throw Error('External import code is present in the first-party bundle: '+externalImports.map(([name])=>name).join(', '))
  }
  const hasPractice = inputs.some(([name, input]) => /(?:^|\/)tournament-practice\.ts$/.test(name) && input.bytesInOutput > 0)
  if (hasPractice !== tournamentPractice) throw Error('Tournament practice does not match the selected distribution channel.')
  const appJs=result.outputFiles.find(file=>file.path.endsWith('app.js')).text
  if (appJs.includes('data-desk-practice') !== tournamentPractice) throw Error('Unexpected tournament practice entry point.')
  const hasGoogleMembership = inputs.some(([name,input])=>/(?:^|\/)google-memberships\.ts$/.test(name)&&input.bytesInOutput>0)
  const hasAppleMembership = inputs.some(([name,input])=>/(?:^|\/)apple-memberships\.ts$/.test(name)&&input.bytesInOutput>0)
  if(hasGoogleMembership!==android||hasAppleMembership===android)throw Error('The membership screen does not match the native platform.')
  const googleEvents=inputs.some(([name,input])=>/(?:^|\/)competition-publish-google\.ts$/.test(name)&&input.bytesInOutput>0)
  const appleEvents=inputs.some(([name,input])=>/(?:^|\/)competition-publish\.ts$/.test(name)&&input.bytesInOutput>0)
  if(googleEvents!==android||appleEvents===android)throw Error('Event checkout does not match the native platform.')
  await mkdir(output,{recursive:true})
  for(const file of result.outputFiles){
    const bytes=compact&&file.path.endsWith('app.js')?poolStrings(file.text):file.contents
    await writeFile(file.path,bytes)
  }
}
// An installed ES module works offline with the existing script-src 'self' policy.
const gifs=JSON.parse(await readFile(new URL('src/chat-gif-library.json',root),'utf8'))
const entry=await readFile(new URL('app.js',output),'utf8')
if(!entry.includes('import("./tennis-gifs.js")')||gifs.some(gif=>entry.includes(gif.base64)))throw Error('Expected an on-demand GIF catalog outside the startup script.')
await writeFile(new URL('tennis-gifs.js',output),'const tennisGifs='+JSON.stringify(gifs)+';\nexport default tennisGifs;\n')
await copyFile(new URL('src/index.html', root), new URL('index.html', output))
for(const ext of ['html','js','css'])await rm(new URL('schools.'+ext,output),{force:true})
if(schoolsDemo){
 const school=new URL('scripts/schools/',root)
 // Sandboxed WKWebView frames cannot rely on loading sibling capacitor:// assets.
 const bundle=await build({entryPoints:[fileURLToPath(new URL('varsity.js',school))],write:false,
  platform:'browser',bundle:true,minify:true,target:'es2022',define:{TIQ_OFFLINE_SCHOOL:'true'}})
 const js=bundle.outputFiles[0].text.replace(/\r\n?/g,'\n')
 const css=inlineSchoolScenes((await readFile(new URL('styles.css',school),'utf8')).replace(/\r\n?/g,'\n'))
 const digest=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'"
 const html=inlineSchoolBrand(await readFile(new URL('varsity.html',school),'utf8'))
  .replace("script-src 'self'; style-src 'self'; img-src 'self' data:",'script-src '+digest(js)+'; style-src '+digest(css)+'; img-src data:')
  .replace('<link rel="stylesheet" href="./schools.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./schools.js" defer></script>',()=>'<script>'+js+'</script>')
 if(!html.includes('script-src '+digest(js))||!html.includes('<script>'+js+'</script>')||
    !html.includes('<style>'+css+'</style>')||/<\/script/i.test(js)||/<\/style/i.test(css)||/url\((?!['"]?data:)/i.test(css))
  throw Error('Schools must be a self-contained, hash-authorized document')
 await writeFile(new URL('schools.html',output),html)
}
const scopeManifest = new URL('release-scope.json', output)
if(firstParty)await writeFile(scopeManifest,JSON.stringify({profile:'first-party-full',version:1})+'\n')
else await rm(scopeManifest,{force:true})
const androidScope = new URL('android-release.json', output)
if(android)await writeFile(androidScope,JSON.stringify({platform:'android',profile:'first-party-full',distribution,version:1})+'\n')
else await rm(androidScope,{force:true})
await writeFile(new URL('style.css',output),scopeNativeStyles(await readFile(new URL('src/style.css',root),'utf8')))
await copyFile(new URL('scripts/file-reader/style.css',root),new URL('team-reader.css',output))
await copyFile(new URL('src/website-parity.css', root), new URL('website-parity.css', output))
await copyFile(new URL('src/app-atmosphere.css', root), new URL('app-atmosphere.css', output))
await writeFile(new URL('premium-surfaces.css',output),(await readFile(new URL('src/premium-surfaces.css',root),'utf8')).replace(/\r\n/g,'\n')+(android?'\n'+(await readFile(new URL('src/google-memberships.css',root),'utf8')).replace(/\r\n/g,'\n'):''))
if(schoolsDemo)await writeFile(new URL('premium-surfaces.css',output),await readFile(new URL('src/school-workspace.css',root),'utf8'),{flag:'a'})
// Keep the shared navigation and interaction styles in the offline bundle.
const shellCss=await readFile(new URL('src/native-shell.css',root),'utf8')
await writeFile(new URL('premium-surfaces.css',output),'\n'+shellCss.replace(/\r\n/g,'\n'),{flag:'a'})
// The roster reader uses a shadow root, so include the same lineup styles in both sheets.
const lineupCss='\n'+(await readFile(new URL('src/season-lineup.css',root),'utf8')).replace(/\r\n/g,'\n')
for(const file of ['team-reader.css','premium-surfaces.css'])await writeFile(new URL(file,output),lineupCss,{flag:'a'})
const theme=new URL('premium-surfaces.css',output)
const sourceCss=await readFile(theme,'utf8')
const compactTheme=await transform(compact?compactPalette(sourceCss):sourceCss,{loader:'css',minifyWhitespace:true,legalComments:'inline'})
if(compactTheme.warnings.length)throw Error(compactTheme.warnings[0].text)
// Offline entry size is deterministic, unlike a CI runner's wall time.
// Leave room for small features but catch a return to the expanded 488 payload.
if(fullApp&&!android&&distribution==='internal'){
 for(const [file,data,budget] of [['app.js',entry,5_100_000],['premium-surfaces.css',compactTheme.code,1_015_000]]){
  const bytes=Buffer.byteLength(data)
  if(bytes>budget)throw Error(`${file} is ${bytes} bytes. Check duplicated templates and startup assets before raising the ${budget} byte limit.`)
 }
}
await writeFile(theme,compactTheme.code)
await copyFile(new URL('generated/website-ui.css', root), new URL('website-ui.css', output))
// Pack only local launch sheets. Keep the original cascade and relative URLs.
if(compact){
  for(const file of ['style.css','website-ui.css','website-parity.css','app-atmosphere.css']){
    const path=new URL(file,output)
    const result=await transform(await readFile(path,'utf8'),{loader:'css',minifyWhitespace:true,legalComments:'inline'})
    if(result.warnings.length) throw Error(file+' '+result.warnings[0].text)
    await writeFile(path,result.code)
  }
}
await mkdir(new URL('brand/tennis/',output),{recursive:true})
// Invitations are shipped inside the app. No preview server or remote image requests.
const invitationCards=JSON.parse(await readFile(new URL('../../lib/invitation-cards.json',import.meta.url),'utf8'))
await mkdir(new URL('brand/social/invites/',output),{recursive:true})
for(const kind of Object.keys(invitationCards)){
 if(!/^[a-z]+$/.test(kind))throw Error('Invalid invitation artwork key')
 const asset='brand/social/invites/'+kind+'-v1.jpg'
 await copyFile(new URL('../../public/'+asset,import.meta.url),new URL(asset,output))
}
const scenes={lineup:2,match:1,results:1,practice:3,bench:2,squad:1,timing:1,daybreak:1,pennants:2,playerkit:1,honors:2,standings:2,lab:3,coach:4,training:4,chats:2,leagues:4,tournaments:4,captain:4,empty:1}
for(const [art,version] of Object.entries(scenes)){
 const asset='brand/tennis/'+art+'-v'+version+'.webp'
 for(let old=1;old<version;old++)await rm(new URL('brand/tennis/'+art+'-v'+old+'.webp',output),{force:true})
 await copyFile(new URL('../../public/'+asset,import.meta.url),new URL(asset,output))
}
await mkdir(new URL('brand/courts/',output),{recursive:true})
await mkdir(new URL('brand/icons/',output),{recursive:true})
await mkdir(new URL('brand/web/',output),{recursive:true})
await rm(new URL('brand/approved/TiQ_White_Transparent_Refined.png',output),{force:true})
await copyFile(new URL('../../public/brand/web/home-watermark.png',import.meta.url),new URL('brand/web/home-watermark.png',output))
await copyFile(new URL('../../public/brand/icons/app-icon-1024.png',import.meta.url),new URL('brand/icons/app-icon-1024.png',output))
await copyFile(new URL('../../public/brand/web/header-logo-transparent.png',import.meta.url),new URL('brand/web/header-logo-transparent.png',output))
await copyFile(new URL('../../public/brand/courts/tiq-native-ace-deuce-refined-20261031-v3.png',import.meta.url),new URL('brand/courts/tiq-native-ace-deuce-refined-20261031-v3.png',output))
await copyFile(new URL('../../public/brand/courts/tiq-native-night-session.png',import.meta.url),new URL('brand/courts/tiq-native-night-session.png',output))
await rm(new URL('brand/courts/tiq-native-ace-deuce-generic-20261028-v2.png',output),{force:true})
// Retire the unused multi-ball mobile copy; the website's original stays in public/brand.
await rm(new URL('brand/social/og-background-v2.png',output),{force:true})
await mkdir(new URL('tiq/tokens/',output),{recursive:true})
await copyFile(new URL('../../public/brand/courts/tiq-court-approved-20261024-v2.png',import.meta.url),new URL('brand/courts/tiq-court-approved-20261024-v2.png',output))
await copyFile(new URL('../../public/tiq/tokens/tennis-ball-reference.png',import.meta.url),new URL('tiq/tokens/tennis-ball-reference.png',output))
await copyFile(new URL('../../public/brand/web/header-logo-transparent.png', import.meta.url), new URL('logo.png', output))
if (preview) {
  console.log('Built the local preview in '+fileURLToPath(output)+'. This preview has no native packaging target.')
} else {
  await writeFile(new URL('capacitor.config.json', root), JSON.stringify(capacitorConfig, null, 2) + '\n')
  console.log(fullApp?'Built the full-app first-party bundle for native packaging.':'Built bundled client. No development server URL. Run cap sync android before building the APK.')
}

// Retire superseded character drafts from the packaged app.
await rm(new URL('brand/courts/tiq-native-ace-deuce-righthanded-20261028-v1.png',output),{force:true})
await rm(new URL('brand/courts/tiq-right-handed-trophy-pose-20261028-v1.png',output),{force:true})
