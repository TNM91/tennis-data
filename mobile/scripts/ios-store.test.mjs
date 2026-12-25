import {cameraPrivacyPlist,cameraPurposeStrings} from './ios-camera.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { load } = require('js-yaml')

test('a 1.1 build checks its own release line and uses 1.0 build 272 only to identify the original tester group',()=>{
 const script=new URL('check-offline-testflight.mjs',import.meta.url)
 const mock=`
   import {generateKeyPairSync} from 'node:crypto'
   process.env.API_KEY=generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({type:'pkcs8',format:'pem'}).toString()
   process.env.API_KEY=Buffer.from(process.env.API_KEY).toString('base64')
   const builds=[]
   globalThis.fetch=async(url,options)=>{
    if(options.method)throw Error('Unexpected write')
    const reply=body=>Response.json(body)
    if(url.pathname==='/v1/apps')return reply({data:[{id:'app',attributes:{bundleId:'com.tenaceiq.app'}}]})
    if(url.pathname==='/v1/apps/app/betaGroups')return reply({data:[{id:'team',type:'betaGroups',attributes:{name:'T1',isInternalGroup:true}}]})
    if(url.pathname!=='/v1/builds')throw Error('Unexpected resource')
    const number=url.searchParams.get('filter[version]')
    builds.push(number)
    const build=version=>({id:'build-'+version,attributes:{version:number,processingState:'VALID',buildAudienceType:'INTERNAL_ONLY'},
     relationships:{preReleaseVersion:{data:{id:version}},buildBetaDetail:{data:{id:version}},betaGroups:{data:[{id:'team'}]}}})
    const versions=number==='272'?['1.0']:['1.0','1.1']
    return reply({data:versions.map(build),included:versions.flatMap(version=>[
     {type:'preReleaseVersions',id:version,attributes:{platform:'IOS',version}},
     {type:'buildBetaDetails',id:version,attributes:{internalBuildState:version==='1.1'?'IN_BETA_TESTING':'FAILED'}}
    ])})
   }
   await import(${JSON.stringify(script.href)})
   if(builds.join(',')!=='272,999')throw Error('Unexpected build lookup')
 `
 const result=spawnSync(process.execPath,['--input-type=module','-e',mock],{timeout:5000,encoding:'utf8',
   env:{...process.env,TIQ_IOS_VERSION:'1.1',TIQ_IOS_PROFILE:'first-party-full',TIQ_CHECK_BUILD_NUMBER:'999',
    TIQ_TESTFLIGHT_GROUP_ID:'',TIQ_ASSIGN_PREVIOUS_GROUP:'false',API_KEY_ID:'test',API_ISSUER:'test'}})
 assert.equal(result.status,0,result.stderr)
 const build=JSON.parse(result.stdout.trim().split('\n').at(-1))
 assert.equal(build.version,'1.1')
 assert.equal(build.installable,true)
})

test('full builds require installed family, match rating and private progress services that reject signed-out access',()=>{
 const script=new URL('check-first-party-api.mjs',import.meta.url)
 for(const [path,method,status,ok] of [
   ['/api/mobile/family','GET',401,false],
   ['/api/mobile/family','GET',404,false],
   ['/api/mobile/family','POST',405,false],
   ['/api/mobile/first-party/tiq-performance','GET',404,false],
   ['/api/mobile/first-party/tiq-progress','GET',404,false],
   ['/api/mobile/first-party/tiq-progress','POST',405,false],
   ['/api/mobile/first-party/tiq-progress','GET',401,true],
 ]){
  const mock=`
   globalThis.fetch=async (url,init)=>{
    if(url.pathname==='${path}'&&init.method==='${method}')return Response.json({ok:${ok}},{status:${status}})
    const ok=url.pathname.endsWith('/competitions')
    return Response.json({ok,scope:'first-party',releaseScope:'first-party'},{status:ok?200:401})
   }
   await import(${JSON.stringify(script.href)})
  `
  const r=spawnSync(process.execPath,['--input-type=module','-e',mock],{encoding:'utf8'})
  const valid=status===401&&!ok
  assert.equal(r.status,valid?0:1,method+' '+path+' '+r.stderr)
  if(!valid)assert.ok(r.stderr.includes(path.split('/').at(-1)+' returned '+(status===401?'an unexpected signed-out response':'HTTP '+status)),r.stderr)
 }
})

test('store preparation updates generated app identity and rejects unsafe input', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tiq-store-'))
  try {
    await mkdir(join(root, 'scripts'))
    await mkdir(join(root, 'ios/App/App.xcodeproj'), {recursive:true})
    await mkdir(join(root, 'ios/App/App'), {recursive:true})
    await copyFile(new URL('prepare-ios-store.mjs', import.meta.url), join(root, 'scripts/prepare-ios-store.mjs'))
    await copyFile(new URL('ios-push.mjs', import.meta.url), join(root, 'scripts/ios-push.mjs'))
    await copyFile(new URL('first-party-bundle.mjs', import.meta.url), join(root, 'scripts/first-party-bundle.mjs'))
    const config = {appId:'com.tenaceiq.prototype', webDir:'bundled', loggingBehavior:'none'}
    const configPath = join(root, 'ios/App/App/capacitor.config.json')
    await writeFile(configPath, JSON.stringify(config))
    const project = 'CODE_SIGN_STYLE = Automatic; PRODUCT_BUNDLE_IDENTIFIER = com.tenaceiq.prototype; CURRENT_PROJECT_VERSION = 1; MARKETING_VERSION = 1.0; IPHONEOS_DEPLOYMENT_TARGET = 15.0;\n'.repeat(2)
    await writeFile(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), project)
    await writeFile(join(root, 'ios/App/App/Info.plist'), '<key>CFBundleDisplayName</key><string>TenAceIQ Prototype</string>')
    const run = (number, distribution = 'internal', version='1.0', profile='standard') => spawnSync(process.execPath, [join(root,'scripts/prepare-ios-store.mjs')], {
      env:{...process.env, TIQ_BUILD_NUMBER:number,TIQ_IOS_DISTRIBUTION:distribution,TIQ_IOS_VERSION:version,TIQ_IOS_PROFILE:profile}, encoding:'utf8'})
    assert.notEqual(run('1; echo unsafe').status, 0)
    assert.deepEqual(JSON.parse(await readFile(configPath, 'utf8')), config)
    await writeFile(configPath, JSON.stringify({...config, server:{url:'http://localhost'}}))
    assert.notEqual(run('12').status, 0)
    await writeFile(configPath, JSON.stringify(config))
    assert.notEqual(run('12', 'invalid').status, 0)
    assert.notEqual(run('12','app-store','1.1').status,0)
    assert.notEqual(run('12','app-store','1.2','first-party-full').status,0)
    const result = run('12')
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(await readFile(configPath,'utf8')).appId, 'com.tenaceiq.app')
    assert.equal((await readFile(join(root,'ios/App/App.xcodeproj/project.pbxproj'),'utf8')).includes('CURRENT_PROJECT_VERSION = 12;'), true)
    const storeProject=await readFile(join(root,'ios/App/App.xcodeproj/project.pbxproj'),'utf8')
    assert.equal((storeProject.match(/MARKETING_VERSION = 1\.0;/g)||[]).length,2)
    assert.equal((storeProject.match(/IPHONEOS_DEPLOYMENT_TARGET = 16\.0;/g)||[]).length,2)
    assert.equal((storeProject.match(/PROVISIONING_PROFILE_SPECIFIER = \"\$\(TIQ_APP_PROFILE\)\";/g) || []).length,2)
    assert.equal((storeProject.match(/DEVELOPMENT_TEAM = \"\$\(TIQ_APP_TEAM\)\";/g) || []).length,2)
    assert.match(await readFile(join(root, 'ios/App/App/Info.plist'),'utf8'), /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/)
    assert.match(await readFile(join(root,'ios/App/App/Info.plist'),'utf8'), /<key>TiqApplePurchaseChannel<\/key>\s*<string>TestFlightInternalSandbox<\/string>/)
    assert.match(await readFile(join(root,'ios/App/App/Push.entitlements'),'utf8'), /<string>production<\/string>/)
    assert.notEqual(run('13').status, 0, 'Refuse reusing a modified store project')
    await writeFile(configPath, JSON.stringify(config))
    await writeFile(join(root,'ios/App/App.xcodeproj/project.pbxproj'), project)
    await writeFile(join(root,'ios/App/App/Info.plist'), '<key>CFBundleDisplayName</key><string>TenAceIQ Prototype</string>')
    const release = run('13', 'app-store','1.1','first-party-full')
    assert.equal(release.status, 0, release.stderr)
    const update=await readFile(join(root,'ios/App/App.xcodeproj/project.pbxproj'),'utf8')
    assert.equal((update.match(/MARKETING_VERSION = 1\.1;/g)||[]).length,2)
    assert.equal((update.match(/CURRENT_PROJECT_VERSION = 13;/g)||[]).length,2)
    assert.match(await readFile(join(root,'ios/App/App/Info.plist'),'utf8'), /<key>TiqApplePurchaseChannel<\/key>\s*<string>AppStore<\/string>/)
  } finally { await rm(root, {recursive:true, force:true}) }
})

test('offline store preparation preserves the first-party scope and forbids public distribution', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tiq-offline-store-'))
  try {
    const app = join(root, 'ios-first-party/App')
    await mkdir(join(app, 'App.xcodeproj'), {recursive:true})
    await mkdir(join(app, 'App'))
    await mkdir(join(root, 'scripts'))
    for(const file of ['prepare-ios-store.mjs','ios-push.mjs','first-party-bundle.mjs']){
      await copyFile(new URL(file,import.meta.url),join(root,'scripts',file))
    }
    const config = {appId:'com.tenaceiq.prototype',appName:'TenAceIQ Prototype',webDir:'bundled-first-party',
                    loggingBehavior:'none',ios:{path:'ios-first-party',includePlugins:[]},packageClassList:[]}
    const projectPath = join(app,'App.xcodeproj/project.pbxproj')
    const configPath = join(app,'App/capacitor.config.json')
    const infoPath = join(app,'App/Info.plist')
    const project = 'CODE_SIGN_STYLE = Automatic; PRODUCT_BUNDLE_IDENTIFIER = com.tenaceiq.prototype; CURRENT_PROJECT_VERSION = 1; MARKETING_VERSION = 1.0;\n'.repeat(2)
    await writeFile(projectPath,project)
    await writeFile(infoPath,'<key>CFBundleDisplayName</key><string>TenAceIQ Prototype</string>')
    const run = (distribution,version='1.0') => spawnSync(process.execPath,[join(root,'scripts/prepare-ios-store.mjs'),'--first-party'],{
      env:{...process.env,TIQ_BUILD_NUMBER:'255',TIQ_IOS_PROFILE:'first-party',TIQ_IOS_VERSION:version,TIQ_IOS_DISTRIBUTION:distribution},encoding:'utf8',
    })
    await writeFile(configPath,JSON.stringify({...config,packageClassList:['CAPCameraPlugin']}))
    assert.notEqual(run('internal').status,0)
    await writeFile(configPath,JSON.stringify(config))
    assert.notEqual(run('app-store').status,0)
    assert.notEqual(run('internal','1.1').status,0)
    assert.equal(await readFile(projectPath,'utf8'),project)
    const result = run('internal')
    assert.equal(result.status,0,result.stderr)
    const info = await readFile(infoPath,'utf8')
    assert.match(info,/<key>CFBundleDisplayName<\/key>\s*<string>TenAceIQ<\/string>/)
    assert.doesNotMatch(info,/TiqApplePurchaseChannel|UsageDescription/)
    assert.doesNotMatch(await readFile(projectPath,'utf8'),/CODE_SIGN_ENTITLEMENTS|SystemCapabilities/)
    assert.deepEqual(JSON.parse(await readFile(configPath,'utf8')),{...config,appId:'com.tenaceiq.app',appName:'TenAceIQ'})
    await assert.rejects(readFile(join(app,'App/Push.entitlements')), {code:'ENOENT'})
  }finally{
    await rm(root,{recursive:true,force:true})
  }
})

test('signed workflow restricts secret use and defaults to no upload', async () => {
  const workflow = load(await readFile(new URL('../../.github/workflows/mobile-ios-signed.yml',import.meta.url),'utf8'))
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch'])
  assert.equal(workflow.on.workflow_dispatch.inputs.upload.default, false)
  assert.equal(workflow.on.workflow_dispatch.inputs.app_version.default,'1.0')
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.app_version.options,['1.0','1.1'])
  assert.equal(workflow.jobs.signed.env.TIQ_IOS_VERSION,'${{ inputs.app_version }}')
  assert.equal(workflow.on.workflow_dispatch.inputs.distribution.default, 'internal')
  assert.equal(workflow.on.workflow_dispatch.inputs.profile.default, 'standard')
  assert.equal(workflow.jobs.signed.environment, 'apple-testflight')
  assert.match(workflow.jobs.signed.if, /github\.repository == 'TNM91\/tennis-data'/)
  assert.match(workflow.jobs.signed.if, /inputs\.distribution == 'app-store' && inputs\.upload/)
  assert.match(workflow.jobs.signed.if, /inputs\.profile == 'first-party' && github\.ref == 'refs\/heads\/codex\/ios-first-party-release' &&\s+inputs\.distribution == 'internal' && \(!inputs\.upload \|\| inputs\.build_number == '255'\)/)
  assert.deepEqual(workflow.permissions, {contents:'read'})
  assert.equal(workflow.concurrency['cancel-in-progress'], false)
  const steps = workflow.jobs.signed.steps
  assert.equal(steps.find(s=>s.uses?.startsWith('actions/checkout@')).with['persist-credentials'],false)
  const archive=steps.find(s=>s.name==='Archive and export signed IPA')
  assert.match(archive.run,/TIQ_APP_TEAM=\"\$TEAM\" TIQ_APP_PROFILE=\"\$UUID\" archive/)
  assert.doesNotMatch(archive.run,/\s(?:PROVISIONING_PROFILE_SPECIFIER|DEVELOPMENT_TEAM|CODE_SIGN_STYLE|CODE_SIGN_IDENTITY)=/)
  assert.match(archive.run,/validate-ios-distribution\.py/)
  assert.match(archive.run,/codesign --display --entitlements - --xml "\$APP"/)
  assert.match(archive.run,/mobile\/bundled-first-party --first-party/)
  assert.match(archive.run,/testFlightInternalTestingOnly/)
  const upload = steps.find(s=>s.name==='Upload to App Store Connect')
  assert.equal(upload.if,'inputs.upload')
  assert.match(upload.run, /--output-format json/)
  assert.match(upload.run, /validate-altool-upload\.py/)
  const artifact = steps.find(s=>s.name==='Save signed app only')
  assert.equal(artifact.with.path, '${{ runner.temp }}/tiq-export/App.ipa')
  assert.equal(artifact.if, "inputs.distribution == 'internal' && (inputs.profile != 'first-party' || !inputs.upload)")
  const assign = steps.find(s=>s.name==='Assign the uploaded TestFlight build and verify install access')
  assert.equal(assign.if,"inputs.upload && inputs.distribution == 'internal'")
  assert.ok(steps.indexOf(assign)>steps.indexOf(upload))
  assert.equal(assign.run,'node mobile/scripts/check-offline-testflight.mjs')
  assert.equal(assign.env.TIQ_ASSIGN_PREVIOUS_GROUP,'true')
  assert.equal(assign.env.TIQ_TESTFLIGHT_GROUP_ID,'${{ vars.TIQ_TESTFLIGHT_GROUP_ID }}')
  assert.ok(workflow.jobs.signed['timeout-minutes']>=30+assign['timeout-minutes'])
  assert.equal(steps.at(-1).if,'always()')
  assert.doesNotMatch(JSON.stringify(workflow), /-allowProvisioningUpdates|pull_request_target|ios-purchases-runtime-smoke/)
})

test('the offline TestFlight upload reuses the approved build 255 IPA',async()=>{
 const workflow = load(await readFile(new URL('../../.github/workflows/mobile-ios-signed.yml',import.meta.url),'utf8'))
 const job = workflow.jobs.signed
 assert.deepEqual(job.permissions,{contents:'read',actions:'read'})
 const steps = job.steps
 const retrieve = steps.find(step=>step.name==='Retrieve and verify approved offline IPA')
 const upload = steps.find(step=>step.name==='Upload to App Store Connect')
 assert.ok(steps.indexOf(retrieve)<steps.indexOf(upload))
 assert.equal(retrieve.if,"inputs.profile == 'first-party' && inputs.upload")
 assert.deepEqual(retrieve.env,{GH_TOKEN:'${{ github.token }}'})
 assert.match(retrieve.run,/SOURCE_RUN=42749137524/)
 assert.match(retrieve.run,/SOURCE_SHA=4bf00ab4b55935dd22b93e269cc39d66c8110583/)
 assert.match(retrieve.run,/IPA_SHA256=6da7e12cce8e4e07f28da181c0d2d76a1f5780a5e428d3a47b9de4214c5c2b08/)
 assert.match(retrieve.run,/test "\$SOURCE" = "\$SOURCE_SHA:success"/)
 assert.match(retrieve.run,/gh run download.*--name tenaceiq-ios-first-party-signed-255/)
 assert.match(retrieve.run,/shasum -a 256 -c -/)
 for(const name of ['Prepare bundled native app','Import signing material and validate profile','Archive and export signed IPA']){
  assert.equal(steps.find(step=>step.name===name).if,"inputs.profile != 'first-party' || !inputs.upload")
 }
})

test('the build 255 status check skips signing and upload',async()=>{
 const workflow = load(await readFile(new URL('../../.github/workflows/mobile-ios-signed.yml',import.meta.url),'utf8'))
 assert.equal(workflow.on.workflow_dispatch.inputs.check_testflight.default,false)
 assert.equal(workflow.on.workflow_dispatch.inputs.assign_previous_group.default,false)
 assert.match(workflow.jobs.signed.if,/!inputs\.check_testflight && !inputs\.assign_previous_group/)
 const job = workflow.jobs['check-offline-testflight']
 assert.equal(job.environment,'apple-testflight')
 assert.equal(job['timeout-minutes'],12)
 assert.match(job.if,/inputs\.check_testflight && !inputs\.upload/)
 assert.match(job.if,/inputs\.profile == 'first-party' && inputs\.build_number == '255'/)
 assert.deepEqual(job.steps.filter(step=>step.run).map(step=>step.run),['node mobile/scripts/check-offline-testflight.mjs'])
 assert.equal(job.steps.find(step=>step.run).env.TIQ_ASSIGN_PREVIOUS_GROUP,'${{ inputs.assign_previous_group }}')
 assert.equal(job.steps.find(step=>step.run).env.TIQ_IOS_VERSION,'${{ inputs.app_version }}')
})

test('the full-app first-party release validates the App Store export before uploading',async()=>{
 const workflow=load(await readFile(new URL('../../.github/workflows/mobile-ios-signed.yml',import.meta.url),'utf8'))
 assert.ok(workflow.on.workflow_dispatch.inputs.profile.options.includes('first-party-full'))
 const job=workflow.jobs.signed
 assert.match(job.if,/inputs\.profile == 'first-party-full' && github\.ref == 'refs\/heads\/codex\/ios-first-party-release' &&\s+\(inputs\.distribution == 'internal' \|\| inputs\.distribution == 'app-store'\)/)
 const steps=job.steps
 const preflight=steps.find(step=>step.name==='Check full-app release inputs')
 const prepare=steps.find(step=>step.name==='Prepare bundled native app')
 const archive=steps.find(step=>step.name==='Archive and export signed IPA')
 const artifact=steps.find(step=>step.name==='Save validated first-party App Store IPA')
 const upload=steps.find(step=>step.name==='Upload to App Store Connect')
 assert.ok(steps.indexOf(preflight)<steps.indexOf(prepare))
 assert.ok(steps.indexOf(archive)<steps.indexOf(artifact))
 assert.ok(steps.indexOf(artifact)<steps.indexOf(upload))
 assert.equal(artifact.if,"inputs.profile == 'first-party-full' && inputs.distribution == 'app-store'")
 assert.equal(artifact.with.path,'${{ runner.temp }}/tiq-export/App.ipa')
 assert.match(preflight.run,/TIQ_BUILD_NUMBER > 255/)
 assert.match(preflight.run,/test "\$TIQ_UPLOAD" = true \|\| test "\$TIQ_IOS_DISTRIBUTION" = app-store/)
 assert.match(preflight.run,/node mobile\/scripts\/check-first-party-api\.mjs/)
 assert.match(prepare.run,/build:bundled --prefix mobile -- --first-party-full/)
 assert.match(prepare.run,/check:ios --prefix mobile -- --first-party-full/)
 assert.match(archive.run,/mobile\/bundled --first-party-full/)
 assert.match(archive.run,/shasum -a 256 "\$IPA" "\$APP\/public\/app.js" "\$APP\/public\/release-scope.json"/)
})

test('camera purposes are top-level plist values even with nested scene dictionaries',()=>{
 const nested='<?xml version="1.0"?><plist version="1.0"><dict><key>UIApplicationSceneManifest</key><dict><key>Scene</key><array><dict><key>Name</key><string>Main</string></dict></array></dict></dict></plist>'
 const previous=nested.replace('</dict>',Object.entries(cameraPurposeStrings).map(([key,value])=>'<key>'+key+'</key><string>'+value+'</string>').join('')+'</dict>')
 for(const source of [nested,previous]){
  const result=cameraPrivacyPlist(source)
  assert.equal(cameraPrivacyPlist(result),result)
  const parsed=spawnSync(process.platform==='win32'?'python':'python3',['-c','import plistlib,sys,json; print(json.dumps(plistlib.loads(sys.stdin.buffer.read())))'],{input:result,encoding:'utf8'})
  assert.equal(parsed.status,0,parsed.stderr)
  const root=JSON.parse(parsed.stdout)
  for(const [key,value] of Object.entries(cameraPurposeStrings)){assert.equal(root[key],value);assert.equal(root.UIApplicationSceneManifest.Scene[0][key],undefined)}
 }
 assert.throws(()=>cameraPrivacyPlist('<plist><string>Unexpected</string></plist>'))
})

test('camera purposes migrate the known team-only copy without replacing custom permission copy',()=>{
 const old='<plist><dict><key>NSCameraUsageDescription</key><string>Take a photo to share with your tennis team.</string><key>NSPhotoLibraryUsageDescription</key><string>Choose a photo to share with your tennis team.</string></dict></plist>'
 const migrated=cameraPrivacyPlist(old)
 assert.ok(migrated.includes('scorecard photo'))
 assert.throws(()=>cameraPrivacyPlist(old.replace('Take a photo to share with your tennis team.','Custom camera purpose')),/Review custom/)
})
