// Run only after the standard internal iOS checks. Keep this temporary local
// project beside ios/ so Capacitor's relative Swift package paths still work.
import assert from 'node:assert/strict'
import {cp,mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'

const mobile=fileURLToPath(new URL('../',import.meta.url))
export const destination='https://127.0.0.1:38491'
export const bundleId='com.tenaceiq.familyrehearsal'
const live=/https?:\/\/(?:[a-z0-9.-]+\.)?(?:tenaceiq\.com|supabase\.co)\b|sb_publishable_(?!local\b)/i
const text=path=>readFile(path,'utf8')

export function localApp(js,html){
 const origin=html.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
 assert.ok(origin&&js.includes(origin)&&js.includes('https://www.tenaceiq.com/api/mobile/family'),'Unexpected API configuration')
 assert.ok(js.includes('data-apple-restore')&&!js.includes('data-google-restore')&&js.includes('Practice records hidden'),'Expected iOS family build')
 const keys=js.match(/sb_publishable_[A-Za-z0-9_-]+/g)??[]
 assert.equal(keys.length,1,'Expected exactly one public project key')
 const rewrite=s=>s.replaceAll(origin,destination).replaceAll(keys[0],'sb_publishable_local')
  .replaceAll('https://www.tenaceiq.com',destination).replaceAll('https://tenaceiq.com',destination)
 const script=rewrite(js),page=rewrite(html)
 assert.ok(!live.test(script)&&!live.test(page),'Unexpected service URL or key in simulator copy')
 assert.ok(page.includes("connect-src 'self' "+destination+';'),'Unexpected connection policy')
 return {script,page}
}

export function simulatorSettings(source){
 const id='PRODUCT_BUNDLE_IDENTIFIER = com.tenaceiq.prototype;'
 const push='CODE_SIGN_ENTITLEMENTS = App/Push.entitlements;'
 assert.equal(source.split(id).length,3,'Unexpected target identifiers')
 assert.equal(source.split(push).length,3,'Unexpected push settings')
 assert.ok(!/DEVELOPMENT_TEAM =|PROVISIONING_PROFILE|SUPPORTED_PLATFORMS =/.test(source),'Unexpected signing or platform configuration')
 return source.replaceAll(id,'PRODUCT_BUNDLE_IDENTIFIER = '+bundleId+';').replaceAll(push,'SUPPORTED_PLATFORMS = iphonesimulator;')
}

export async function prepareSimulator(){
 const base=join(mobile,'ios','App'),app=join(base,'App')
 const contents=async name=>text(join(app,'public',name))
 const js=await contents('app.js'),html=await contents('index.html')
 for(const [name,value] of [['app.js',js],['index.html',html]]){
  assert.ok(await text(join(mobile,'bundled',name))===value,'Rebuild and sync the current iOS assets first')
 }
 const {script,page}=localApp(js,html)
 const config=JSON.parse(await text(join(app,'capacitor.config.json')))
 assert.ok(config.appId==='com.tenaceiq.prototype'&&!config.server&&config.packageClassList.includes('SecureStorage'))
 const project=simulatorSettings(await text(join(base,'App.xcodeproj/project.pbxproj')))
 const plist=await text(join(app,'Info.plist'))
 assert.ok(plist.includes('<string>TenAceIQ Prototype</string>'))
 const dir=await mkdtemp(join(mobile,'.family-sim-'))
 try{
  const copy=join(dir,'App'),target=join(copy,'App')
  await cp(base,copy,{recursive:true,filter:async(file)=>{
   const name=file.split(/[\\/]/).pop()
   return !['Push.entitlements','xcuserdata','build','DerivedData'].includes(name)
  }})
  await writeFile(join(copy,'App.xcodeproj/project.pbxproj'),project)
  await writeFile(join(target,'Info.plist'),plist.replace('TenAceIQ Prototype','TiQ Local Test'))
  await writeFile(join(target,'capacitor.config.json'),JSON.stringify({...config,appId:bundleId,appName:'TiQ Local Test'}))
  const delegate=join(target,'AppDelegate.swift')
  await writeFile(delegate,'#if !targetEnvironment(simulator)\n#error("Local family test requires an iOS simulator")\n#endif\n'+await text(delegate))
  await writeFile(join(target,'public/app.js'),script)
  await writeFile(join(target,'public/index.html'),page)
  const files=await readdir(join(target,'public'),{recursive:true,withFileTypes:true})
  for(const file of files){
   assert.ok(!file.isSymbolicLink(),'Unexpected linked resource')
   if(file.isFile()&&/\.(?:js|html|css|json|mjs)$/i.test(file.name))
    assert.ok(!live.test(await text(join(file.parentPath,file.name))),'Unexpected live endpoint in '+file.name)
  }
  return dir
 }catch(error){await rm(dir,{recursive:true,force:true});throw error}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(await prepareSimulator())
