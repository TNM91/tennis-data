// Read-only timing summaries. Never fetch logs, download an IPA or print secrets.
const seconds=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/1000)
const duration=j=>seconds(j.started_at,j.completed_at)
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const clock=s=>Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'

async function readRun(api,id,workflow){
 const url='actions/runs/'+id
 const run=await api(url)
 if(run.path!=='.github/workflows/'+workflow+'.yml'||run.status!=='completed'||String(run.id)!==id)
  throw Error('Expected a completed '+workflow+' run for '+id)
 const jobs=[]
 for(let page=1;page<=10;page++){
  const result=await api(url+'/jobs?filter=all&per_page=100&page='+page)
  jobs.push(...result.jobs)
  if(jobs.length===result.total_count)return {run,jobs}
  if(!result.jobs.length)break
 }
 throw Error('Incomplete GitHub job history for '+id)
}

export async function loadRelease(api,ciId,signIds){
 const ci=await readRun(api,ciId,'ci')
 if(!signIds.length)return measureChecks(ci)
 const sign=[]
 for(const id of signIds)sign.push(await readRun(api,id,'mobile-ios-signed'))
 return measureRelease(ci,sign)
}

export function measureChecks(ci){
 // Reruns include copies of successful jobs. Their start predates the new job record.
 const tests=ci.jobs.filter(j=>j.conclusion!=='skipped'&&Date.parse(j.started_at)>=Date.parse(j.created_at))
 if(!ci.run.head_sha||!tests.length)throw Error('No CI jobs found.')
 // Sum actual job intervals separately from elapsed time. A job with no
 // runner contributes no execution time even if it waited in the queue.
 const executed=tests.filter(j=>j.runner_id!==0&&Number.isFinite(duration(j))&&duration(j)>=0)
 const navigation=tests.filter(j=>j.name.startsWith('Native navigation (WebKit '))
 const installs=tests.flatMap(j=>(j.steps??[]).filter(s=>
  /^Install (locked dependencies and )?browser engines$/.test(s.name)&&s.conclusion!=='skipped'&&Number.isFinite(duration(s))
 ).map(s=>({name:j.name,seconds:duration(s)})))
 return {
  sha:ci.run.head_sha,ci:ci.run.id,checks:seconds(ci.run.created_at,ci.run.updated_at),
  ciWork:sum(executed,duration),repeatWork:sum(executed.filter(j=>j.run_attempt>1),duration),
  reruns:tests.filter(j=>j.run_attempt>1).length,
  slowestInstall:installs.sort((a,b)=>b.seconds-a.seconds)[0],
  stopped:navigation.filter(j=>['cancelled','timed_out'].includes(j.conclusion)).length,
  longest:tests.toSorted((a,b)=>duration(b)-duration(a)).slice(0,4)
   .map(j=>({name:j.name,seconds:duration(j),result:j.conclusion})),
  outcome:'CI '+ci.run.conclusion,
 }
}

export function measureRelease(ci,sign){
 const checks=measureChecks(ci)
 if(sign.some(s=>s.run.head_sha!==checks.sha))throw Error('Different revisions cannot be combined.')
 const signed=sign.flatMap(s=>s.jobs).filter(j=>j.name==='signed')
 if(!signed.length)throw Error('No signing or CI jobs found.')
 const empty=j=>j.conclusion==='cancelled'&&j.runner_id===0&&j.steps?.length===0
 const slots=signed.filter(empty)
 const queued=sum(signed,j=>seconds(j.created_at,empty(j)?j.completed_at:j.started_at))
 const stages=signed.flatMap(j=>j.steps||[]).filter(s=>s.conclusion!=='skipped')
 const phase=name=>sum(stages.filter(s=>s.name===name),duration)
 const upload=phase('Upload to App Store Connect')
 const access=phase('Assign the uploaded TestFlight build and verify install access')
 const active=sum(signed.filter(j=>!empty(j)),duration)
 return {
  ...checks,sign:sign.map(s=>s.run.id),
  elapsed:seconds(ci.run.created_at,new Date(Math.max(...sign.map(s=>Date.parse(s.run.updated_at)))).toISOString()),
  unclaimed:slots.length,lost:sum(slots,duration),queued,active,upload,access,
  outcome:signed.find(j=>j.conclusion==='success')?'Signing job passed':'Signing incomplete',
 }
}

export function printReport(report){
 console.log('# iOS release timing · '+report.sha.slice(0,9)+' · '+report.outcome)
 console.log('\n| Stage | Time |\n|---|---:|')
 const stages=report.sign?[
  ['Total elapsed including gaps',report.elapsed],
  ['CI including retries',report.checks],
  ['Mac wait including unclaimed jobs',report.queued],
  ['Mac work excluding upload and access check',report.active-report.upload-report.access],
  ['Upload',report.upload],['Processing and group check',report.access],
 ]:[['CI including retries',report.checks]]
 for(const [name,time] of stages)console.log('| '+name+' | '+clock(time)+' |')
 console.log('\nCI job time across runners was '+clock(report.ciWork)+', including '+clock(report.repeatWork)+' on reruns. Job time excludes queues and does not measure billed minutes.')
 console.log('\n'+report.reruns+' repeated CI jobs. '+report.stopped+' cancelled or timed-out WebKit navigation jobs.')
 if(report.slowestInstall)console.log('Longest browser install across attempts took '+clock(report.slowestInstall.seconds)+' in '+report.slowestInstall.name+'.')
 if(report.sign)console.log(report.unclaimed+' unclaimed Mac jobs used '+clock(report.lost)+' of queue time.')
 console.log('\nLongest CI jobs')
 for(const j of report.longest)console.log('- '+j.name+' · '+clock(j.seconds)+' · '+j.result)
 console.log('\n[CI and retries](https://github.com/TNM91/tennis-data/actions/runs/'+report.ci+')')
 for(const id of report.sign??[])console.log(' · [Signing '+id+'](https://github.com/TNM91/tennis-data/actions/runs/'+id+')')
}
