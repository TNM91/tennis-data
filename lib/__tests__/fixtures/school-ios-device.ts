import {execFileSync} from 'node:child_process'
import {readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {expect} from 'vitest'
import {serviceRoutes,withTestIssuer} from './school-ios-https'
import {local,serveFamilyGateway} from './school-test-https'

const id='com.tenaceiq.familyrehearsal'
type Login={email:string;password:string}
type Device={name:string;deviceTypeIdentifier:string}
const execute=(binary:string,...args:string[])=>execFileSync(binary,args,{
 encoding:'utf8',timeout:90000,stdio:['ignore','pipe','pipe'],
}).trim()
const sim=(...args:string[])=>execute('/usr/bin/xcrun','simctl',...args)

// Operator-driven. Only a freshly created simulator may receive the temporary
// issuer. Never address "booted", a caller-supplied device or the host Keychain.
export async function runSchoolSimulator(folder:string,send:typeof fetch,teen:Login,child:Login,
 approve:()=>Promise<()=>Promise<void>>){
 if(process.platform!=='darwin'||process.env.CI)throw Error('Use a local Mac desktop for the guided simulator')
 const app=resolve(folder,'../../../DerivedData/Build/Products/Debug-iphonesimulator/App.app')
 const plist=(field:string)=>execute('/usr/bin/plutil','-extract',field,'raw','-o','-',join(app,'Info.plist'))
 if(plist('CFBundleIdentifier')!==id||plist('DTPlatformName')!=='iphonesimulator')throw Error('Unexpected simulator target')
 for(const file of ['app.js','index.html']){
  const built=await readFile(join(app,'public',file),'utf8')
  if(!built.includes(local)||built!==await readFile(join(folder,file),'utf8'))throw Error('Rebuild the isolated simulator project')
 }
 const sdk=execute('/usr/bin/xcrun','--sdk','iphonesimulator','--show-sdk-version')
 const runtime='com.apple.CoreSimulator.SimRuntime.iOS-'+sdk.replaceAll('.','-')
 const devices:Device[]=JSON.parse(sim('list','devices','available','--json')).devices[runtime]??[]
 const type=devices.find(d=>d.name.startsWith('iPhone'))?.deviceTypeIdentifier
 if(!type)throw Error('No iPhone runtime matching the selected Xcode')
 const device=sim('create','TiQ temporary family test',type,runtime)
 if(!/^[a-f0-9-]{36}$/i.test(device))throw Error('Missing disposable simulator identifier')
 try{
  sim('boot',device)
  sim('bootstatus',device,'-b')
  await withTestIssuer(async dir=>{
   sim('keychain',device,'add-root-cert',join(dir,'issuer.pem'))
   sim('install',device,app)
   const route=serviceRoutes(send)
   let teenLogin=false,childLogin=false,accepted=false,linked=false,offline=false,interrupted=false
   let recovered=false,restricted=false,logouts=0,passwords=0
   const deadline=Date.now()+240000
   async function until(ready:()=>boolean){
    while(!ready()){
     if(Date.now()>deadline)throw Error('Guided iOS rehearsal timed out')
     await wait(300)
    }
   }
   const guide=join(dir,'local-test.txt')
   await writeFile(guide,[teen,child].map(p=>p.email+'\n'+p.password).join('\n\n'),{mode:0o600,flag:'wx'})
   await serveFamilyGateway(dir,'capacitor://localhost',async packet=>{
    const url=new URL(packet.url)
    if(offline&&url.pathname==='/api/mobile/family'){
     interrupted=true
     return {status:503,text:'{"ok":false}'}
    }
    const response=await route(packet)
    if(response.status>=200&&response.status<300){
     const body=packet.body?JSON.parse(packet.body):{}
     if(url.searchParams.get('grant_type')==='password'){
      passwords++
      if(!logouts&&body.email===teen.email)teenLogin=true
      if(logouts===1&&body.email===child.email)childLogin=true
     }else if(url.pathname==='/auth/v1/logout')logouts++
     else if(url.pathname==='/api/mobile/family'){
      const result=JSON.parse(response.text)
      if(teenLogin&&body.action==='approve')accepted=true
      if(accepted&&body.action==='school'&&result.board)linked=true
      if(interrupted&&!logouts&&body.action==='screen'&&result.band==='teen'&&result.links?.length===0)recovered=true
      if(childLogin&&body.action==='screen'&&result.band==='under13')restricted=true
     }
    }
    return response
   },async()=>{
    execute('/usr/bin/open','-a','Simulator','--args','-CurrentDeviceUDID',device)
    sim('launch',device,id)
    console.info('Use only TiQ Local Test. Temporary fictional accounts are in',guide)
    console.info('Sign in as the teen. Open Family links and approve the guardian.')
    await until(()=>accepted)
    const unlink=await approve()
    console.info('Guardian confirmed. Refresh links and open the dashboard.')
    await until(()=>linked)
    await wait(2000)
    offline=true
    sim('terminate',device,id)
    sim('launch',device,id)
    await until(()=>interrupted)
    await unlink()
    offline=false
    console.info('Guardian unlinked. Check the offline screen, tap Try again, then verify private drills and log out.')
    await until(()=>recovered&&logouts===1)
    console.info('Sign in as the child. Check that only account help and safety are available. Log out.')
    await until(()=>restricted&&logouts===2)
    expect(passwords).toBe(2)
    console.info('Native service sequence passed. Confirm the visual checks independently.')
   })
  })
 }finally{
  try{sim('shutdown',device)}finally{sim('delete',device)}
 }
}
