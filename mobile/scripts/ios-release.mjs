// Run on the release workstation. No scheduled workflow, new runner or write token in CI.
import {execFileSync} from 'node:child_process'
import {parseArgs} from 'node:util'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as pause} from 'node:timers/promises'
import {loadRelease, printReport} from './ios-release-timing.mjs'

const repo='TNM91/tennis-data'
const branch='codex/ios-first-party-release'
const signing='mobile-ios-signed.yml'
const capacityError='The job was not acquired by Runner of type hosted even after multiple attempts'
const maxAttempts=3 // includes the original dispatch

function requireState(ok,message){
 if(!ok)throw Error(message)
}
function github(path,method='GET'){
 const env={...process.env, GH_PROMPT_DISABLED:'1'}
 for(const key of ['API_KEY','API_KEY_ID','API_ISSUER'])delete env[key]
 const data=execFileSync('gh',['api','--hostname','github.com','--method',method,'repos/'+repo+'/'+path],
  {encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024,env,stdio:['ignore','pipe','pipe']})
 if(method==='GET')return JSON.parse(data)
}

function requireUnused(build){
 const probe=fileURLToPath(new URL('check-offline-testflight.mjs',import.meta.url))
 const result=execFileSync(process.execPath,[probe,'--require-unused'],{
  timeout:35000,encoding:'utf8',stdio:['ignore','pipe','inherit'],
  env:{...process.env,TIQ_CHECK_BUILD_NUMBER:build,TIQ_IOS_VERSION:'1.1',
   TIQ_IOS_PROFILE:'first-party-full',TIQ_ASSIGN_PREVIOUS_GROUP:'false'},
 })
 requireState(result.trim()==='Unused internal build '+build,'Apple preflight could not confirm an unused build.')
}

function sameSource(run,sha){
 return run?.repository?.full_name===repo && run.head_repository?.full_name===repo &&
  run.event==='workflow_dispatch' && run.head_branch===branch && run.head_sha===sha
}
function checkIdentity(run,{id,sha,build}){
 requireState(/^[a-f0-9]{40}$/.test(sha) && /^[1-9]\d{2,8}$/.test(build) && Number(build)>255 &&
  String(run.id)===id && sameSource(run,sha) && run.path==='.github/workflows/'+signing &&
  run.display_title==='Internal TestFlight 1.1 ('+build+')','Expected the pinned internal 1.1 upload on the release branch.')
}

export async function retryUnclaimed(options,api=github,unused=requireUnused){
 const {id,sha,ci,attempt}=options
 const url='actions/runs/'+id
 const checkRun=async()=>{
  const run=await api(url)
  checkIdentity(run,options)
  requireState(run.status==='completed' && run.conclusion==='failure' && run.run_attempt===attempt &&
   Number.isInteger(attempt) && attempt>0 && attempt<maxAttempts,'Retry budget exhausted or run changed.')
 }
 await checkRun()
 const history=await api(url+'/jobs?filter=all&per_page=100')
 const jobs=history.jobs.filter(j=>j.name==='signed').sort((a,b)=>a.run_attempt-b.run_attempt)
 requireState(history.total_count===history.jobs.length && jobs.length===attempt &&
  history.jobs.every(j=>j.name==='signed'||(j.name==='check-offline-testflight'&&j.conclusion==='skipped')),
  'Incomplete or unexpected signing job history.')
 for(const [i,j] of jobs.entries()){
  requireState(j.run_attempt===i+1 && String(j.run_id)===id && Number.isSafeInteger(j.id) &&
   j.labels?.length===1 && j.labels[0]==='xcode-27' && j.status==='completed' &&
   j.conclusion==='cancelled' && j.runner_id===0 && j.runner_name==='' &&
   Array.isArray(j.steps)&&!j.steps.length,'Signing could have started. Inspect the run and Apple before proceeding.')
  const annotations=await api('check-runs/'+j.id+'/annotations')
  requireState(annotations.length===1 && annotations[0].message.trim()===capacityError,
   'Only confirmed hosted Mac allocation failures are eligible.')
 }
 const checks=await api('actions/runs/'+ci)
 requireState(sameSource(checks,sha) && checks.path==='.github/workflows/ci.yml' &&
  checks.status==='completed' && checks.conclusion==='success','CI has not passed for this revision.')
 const gates=await api('actions/runs/'+ci+'/jobs?filter=latest&per_page=100')
 requireState(gates.total_count===gates.jobs.length && gates.jobs.length>=20 &&
  gates.jobs.every(j=>j.conclusion==='success'),'Missing or unsuccessful release checks.')
 // Require that the target is still the newest signing dispatch. Never start
 // a second workflow or approve an environment on the user's behalf.
 const checkTarget=async()=>{
  const latest=await api('actions/workflows/'+signing+'/runs?per_page=10')
  requireState(String(latest.workflow_runs[0]?.id)===id && latest.workflow_runs.every(r=>r.status==='completed'),
   'Newer or unfinished signing run found.')
  const ref=await api('git/ref/heads/'+branch)
  requireState(ref.object?.sha===sha,'Release branch moved.')
 }
 await checkTarget()
 await unused(options.build)
 await checkTarget()
 await checkRun()
 // Never retry an ambiguous POST. The caller must observe a new attempt first.
 await api('actions/jobs/'+jobs.at(-1).id+'/rerun','POST')
}

// Only the ordinary status poll can survive a transient read failure. Never
// repeat a write or continue with an incomplete approval or safety check.
function temporaryReadError(error){
 return error?.code==='ETIMEDOUT'||/\bHTTP (?:502|503|504)\b/.test(String(error?.stderr??''))
}

export async function watch(options,{api=github,unused=requireUnused,sleep=pause,log=console.error}={}){
 const {id}=options
 let previous='',requested=0,readFailures=0
 const started=Date.now()
 for(let poll=0;poll<45 && Date.now()-started<90*60*1000;poll++){
  let run
  try{run=await api('actions/runs/'+id)}
  catch(error){
   if(!temporaryReadError(error)||readFailures>=2)throw error
   readFailures++
   log('GitHub status temporarily unavailable. Waiting for the next read. No action taken.')
   await sleep(120000)
   continue
  }
  checkIdentity(run,options)
  const state='Attempt '+run.run_attempt+' · '+(run.conclusion||run.status)
  if(state!==previous)log(state+(run.status==='waiting'?' · Review the protected environment in GitHub.':''))
  previous=state
  if(run.status==='completed' && run.run_attempt>requested){
   if(run.conclusion==='success')return
   requireState(options.retry && run.run_attempt<maxAttempts,'Signing stopped. Review the run before any further action.')
   requireState(run.conclusion==='failure','Signing was cancelled. No retry requested.')
   await sleep(run.run_attempt*60000)
   await retryUnclaimed({...options,attempt:run.run_attempt},api,unused)
   requested=run.run_attempt
   log('Requested a retry of the same unclaimed signing job.')
  }
  await sleep(poll===0?60000:120000)
 }
 throw Error('Monitor stopped. Inspect the existing run. No new dispatch was made.')
}

async function main(){
 const {values}=parseArgs({options:{ci:{type:'string'},run:{type:'string',multiple:true},
  sha:{type:'string'},build:{type:'string'},watch:{type:'boolean'},'retry-unclaimed':{type:'boolean'}}})
 const ids=values.run??[]
 requireState(ids.length<=10 && new Set(ids).size===ids.length &&
  [values.ci,...ids].every(x=>/^[1-9]\d{0,15}$/.test(x)),
  'Provide --ci ID and optionally --run ID for each signing workflow. See docs/ios-release-efficiency.md.')
 const retry=values['retry-unclaimed']
 requireState(!retry||values.watch,'Automatic recovery requires --watch.')
 if(values.watch){
  requireState(ids.length===1 && values.sha && values.build,'Watch one --run with --sha and --build.')
  await watch({id:ids[0],ci:values.ci,sha:values.sha,build:values.build,retry})
 }
 printReport(await loadRelease(github,values.ci,ids))
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 main().catch(error=>{
  console.error(error.cmd?'Release request failed. Inspect the existing run and Apple state before retrying.':error.message)
  process.exitCode=1
 })
}
