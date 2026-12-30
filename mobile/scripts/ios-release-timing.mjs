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
 const sign=[]
 for(const id of signIds)sign.push(await readRun(api,id,'mobile-ios-signed'))
 return measureRelease(ci,sign)
}

export function measureRelease(ci,sign){
 const sha=ci.run.head_sha
 if(!sha||sign.some(s=>s.run.head_sha!==sha))throw Error('Different revisions cannot be combined.')
 // Reruns include copies of successful jobs. Their start predates the new job record.
 const tests=ci.jobs.filter(j=>j.conclusion!=='skipped'&&Date.parse(j.started_at)>=Date.parse(j.created_at))
 const signed=sign.flatMap(s=>s.jobs).filter(j=>j.name==='signed')
 if(!signed.length||!tests.length)throw Error('No signing or CI jobs found.')
 const empty=j=>j.conclusion==='cancelled'&&j.runner_id===0&&j.steps?.length===0
 const slots=signed.filter(empty)
 const queued=sum(signed,j=>seconds(j.created_at,empty(j)?j.completed_at:j.started_at))
 const stages=signed.flatMap(j=>j.steps||[]).filter(s=>s.conclusion!=='skipped')
 const phase=name=>sum(stages.filter(s=>s.name===name),duration)
 const upload=phase('Upload to App Store Connect')
 const access=phase('Assign the uploaded TestFlight build and verify install access')
 const active=sum(signed.filter(j=>!empty(j)),duration)
 const sorted=tests.toSorted((a,b)=>duration(b)-duration(a))
 return {
  sha,ci:ci.run.id,sign:sign.map(s=>s.run.id),
  elapsed:seconds(ci.run.created_at,new Date(Math.max(...sign.map(s=>Date.parse(s.run.updated_at)))).toISOString()),
  checks:seconds(ci.run.created_at,ci.run.updated_at),
  reruns:tests.filter(j=>j.run_attempt>1).length,
  unclaimed:slots.length,lost:sum(slots,duration),queued,active,upload,access,
  longest:sorted.slice(0,4).map(j=>({name:j.name,seconds:duration(j),result:j.conclusion})),
  outcome:signed.find(j=>j.conclusion==='success')?'Signing job passed':'Signing incomplete',
 }
}

export function printReport(report){
 console.log('# iOS release timing · '+report.sha.slice(0,9)+' · '+report.outcome)
 console.log('\n| Stage | Time |\n|---|---:|')
 for(const [name,time] of [
  ['Total elapsed including gaps',report.elapsed],
  ['CI including retries',report.checks],
  ['Mac wait including unclaimed jobs',report.queued],
  ['Mac work excluding upload and access check',report.active-report.upload-report.access],
  ['Upload',report.upload],['Processing and group check',report.access],
 ])console.log('| '+name+' | '+clock(time)+' |')
 console.log('\n'+report.reruns+' repeated CI jobs. '+report.unclaimed+' unclaimed Mac jobs used '+clock(report.lost)+' of queue time.')
 console.log('\nLongest CI jobs')
 for(const j of report.longest)console.log('- '+j.name+' · '+clock(j.seconds)+' · '+j.result)
 console.log('\n[CI and retries](https://github.com/TNM91/tennis-data/actions/runs/'+report.ci+')')
 for(const id of report.sign)console.log(' · [Signing '+id+'](https://github.com/TNM91/tennis-data/actions/runs/'+id+')')
}
