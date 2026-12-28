// Unsigned simulator copies only. No member data, network, push or signing material.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cp,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const swift=String.raw`
        #if DEBUG && targetEnvironment(simulator)
        if CommandLine.arguments.contains("--tiq-family-upgrade") {
            Task { @MainActor [weak self] in
                let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("family-result.txt")
                for _ in 0..<300 {
                    try? await Task.sleep(nanoseconds: 200_000_000)
                    guard let view = self?.webView, !view.isLoading else { continue }
                    if let value = try? await view.evaluateJavaScript("window.familyResult || ''") as? String,
                       !value.isEmpty {
                        try? Data(value.utf8).write(to: url, options: .atomic)
                        break
                    }
                }
            }
        }
        #endif
`

export function instrument(source){
 const marker='override func capacitorDidLoad() {'
 assert.equal(source.split(marker).length,2)
 assert.ok(!source.includes('family-result.txt'))
 return source.replace(marker,marker+swift)
}

// Only Auth and family transport are simulated. Keep the installed app's
// SecureStorage implementation intact across process death and replacement.
function driver(phase,requireNative){
 const platform=window.Capacitor,store=platform?.isPluginAvailable?.('SecureStorage')
 if(requireNative&&(!platform?.isNativePlatform?.()||!store)){window.familyResult='missing-secure-storage';return}
 const id='11111111-1111-4111-8111-111111111111',link='22222222-2222-4222-8222-222222222222'
 const user={id,email:'athlete@example.test',role:'authenticated',user_metadata:{},app_metadata:{}}
 const expires=Math.floor(Date.now()/1000)+3600
 const part=value=>btoa(JSON.stringify(value)).replaceAll('=','').replaceAll('+','-').replaceAll('/','_')
 const access_token=part({alg:'HS256',typ:'JWT'})+'.'+part({sub:id,exp:expires,role:'authenticated'})+'.dGVzdA'
 let unavailable=phase==='restored',reads=0,starts=0,ends=0,wrong=false
 let saves=0,loads=0,failure=''
 const check=(value,reason)=>{if(!value)throw Error(reason)}
 window.fetch=async(input,options)=>{
  const req=new Request(input,options),url=new URL(req.url)
  const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
  if(url.origin==='https://family.invalid'){
   if(url.pathname==='/auth/v1/token'&&phase==='prior'&&url.searchParams.get('grant_type')==='password'){
    starts++
    return json({access_token,refresh_token:'fictional-session',expires_in:3600,expires_at:expires,token_type:'bearer',user})
   }
   if(url.pathname==='/auth/v1/user')return json(user)
   if(url.pathname==='/auth/v1/logout'){ends++;return new Response(null,{status:204})}
  }
  wrong=true
  throw Error('unexpected-fetch')
 }
 const family=options=>{
  if(options.url!=='https://tennis.invalid/api/mobile/family'||!options.headers?.Authorization?.startsWith('Bearer ')){
   wrong=true;throw Error('unexpected-request')
  }
  reads++
  if(unavailable)throw Error('offline')
  const links=phase==='prior'?[{id:link,role:'athlete',status:'linked',school:'Practice School',athlete:'A',guardian:'G',
   expires:new Date(Date.now()+86400000).toISOString()}]:[]
  return {status:200,headers:{},url:options.url,data:{ok:true,owner:id,band:'teen',offices:[],links}}
 }
 if(requireNative){
  const original=platform.nativePromise.bind(platform)
  platform.nativePromise=async(plugin,method,options)=>{
   if(plugin==='CapacitorHttp')return family(options)
   if(plugin!=='SecureStorage')return original(plugin,method,options)
   try{
    const result=await original(plugin,method,options)
    if(method==='internalGetItem')loads++
    if(method==='internalSetItem')saves++
    return result
   }catch(error){failure=/^internal(Get|Set|Remove)Item$/.test(method)?method:'storage';throw error}
  }
 }else{
  const auth=window.fetch
  window.fetch=async(input,options)=>{
   const request=new Request(input,options)
   if(!request.url.startsWith('https://tennis.invalid/api/'))return auth(input,options)
   const result=family({url:request.url,headers:{Authorization:request.headers.get('authorization')}})
   return new Response(JSON.stringify(result.data),{headers:{'Content-Type':'application/json'}})
  }
 }
 const visible=s=>Array.from(document.querySelectorAll(s)).find(el=>el.getClientRects().length)
 let stage='loading',leak=false
 const observe=()=>{
  if(visible('.app-navigation')||(phase!=='prior'&&visible('[data-family],.family-link,[data-school]')))leak=true
 }
 new MutationObserver(observe).observe(document,{attributes:true,childList:true,subtree:true})
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 async function wait(selector,name){
  stage=name
  for(let i=0;i<380;i++){const el=visible(selector);if(el&&!el.disabled)return el;await delay(50)}
  throw Error(name)
 }
 async function run(){
  if(phase==='prior'){
   ;(await wait('#welcome-signin','welcome')).click()
   const email=await wait('input[name=email]','email')
   email.value=user.email
   document.querySelector('input[name=password]').value='fictional-local-only'
   email.form.requestSubmit()
   await wait('[data-family]','linked-teen')
   check(starts===1&&reads>0,'prior-session')
  }else if(phase==='restored'){
   const retry=await wait('[data-retry]','offline-after-upgrade')
   check(reads>0&&!visible('[data-progress]'),'offline-privacy')
   unavailable=false
   retry.click()
   await wait('[data-progress]','private-drills')
   await wait('[data-safety]','safety')
   await wait('[data-settings]','account')
   check(reads>=2&&!starts,'restored-session')
   ;(await wait('[data-logout]','logout')).click()
   await wait('#welcome-signin','logout-completed')
   check(ends===1,'logout-request')
  }else{
   await wait('#welcome-signin','signed-out')
   check(!reads&&!starts&&!visible('.family-home'),'signed-out-reopen')
  }
  await delay(200)
  if(requireNative)check(!Object.keys(localStorage).some(k=>k.includes('auth-token')),'plaintext-session')
  check(!wrong&&!leak,'unexpected-api-or-visibility')
  window.familyResult=phase
 }
 run().catch(e=>{
  const screen=visible('[data-retry]')?'offline':visible('[data-progress]')?'private':visible('input[name=password]')?'signin':'other'
  window.familyResult=['failed',stage,e.message===stage?'timeout':'assertion',screen,starts,reads,ends,loads,saves,+wrong,+leak,failure].join('-')
 })
}

export async function installFixture(folder,phase,native=true){
 assert.ok(['prior','restored','signed-out'].includes(phase))
 const index=join(folder,'index.html'),app=join(folder,'app.js')
 const html=await readFile(index,'utf8'),js=await readFile(app,'utf8')
 const auth=html.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
 assert.ok(auth&&js.includes(auth)&&js.includes('data-apple-restore'))
 if(phase!=='prior')assert.ok(js.includes('Practice records hidden'))
 const rewrite=source=>source.replaceAll(auth,'https://family.invalid').replaceAll('https://www.tenaceiq.com','https://tennis.invalid')
  .replaceAll('https://tenaceiq.com','https://tennis.invalid').replace(/sb_publishable_[\w-]+/g,'sb_publishable_local')
 const marker='<script type="module" src="./app.js">'
 assert.ok(html.includes(marker))
 await writeFile(app,rewrite(js))
 await writeFile(index,rewrite(html).replace(marker,'<script src="./family-fixture.js"></script>'+marker))
 await writeFile(join(folder,'family-fixture.js'),'('+driver.toString()+')('+JSON.stringify(phase)+','+native+')')
}

async function verify(){
 const device=process.env.TIQ_SIMULATOR_UDID
 assert.ok(process.platform==='darwin'&&process.env.GITHUB_ACTIONS==='true'&&/^[\da-f-]{36}$/i.test(device??''))
 const app='com.tenaceiq.prototype'
 const sim=(op,...args)=>execFileSync('xcrun',['simctl',op,device,...args],{encoding:'utf8',timeout:op==='install'?110000:60000}).trim()
 const path=await mkdtemp(join(tmpdir(),'tiq-family-run-')),copy=join(path,'App.app')
 try{
  execFileSync('ditto',['mobile/ios-build/Build/Products/Debug-iphonesimulator/App.app',copy])
  const plist=join(copy,'Info.plist')
  const read=key=>execFileSync('plutil',['-extract',key,'raw','-o','-',plist],{encoding:'utf8'}).trim()
  assert.equal(read('CFBundleIdentifier'),app)
  assert.equal(read('DTPlatformName'),'iphonesimulator')
  // The unsigned StoreKit smoke target has no application identifier for Keychain.
  // Use a throwaway ad-hoc simulator copy, never a device signing identity or app group.
  const entitlements=join(path,'family-simulator.plist')
  const identity='TIQSIM4800.'+app
  await writeFile(entitlements,'<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>'+
   '<key>application-identifier</key><string>'+identity+'</string>'+
   '<key>get-task-allow</key><true/></dict></plist>')
  // Start clean after the unsigned StoreKit probe. Keep the container across upgrades.
  sim('uninstall',app)
  for(const phase of ['prior','restored','signed-out']){
   console.log('Installing simulator phase',phase)
   const folder=join(copy,'public')
   const source=phase==='prior'?'tiq-previous/mobile/bundled':'mobile/bundled'
   await cp(source,folder,{recursive:true})
   await installFixture(folder,phase)
   execFileSync('codesign',['--force','--sign','-','--timestamp=none','--generate-entitlement-der','--entitlements',entitlements,copy],{timeout:30000})
   execFileSync('codesign',['--verify',copy],{timeout:30000})
   sim('install',copy)
   const report=join(sim('get_app_container',app,'data'),'Documents','family-result.txt')
   await rm(report,{force:true})
   // simctl parses launch options before the device identifier.
   try {
    sim('launch',app,'--tiq-family-upgrade')
   }catch(e){
    // LaunchServices can briefly have no process handle after a fresh installation.
    if(!String(e.stderr).includes('did not return a process handle'))throw e
    await pause(4000)
    sim('launch',app,'--tiq-family-upgrade')
   }
   let value=''
   for(let i=0;i<55&&!value;i++){await pause(1000);value=await readFile(report,'utf8').catch(()=>'')}
   assert.equal(value,phase,'Simulator '+phase+' returned '+(value||'no report'))
   sim('terminate',app)
   console.log('iOS family upgrade passed',phase)
  }
 }catch(e){
  try{
   const log=sim('spawn','log','show','--style','compact','--last','2m','--predicate','eventMessage CONTAINS "com.tenaceiq.prototype" OR process == "App"')
   console.error(log.split('\n').filter(line=>/denied|launch|failed|exception|termination|crash|error|keychain/i.test(line)&&!/token|password|cookie|bearer/i.test(line)).slice(-25).map(line=>line.slice(0,240)).join('\n'))
  }catch{}
  throw e
 }finally{await rm(path,{recursive:true,force:true})}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,file]=process.argv.slice(2)
 if(mode==='--prepare')await writeFile(file,instrument(await readFile(file,'utf8')))
 else if(mode==='--verify')await verify()
 else throw Error('Use --prepare or --verify')
}
