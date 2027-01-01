import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {watch,retryUnclaimed} from './ios-release.mjs'
import {loadRelease,measureRelease} from './ios-release-timing.mjs'

const {load}=createRequire(import.meta.url)('js-yaml')
const workflow=name=>load(readFileSync(new URL('../../.github/workflows/'+name+'.yml',import.meta.url),'utf8'))
const options={id:'900',ci:'800',sha:'a'.repeat(40),attempt:1,build:'494',retry:true}
const repo={full_name:'TNM91/tennis-data'}
const base={repository:repo,head_repository:repo,head_sha:options.sha,event:'workflow_dispatch',
 head_branch:'codex/ios-first-party-release',status:'completed',run_attempt:1}
const failure={...base,id:900,display_title:'Internal TestFlight 1.1 (494)',path:'.github/workflows/mobile-ios-signed.yml',conclusion:'failure'}
const unclaimed={id:99,name:'signed',run_id:900,run_attempt:1,labels:['xcode-27'],status:'completed',
 conclusion:'cancelled',runner_id:0,runner_name:'',steps:[]}
function fixture(){
 const run={...failure}
 const job={...unclaimed}
 const ci={...base,path:'.github/workflows/ci.yml',conclusion:'success'}
 const data={
  'actions/runs/900':run,
  'actions/runs/900/jobs?filter=all&per_page=100':{total_count:1,jobs:[job]},
  'check-runs/99/annotations':[{message:'The job was not acquired by Runner of type hosted even after multiple attempts'}],
  'actions/runs/800':ci,
  'actions/runs/800/jobs?filter=latest&per_page=100':{total_count:20,jobs:Array.from({length:20},()=>({conclusion:'success'}))},
  'actions/workflows/mobile-ios-signed.yml/runs?per_page=10':{workflow_runs:[run]},
  'git/ref/heads/codex/ios-first-party-release':{object:{sha:options.sha}},
 }
 const writes=[]
 const api=(path,method='GET')=>{
  if(method==='POST'){writes.push(path);return}
  assert.ok(Object.hasOwn(data,path),path)
  return data[path]
 }
 return {api,ci,job,run,data,writes}
}
test('only an internal full upload can carry the retry label, with no extra paid jobs',()=>{
 const signing=workflow('mobile-ios-signed')
 const title=signing['run-name']
 for(const condition of ["inputs.upload","inputs.distribution == 'internal'","inputs.profile == 'first-party-full'",
   "inputs.app_version == '1.1'",'!inputs.schools_beta','!inputs.check_testflight','!inputs.assign_previous_group',
   "format('Internal TestFlight 1.1 ({0})', inputs.build_number)"])assert.ok(title.includes(condition),condition)
 assert.equal(signing.jobs.signed['runs-on'],'xcode-27')
 assert.equal(signing.jobs.signed.environment,'apple-testflight')
 assert.deepEqual(Object.keys(signing.on),['workflow_dispatch'])
 for(const y of [workflow('ci'),signing])assert.equal(y.env.npm_config_prefer_offline,'true')
})
test('retry only the exact failed job, then wait through queue and approval for completion',async()=>{
 const f=fixture(),pauses=[],calls=[]
 const api=(path,method)=>{
  if(method==='POST')assert.deepEqual(calls,['494'])
  if(path==='actions/runs/900'&&f.writes.length){
   if(pauses.length===2)return f.run // GitHub has not advanced the attempt yet
   if(pauses.length===3)return {...f.run,run_attempt:2,status:'waiting',conclusion:null}
   return {...f.run,run_attempt:2,conclusion:'success'}
  }
  return f.api(path,method)
 }
 await watch(options,{api,sleep:n=>pauses.push(n),unused:b=>calls.push(b),log:()=>{}})
 assert.deepEqual(f.writes,['actions/jobs/99/rerun'])
 assert.deepEqual(pauses,[60000,60000,120000,120000])
})
test('the last permitted retry must use the most recent cancelled job ID',async()=>{
 const f=fixture()
 f.run.run_attempt=2
 const prior=f.data['actions/runs/900/jobs?filter=all&per_page=100']
 prior.total_count=2
 prior.jobs.unshift({...unclaimed,id:102,run_attempt:2})
 f.data['check-runs/102/annotations']=f.data['check-runs/99/annotations']
 await retryUnclaimed({...options,attempt:2},f.api,()=>{})
 assert.deepEqual(f.writes,['actions/jobs/102/rerun'])
 f.job.steps=[{name:'Upload to App Store Connect'}]
 await assert.rejects(retryUnclaimed({...options,attempt:2},f.api,()=>{}))
 assert.equal(f.writes.length,1)
})
test('unsafe or ambiguous situations cannot retry',async()=>{
 for(const modify of [
  f=>f.run.display_title='App Store 1.1 (494)',f=>f.run.head_branch='master',f=>f.run.run_attempt=2,
  f=>f.run.head_repository={full_name:'another/fork'},f=>f.ci.head_sha='b'.repeat(40),f=>f.ci.conclusion='failure',
  f=>f.job.steps=[{name:'setup',conclusion:'cancelled'}],f=>f.job.runner_id=23,
  f=>f.job.conclusion='failure',f=>f.job.labels=['macos-latest'],f=>f.job.runner_name='allocated',
  f=>f.job.steps=null,f=>f.data['check-runs/99/annotations']=[{message:'Manually cancelled'}],
  f=>f.data['git/ref/heads/codex/ios-first-party-release'].object.sha='b'.repeat(40),
  f=>f.data['actions/runs/900/jobs?filter=all&per_page=100'].total_count=101,
  f=>f.data['actions/runs/800/jobs?filter=latest&per_page=100'].jobs[7].conclusion='skipped',
  f=>f.data['actions/workflows/mobile-ios-signed.yml/runs?per_page=10'].workflow_runs.unshift({id:901}),
 ]){
  const f=fixture()
  modify(f)
  await assert.rejects(retryUnclaimed(options,f.api,()=>{}),String(modify))
  assert.deepEqual(f.writes,[])
 }
 for(const unused of [()=>{throw Error('Apple has a record')},f=>{f.run.status='in_progress'}]){
  const f=fixture()
  await assert.rejects(retryUnclaimed(options,f.api,()=>unused(f)))
  assert.deepEqual(f.writes,[])
 }
})
test('monitor cannot start another upload after an ambiguous response or exhausted budget',async()=>{
 for(const mode of ['readonly','budget','ambiguous']){
  const f=fixture()
  if(mode==='budget')f.run.run_attempt=3
  const api=(path,method)=>{
   const result=f.api(path,method)
   if(method==='POST')throw Error('unknown result')
   return result
  }
  await assert.rejects(watch({...options,retry:mode!=='readonly'},{api,unused:()=>{},log:()=>{},sleep:()=>{}}))
  assert.equal(f.writes.length,mode==='ambiguous'?1:0)
 }
})
test('ordinary polling survives two transient reads within its existing budget, with no write',async()=>{
 const f=fixture()
 let reads=0
 const sleeps=[]
 const transient=()=>Object.assign(Error('unavailable'),{stderr:'gh: Server Error (HTTP 502)'})
 const api=()=>{
  if(++reads===1)throw transient()
  if(reads===2)throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'})
  return {...f.run,conclusion:'success'}
 }
 await watch(options,{api,log:()=>{},sleep:n=>sleeps.push(n)})
 assert.deepEqual(sleeps,[120000,120000])
 assert.equal(reads,3)
 for(const [error,budget] of [[transient(),3],[Object.assign(Error('denied'),{stderr:'HTTP 403'}),1]]){
  reads=0
  await assert.rejects(watch(options,{api:()=>{reads++;throw error},log:()=>{},sleep:()=>{}}))
  assert.equal(reads,budget)
 }
})
test('the branch and most recent dispatch must still match after the Apple check',async()=>{
 for(const move of [
  f=>f.data['git/ref/heads/codex/ios-first-party-release'].object.sha='c'.repeat(40),
  f=>f.data['actions/workflows/mobile-ios-signed.yml/runs?per_page=10'].workflow_runs.unshift({id:901}),
 ]){
  const f=fixture()
  await assert.rejects(retryUnclaimed(options,f.api,()=>move(f)),/branch moved|Newer/)
  assert.deepEqual(f.writes,[])
 }
})
test('Apple preflight only uses GET, refusing partial history, any build or an upload in progress',()=>{
 const script=new URL('check-offline-testflight.mjs',import.meta.url)
 const js=`
  import {generateKeyPairSync} from 'node:crypto'
  process.env.API_KEY=Buffer.from(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'pem',type:'pkcs8'})).toString('base64')
  process.argv.push('--require-unused')
  const empty={data:[],meta:{paging:{total:0}}}
  globalThis.fetch=async(url,init)=>{
   if(new Request(url,init).method!=='GET')throw Error('Writes forbidden')
   if(url.pathname==='/v1/apps')return Response.json({data:[{id:'6826324431',attributes:{bundleId:'com.tenaceiq.app'}}]})
   console.log(url.pathname)
   if(url.pathname==='/v1/builds'&&url.searchParams.get('filter[version]')==='494')
    return Response.json(process.env.CASE==='build'?{data:[{}]}:empty)
   if(url.pathname!=='/v1/apps/6826324431/buildUploads'||url.searchParams.get('filter[cfBundleVersion]')!=='494')throw Error('Unexpected query')
   return Response.json(({pending:{data:[{state:'PROCESSING'}]},next:{...empty,links:{next:'more'}},unknown:{data:[]}})[process.env.CASE]??empty)
  }
  await import(${JSON.stringify(script.href)})`
 for(const mode of ['unused','build','pending','next','unknown']){
  const res=spawnSync(process.execPath,['--input-type=module','-e',js],{encoding:'utf8',timeout:6000,
   env:{...process.env,TIQ_IOS_VERSION:'1.1',TIQ_IOS_PROFILE:'first-party-full',TIQ_CHECK_BUILD_NUMBER:'494',
    TIQ_ASSIGN_PREVIOUS_GROUP:'false',CASE:mode,API_KEY_ID:'fake',API_ISSUER:'fake'}})
  if(mode==='unused'){
   assert.equal(res.status,0,res.stderr)
   assert.equal(res.stdout.trim().split(/\r?\n/).join(','),'/v1/builds,/v1/apps/6826324431/buildUploads,Unused internal build 494')
  }else{
   assert.notEqual(res.status,0)
   assert.match(res.stderr,/Apple has a record/)
  }
 }
})
test('internal signing checks for pending uploads before package installation or credentials for signing',()=>{
 const {steps,env}=workflow('mobile-ios-signed').jobs.signed
 const pre=steps.findIndex(s=>s.run==='node mobile/scripts/check-offline-testflight.mjs --require-unused')
 assert.ok(pre>0&&pre<steps.findIndex(s=>s.name==='Prepare bundled native app'))
 assert.equal(steps[pre].if,"inputs.upload && inputs.distribution == 'internal' && inputs.profile == 'first-party-full' && inputs.app_version == '1.1' && !inputs.schools_beta")
 assert.equal(steps[pre].env.TIQ_ASSIGN_PREVIOUS_GROUP,'false')
 assert.equal(steps[pre].env.TIQ_CHECK_BUILD_NUMBER,'${{ inputs.build_number }}')
 assert.equal(env.TIQ_IOS_VERSION,'${{ inputs.app_version }}')
 assert.equal(env.TIQ_IOS_PROFILE,'${{ inputs.profile }}')
 assert.equal(steps.filter(step=>step.run?.includes('altool --upload-app')).length,1)
})

test('T1 verification absorbs temporary failures, never repeats assignment or accepts an uncertain result',()=>{
 const script=new URL('check-offline-testflight.mjs',import.meta.url)
 const js=`
  import {generateKeyPairSync} from 'node:crypto'
  import timers from 'node:timers/promises'
  import {syncBuiltinESMExports} from 'node:module'
  import assert from 'node:assert/strict'
  timers.setTimeout=async()=>{}
  syncBuiltinESMExports()
  process.env.API_KEY=Buffer.from(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'pem',type:'pkcs8'})).toString('base64')
  const mode=process.env.CASE
  let reads=0,writes=0
  const fail=status=>new Response(null,{status})
  globalThis.fetch=async(url,init)=>{
   const path=url.pathname
   if(init.method){
    assert.equal(init.method,'POST')
    assert.equal(path,'/v1/builds/build/relationships/betaGroups')
    assert.equal(++writes,1)
    assert.deepEqual(JSON.parse(init.body).data,[{type:'betaGroups',id:'t1'}])
    console.log('assigned once')
    if(mode==='lost')throw new DOMException('lost','TimeoutError')
    return fail(mode==='lag'?409:503)
   }
   if(path==='/v1/apps')return Response.json({data:[{id:'app',attributes:{bundleId:'com.tenaceiq.app'}}]})
   if(path==='/v1/apps/app/betaGroups')return Response.json({data:[{id:'t1',type:'betaGroups',attributes:{isInternalGroup:true}}]})
   if(path==='/v1/betaGroups/t1/relationships/builds')return Response.json({data:[]})
   assert.equal(path,'/v1/builds')
   assert.equal(url.searchParams.get('filter[version]'),'499')
   console.log('read',++reads)
   if(mode==='denied')return fail(403)
   if(mode==='down'||(mode==='lag'&&[1,3].includes(reads)))return fail(502)
   const ready=writes&&mode!=='missing'
   return Response.json({data:[{id:'build',attributes:{version:'499',processingState:'VALID',buildAudienceType:mode==='external'?'APP_STORE_ELIGIBLE':'INTERNAL_ONLY'},
    relationships:{preReleaseVersion:{data:{id:'v'}},buildBetaDetail:{data:{id:'d'}},betaGroups:{data:ready?[{id:'t1'}]:[]}}}],
    included:[{id:'v',type:'preReleaseVersions',attributes:{platform:'IOS',version:'1.1'}},
    {id:'d',type:'buildBetaDetails',attributes:{internalBuildState:ready?'IN_BETA_TESTING':'READY_FOR_BETA_TESTING'}}]})
  }
  await import(${JSON.stringify(script.href)})`
 for(const [mode,ok,reads,writes] of [['lag',true,4,1],['lost',true,2,1],['missing',false,3,1],
  ['denied',false,1,0],['down',false,3,0],['external',false,1,0]]){
  const r=spawnSync(process.execPath,['--input-type=module','-e',js],{encoding:'utf8',timeout:8000,
   env:{...process.env,TIQ_IOS_VERSION:'1.1',TIQ_IOS_PROFILE:'first-party-full',TIQ_CHECK_BUILD_NUMBER:'499',
    TIQ_ASSIGN_PREVIOUS_GROUP:'true',TIQ_TESTFLIGHT_GROUP_ID:'t1',TIQ_TESTFLIGHT_WAIT_MINUTES:'1',CASE:mode,API_KEY_ID:'fake',API_ISSUER:'fake'}})
  assert.equal(r.status,ok?0:1,mode+' '+r.stderr)
  assert.equal((r.stdout.match(/^read /gm)??[]).length,reads,mode)
  assert.equal((r.stdout.match(/assigned once/g)??[]).length,writes,mode)
  assert.doesNotMatch(r.stderr,/AssertionError/)
  if(ok)assert.match(r.stdout,/"installable":true/)
 }
})

test('diagnose a failed CI run before signing without counting copied jobs or requesting logs',async()=>{
 const time=s=>new Date(s*1000).toISOString()
 const job={name:'Native navigation (WebKit 5/8)',created_at:time(0),started_at:time(1),completed_at:time(2101),
  conclusion:'cancelled',run_attempt:1,steps:[{name:'Install browser engines',started_at:time(6),completed_at:time(1421)}]}
 const result=await loadRelease(path=>{
  if(path==='actions/runs/800')return {...base,id:800,path:'.github/workflows/ci.yml',created_at:time(0),updated_at:time(2106),conclusion:'cancelled'}
  assert.equal(path,'actions/runs/800/jobs?filter=all&per_page=100&page=1')
  return {total_count:3,jobs:[job,{...job,created_at:time(2102),run_attempt:2},
   {...job,name:'Unclaimed job',runner_id:0,steps:[]}]}
 },'800',[])
 assert.equal(result.checks,2106)
 assert.deepEqual([result.ciWork,result.repeatWork],[2100,0])
 assert.equal(result.stopped,1)
 assert.equal(result.reruns,0)
 assert.equal(result.slowestInstall.seconds,1415)
 assert.equal(result.sign,undefined)
})
test('count time without copied CI successes or waiting for Macs twice',()=>{
 const time=s=>new Date(s*1000).toISOString()
 const job=(name,a,b,c)=>({name,created_at:time(a),started_at:time(b),completed_at:time(c),steps:[],conclusion:'success'})
 const ci={run:{...base,created_at:time(0),updated_at:time(65)},jobs:[job('gate',0,1,30),{...job('gate',32,1,30),run_attempt:2},{...job('check',32,33,65),run_attempt:2}]}
 const sign={run:{...failure,updated_at:time(1410)},jobs:[
  {...job('signed',70,70,970),...unclaimed},
  {...job('signed',990,1010,1410),steps:[job('Upload to App Store Connect',1290,1290,1340),job('Assign the uploaded TestFlight build and verify install access',1340,1340,1410)]}]}
 const r=measureRelease(ci,[sign])
 assert.deepEqual([r.ciWork,r.repeatWork],[61,32])
 assert.deepEqual([r.elapsed,r.checks,r.reruns,r.longest.length,r.unclaimed,r.lost,r.queued,r.active,r.upload,r.access],[1410,65,1,2,1,900,920,400,50,70])
 assert.throws(()=>measureRelease(ci,[{...sign,run:{head_sha:'other'}}]),/Different revisions/)
})
