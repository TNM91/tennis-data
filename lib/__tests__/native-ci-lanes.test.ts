import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

type Step={name?:string;run?:string;uses?:string;if?:string;env?:Record<string,string>;with?:Record<string,string|number>;'continue-on-error'?:boolean}
type MatrixRow={name:string;suite:string;browsers:string;project?:string;workers?:number;shard?:string;navigation_group?:string;tournament_event_day?:boolean;tournament_event_day_group?:string;tournament_followups?:string;tournament_player_results?:boolean;tournament_draw_shard?:string}
type Job={name:string;steps:Step[];'runs-on':string;'timeout-minutes':number|string;if?:string;needs?:unknown;'continue-on-error'?:boolean;strategy?:{'fail-fast':boolean;matrix:{include:MatrixRow[]}}}
const {load}=createRequire(import.meta.url)('js-yaml') as {load:(text:string)=>{jobs:Record<string,Job>}}
const jobs=load(readFileSync('.github/workflows/ci.yml','utf8')).jobs
const lanes=['captain-weekly-continuity','native-league-browser','native-match-readiness-browser','native-tournament-browser'] as const
const steps=lanes.flatMap(key=>jobs[key].steps)
const suites=[
 ['mobile-apple-memberships.e2e.ts','captain-weekly-continuity','4259'],
 ['mobile-google-memberships.e2e.ts','captain-weekly-continuity','4259'],
 ['mobile-chat-poll-sheets.e2e.ts','captain-weekly-continuity','4260'],
 ['mobile-chat-experience.e2e.ts','captain-weekly-continuity','4261'],
 ['mobile-lab-scoreboard.e2e.ts','captain-weekly-continuity','4262'],
 ['mobile-captain-workspace.e2e.ts','captain-weekly-continuity','4266'],
 ['mobile-insights.e2e.ts','captain-weekly-continuity','4263'],
 ['mobile-import-corrections.e2e.ts','captain-weekly-continuity','4264'],
 ['mobile-competitions.e2e.ts','native-league-browser','4265'],
 ['mobile-competition-readiness.e2e.ts','native-match-readiness-browser','4265'],
] as const

describe('independent native browser CI lanes',()=>{
 it('keeps complete Chromium coverage and balances general and coach/practice work across eight Safari lanes',()=>{
  const job=jobs['native-mobile-browser']
  const navigation=job.strategy?.matrix.include.filter(row=>row.suite==='navigation')
  expect(navigation).toEqual([
   {name:'Native navigation (Chromium)',suite:'navigation',browsers:'chromium',project:'mobile-chrome',workers:2,shard:'1/1',navigation_group:'all'},
   ...Array.from({length:7},(_,i)=>({name:`Native navigation (WebKit ${i+1}/8)`,suite:'navigation',browsers:'webkit',project:'mobile-webkit',workers:1,shard:`${i+1}/7`,navigation_group:'general'})),
   {name:'Native navigation (WebKit 8/8)',suite:'navigation',browsers:'webkit',project:'mobile-webkit',workers:1,shard:'1/1',navigation_group:'coach-practice'},
  ])
  expect(job['runs-on']).toBe('ubuntu-24.04');expect(job['timeout-minutes']).toBe("${{ matrix.shard == '4/7' && 45 || (matrix.tournament_player_results == true || matrix.navigation_group == 'coach-practice' || matrix.shard == '3/7' || matrix.tournament_event_day == true) && 40 || (matrix.shard == '2/3' || matrix.navigation_group == 'all' || matrix.shard == '7/7') && 30 || 25 }}")
  expect(job.strategy?.['fail-fast']).toBe(false)
  expect(job.if).toBeUndefined();expect(job['continue-on-error']).toBeUndefined()
  const checks=job.steps.filter(step=>step.if==="matrix.suite == 'navigation'"&&step.run)
  expect(checks).toHaveLength(1)
  expect(checks[0].run).toBe('npx playwright test --config=tests/playwright.native-navigation.config.ts --project="$PLAYWRIGHT_PROJECT" --workers="$PLAYWRIGHT_WORKERS" --shard="$PLAYWRIGHT_SHARD" --output=.next/navigation-results --reporter=list,github')
  expect(checks[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4283',PLAYWRIGHT_PROJECT:'${{ matrix.project }}',PLAYWRIGHT_WORKERS:'${{ matrix.workers }}',PLAYWRIGHT_SHARD:'${{ matrix.shard }}',PLAYWRIGHT_NAVIGATION_GROUP:'${{ matrix.navigation_group }}'})
  for(const step of job.steps)expect(step['continue-on-error']).toBeUndefined()
 })

 it('keeps every ungrouped phone suite exactly once with both engines and its original isolated origin',()=>{
  for(const [file,lane,port]of suites.filter(([file])=>file!=='mobile-competitions.e2e.ts')){
   const matching=steps.filter(step=>step.run?.includes('tests/e2e/'+file))
   expect(matching,file).toHaveLength(1)
   expect(jobs[lane].steps).toContain(matching[0])
   expect(matching[0].run).toContain('--project=mobile-chrome')
   expect(matching[0].run).toContain('--project=mobile-webkit')
   if(file==='mobile-competition-readiness.e2e.ts'){
    expect(matching[0].run).toBe("npx playwright test tests/e2e/mobile-competition-readiness.e2e.ts --project=mobile-chrome --project=mobile-webkit --grep-invert 'schedule requests:' --output=.next/competitions-results")
    expect(matching[0].run).not.toMatch(/--(?:grep\s|shard|workers|retries|timeout)\b/)
   }else expect(matching[0].run).not.toMatch(/--(?:grep|grep-invert|shard|workers)\b/)
   expect(matching[0].env?.PLAYWRIGHT_BASE_URL).toBe('http://127.0.0.1:'+port)
  }
  expect(steps.filter(step=>step.run==='npm run test:e2e:captain-week')).toHaveLength(1)
  expect(steps.filter(step=>step.run?.includes('node mobile/scripts/app-lock-ui-smoke.mjs'))).toHaveLength(1)
 })

 it('keeps season history and league discovery in complementary existing lanes with both phone engines',()=>{
  const pattern='long (team|player) history|history refresh|a withdrawn league schedule|native Back from a league match'
  const command='npx playwright test tests/e2e/mobile-competitions.e2e.ts --project=mobile-chrome --project=mobile-webkit'
  const checks=Object.values(jobs).flatMap(job=>job.steps.filter(step=>step.run?.includes('tests/e2e/mobile-competitions.e2e.ts')))
  expect(checks).toHaveLength(2)
  expect(jobs['native-league-browser'].steps).toContain(checks[0])
  expect(jobs['native-mobile-browser'].steps).toContain(checks[1])
  expect(checks.map(step=>step.run)).toEqual([
   command+" --grep-invert '"+pattern+"' --output=.next/competitions-results",
   "npx playwright test tests/e2e/mobile-competitions.e2e.ts --project=${{ matrix.project }} --grep '"+pattern+"' --output=.next/season-history-results --reporter=list,github",
  ])
  expect(checks[0].if).toBeUndefined()
  expect(checks[1].if).toBe("matrix.suite == 'coach-assessment' && (matrix.project == 'mobile-chrome' || matrix.tournament_event_day == true)")
  expect(jobs['native-mobile-browser'].strategy?.matrix.include.filter(row=>row.suite==='coach-assessment'&&(row.project==='mobile-chrome'||row.tournament_event_day===true)).map(row=>row.project)).toEqual(['mobile-chrome','mobile-webkit'])
  for(const step of checks){expect(step.env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4265'});expect(step['continue-on-error']).toBeUndefined();expect(step.run).not.toMatch(/--(?:shard|workers|retries|timeout)\b/)}
  const artifacts=jobs['native-mobile-browser'].steps.find(step=>step.name==='Save synthetic assessment UI fixtures')
  expect(artifacts?.with?.path).toContain('.next/season-history-results/**/*.png')
  expect(artifacts?.with?.['retention-days']).toBe(3)
 })

 it('runs new schedule-request cases once per engine without dropping legacy readiness or adding a release gate',()=>{
  const mobile=jobs['native-mobile-browser'],checks=mobile.steps.filter(step=>step.name==='Verify reviewed schedule-change requests')
  expect(checks).toHaveLength(1);expect(checks[0].if).toBe("matrix.suite == 'coach-assessment' && (matrix.project == 'mobile-chrome' || matrix.tournament_event_day == true)")
  expect(checks[0].run).toBe("npx playwright test tests/e2e/mobile-competition-readiness.e2e.ts --project=${{ matrix.project }} --grep 'schedule requests:' --workers=1 --output=.next/schedule-request-results --reporter=list,github")
  expect(checks[0].run).not.toMatch(/--(?:grep-invert|shard|retries|timeout)\b/);expect(checks[0]['continue-on-error']).toBeUndefined()
  expect(checks[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4265'})
  expect(mobile.strategy?.matrix.include.filter(row=>row.suite==='coach-assessment'&&(row.project==='mobile-chrome'||row.tournament_event_day===true)).map(row=>[row.name,row.project,row.browsers])).toEqual([
   ['Native Coach assessments (Chromium)','mobile-chrome','chromium webkit'],['Native Coach assessments (WebKit 3/3)','mobile-webkit','webkit'],
  ])
  const artifacts=mobile.steps.find(step=>step.name==='Save synthetic assessment UI fixtures')
  expect(artifacts?.with?.path).toBe('.next/coach-assessment-results/**/*.png\n.next/tournament-event-day-results/**/*.png\n.next/schedule-request-results/**/*.png\n.next/season-history-results/**/*.png\n.next/tournament-result-followups-results/**/*.png\n.next/tournament-player-result-followups-results/**/*.png\n.next/tournament-draw-results/**/*.png\n.next/tournament-knockout-results/**/*.png\n')
  expect(artifacts?.with?.['retention-days']).toBe(3)
  expect(Object.values(jobs).reduce((count,job)=>count+(job.strategy?.matrix.include.length??1),0)).toBe(20)
 })

 it('keeps complete tournament coverage in complementary existing jobs without adding a release gate',()=>{
  const config='--config=tests/playwright.native-tournaments.config.ts',mobile=jobs['native-mobile-browser']
  const matching=Object.values(jobs).flatMap(job=>job.steps.filter(step=>step.run?.includes(config)))
  // An explicit player-result step replaces one matrix invocation, not its cases.
  expect(matching).toHaveLength(13)
  let expanded=0
  for(const job of Object.values(jobs))for(const step of job.steps.filter(step=>step.run?.includes(config))){
   if(!step.if)expanded+=job.strategy?.matrix.include.length??1
   else if(step.if==="matrix.suite == 'coach-assessment' && (matrix.project == 'mobile-chrome' || matrix.tournament_event_day == true)"){
    expect(step.env?.PLAYWRIGHT_TOURNAMENT_GROUP).toBe('draw-knockout')
    expanded+=job.strategy!.matrix.include.filter(row=>row.suite==='coach-assessment'&&(row.project==='mobile-chrome'||row.tournament_event_day===true)).length
   }else if(step.if==='matrix.tournament_player_results == true'){
    expect(step.env?.PLAYWRIGHT_TOURNAMENT_GROUP).toBe('event-day-player-results')
    expanded+=job.strategy!.matrix.include.filter(row=>row.tournament_player_results===true).length
   }else {const key=/^matrix\.(tournament_event_day_group|tournament_followups|tournament_draw_shard)$/.exec(step.if)?.[1] as keyof MatrixRow|undefined;expect(key).toBeDefined();expanded+=job.strategy!.matrix.include.filter(row=>Boolean(row[key!])).length}
  }
  expect(expanded).toBe(16)
  const draw=jobs['native-tournament-browser'].steps.filter(step=>step.run?.includes(config)&&step.env?.PLAYWRIGHT_TOURNAMENT_GROUP==='draw-main')
  expect(draw).toHaveLength(2)
  expect(draw.map(step=>step.run)).toEqual([
   `npx playwright test ${config} --project=mobile-chrome --workers=1 --output=.next/tournaments-chromium-results --reporter=list,github`,
   `npx playwright test ${config} --project=mobile-webkit --workers=1 --shard=1/2 --output=.next/tournaments-results --reporter=list,github`,
  ])
  for(const step of draw){
   expect(step.env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:'draw-main'})
   expect(step.run).not.toMatch(/--(?:grep|grep-invert|retries|timeout)\b/)
   expect(step.if).toBeUndefined()
  }
  const secondDraw=mobile.steps.filter(step=>step.if==='matrix.tournament_draw_shard')
  expect(secondDraw).toHaveLength(1)
  expect(secondDraw[0].env).toEqual(draw[1].env)
  expect(secondDraw[0].run).toBe(`npx playwright test ${config} --project=mobile-webkit --workers=1 --shard=\${{ matrix.tournament_draw_shard }} --output=.next/tournament-draw-results --reporter=list,github`)
  expect(mobile.strategy?.matrix.include.filter(row=>row.tournament_draw_shard)).toEqual([
   {name:'Native Coach assessments (Chromium)',suite:'coach-assessment',browsers:'chromium webkit',project:'mobile-chrome',shard:'1/1',tournament_draw_shard:'2/2'},
  ])
  expect(jobs['native-tournament-browser']['timeout-minutes']).toBe(30)

  const matchDay=jobs['native-match-readiness-browser'].steps.filter(step=>step.run?.includes(config))
  const chromium=matchDay.filter(step=>step.env?.PLAYWRIGHT_TOURNAMENT_GROUP==='event-day')
  expect(matchDay.map(step=>step.env?.PLAYWRIGHT_TOURNAMENT_GROUP)).toEqual(['event-day','event-day-result-matches'])
  const courtFollowups=jobs['native-league-browser'].steps.filter(step=>step.run?.includes(config)&&step.env?.PLAYWRIGHT_TOURNAMENT_GROUP==='event-day-court-followups')
  expect(courtFollowups).toHaveLength(1)
  expect(courtFollowups[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:'event-day-court-followups'})
  expect(courtFollowups[0].run).toBe(`npx playwright test ${config} --project=mobile-webkit --workers=1 --output=.next/tournament-court-followups-results --reporter=list,github`)
  expect(courtFollowups[0].if).toBeUndefined()
  expect(jobs['native-league-browser'].steps.find(step=>step.name==='Save competition UI fixtures')?.with?.path).toContain('.next/tournament-court-followups-results/**/*.png')
  const safari=mobile.steps.filter(step=>step.run?.includes(config)&&step.if==='matrix.tournament_event_day_group')
  expect(chromium).toHaveLength(1);expect(safari).toHaveLength(1)
  for(const [checks,project]of [[chromium,'mobile-chrome'],[safari,'mobile-webkit']] as const){
   const step=checks[0]
   expect(step.env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:project==='mobile-webkit'?'${{ matrix.tournament_event_day_group }}':'event-day'})
   expect(step.run).toBe(`npx playwright test ${config} --project=${project} --workers=1 --output=.next/tournament-event-day-results --reporter=list,github`)
   expect(step.run).not.toMatch(/--(?:grep|grep-invert|shard|retries|timeout)\b/)
  }
  expect(chromium[0].if).toBeUndefined();expect(jobs['native-match-readiness-browser']['timeout-minutes']).toBe(20)
  expect(safari[0].if).toBe('matrix.tournament_event_day_group')
  expect(mobile.strategy?.matrix.include.filter(row=>row.tournament_event_day_group)).toEqual(['entries','courts','results'].map((group,i)=>({name:`Native Coach assessments (WebKit ${i+1}/3)`,suite:'coach-assessment',browsers:'webkit',project:'mobile-webkit',shard:`${i+1}/3`,...(i===2?{tournament_event_day:true}:{}),tournament_event_day_group:'event-day-'+group+'-main',...(i===0?{tournament_followups:'draw-followups',tournament_player_results:true}:{})})))
  expect(mobile.strategy?.matrix.include.filter(row=>row.tournament_event_day)).toEqual([
   {name:'Native Coach assessments (WebKit 3/3)',suite:'coach-assessment',browsers:'webkit',project:'mobile-webkit',shard:'3/3',tournament_event_day:true,tournament_event_day_group:'event-day-results-main'},
  ])
  expect(mobile['runs-on']).toBe('ubuntu-24.04');expect(mobile['timeout-minutes']).toBe("${{ matrix.shard == '4/7' && 45 || (matrix.tournament_player_results == true || matrix.navigation_group == 'coach-practice' || matrix.shard == '3/7' || matrix.tournament_event_day == true) && 40 || (matrix.shard == '2/3' || matrix.navigation_group == 'all' || matrix.shard == '7/7') && 30 || 25 }}")
  expect(mobile.strategy?.matrix.include.filter(row=>row.suite==='coach-assessment'&&row.project==='mobile-webkit').map(row=>row.shard)).toEqual(['1/3','2/3','3/3'])
  const assessment=mobile.steps.filter(step=>step.run?.includes('--config=tests/playwright.coach-assessment.config.ts'))
  expect(assessment).toHaveLength(1);expect(assessment[0].if).toBe("matrix.suite == 'coach-assessment'")
  expect(assessment[0].run).toContain('--project=${{ matrix.project }} --workers=1 --shard=${{ matrix.shard }}')
  const install=mobile.steps.findIndex(step=>step.run?.includes('npx playwright install --with-deps ${{ matrix.browsers }}'))
  const bundle=mobile.steps.findIndex(step=>step.run==='npm run build:bundled --prefix mobile')
  expect(install).toBeGreaterThan(-1);expect(bundle).toBeGreaterThan(install)
  expect(mobile.steps.indexOf(assessment[0])).toBeGreaterThan(bundle);expect(mobile.steps.indexOf(safari[0])).toBeGreaterThan(bundle);expect(mobile.steps.indexOf(secondDraw[0])).toBeGreaterThan(bundle)
  expect(mobile.steps.filter(step=>step.run?.includes('npx playwright install'))).toHaveLength(1)
  const resultFollowups=mobile.steps.filter(step=>step.if==='matrix.tournament_followups'&&step.run?.includes(config))
  expect(resultFollowups).toHaveLength(1)
  expect(resultFollowups[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:'${{ matrix.tournament_followups }}'})
  expect(resultFollowups[0].run).toBe(`npx playwright test ${config} --project=mobile-webkit --workers=1 --output=.next/tournament-result-followups-results --reporter=list,github`)
  expect(mobile.strategy?.matrix.include.filter(row=>row.tournament_followups).map(row=>[row.name,row.browsers,row.tournament_followups])).toEqual([
   ['Native Coach assessments (WebKit 1/3)','webkit','draw-followups'],
  ])
  const playerResults=matching.filter(step=>step.env?.PLAYWRIGHT_TOURNAMENT_GROUP==='event-day-player-results')
  expect(playerResults).toHaveLength(1)
  expect(mobile.steps).toContain(playerResults[0])
  expect(playerResults[0].if).toBe('matrix.tournament_player_results == true')
  expect(playerResults[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:'event-day-player-results'})
  expect(playerResults[0].run).toBe(`npx playwright test ${config} --project=mobile-webkit --workers=1 --output=.next/tournament-player-result-followups-results --reporter=list,github`)
  expect(mobile.strategy?.matrix.include.filter(row=>row.tournament_player_results).map(row=>[row.name,row.project,row.browsers])).toEqual([
   ['Native Coach assessments (WebKit 1/3)','mobile-webkit','webkit'],
  ])
  expect(mobile.strategy?.matrix.include.some(row=>row.tournament_followups==='event-day-player-results')).toBe(false)
  expect(mobile.steps.indexOf(playerResults[0])).toBeGreaterThan(mobile.steps.indexOf(resultFollowups[0]))
  expect(mobile.steps.find(step=>step.name==='Save synthetic assessment UI fixtures')?.with?.path).toContain('.next/tournament-player-result-followups-results/**/*.png')
  for(const [lane,group,directory] of [['native-match-readiness-browser','event-day-result-matches','tournament-result-match-results'],['native-league-browser','event-day-result-corrections','tournament-result-corrections-results'],['native-tournament-browser','event-day-confirmations','tournament-confirmation-results'],['native-tournament-browser','event-day-entry-followups','tournament-entry-followups-results']] as const){
   const selected=jobs[lane].steps.filter(step=>step.env?.PLAYWRIGHT_TOURNAMENT_GROUP===group)
   expect(selected).toHaveLength(1);expect(selected[0].if).toBeUndefined()
   expect(selected[0].run).toBe(`npx playwright test ${config} --project=mobile-webkit --workers=1 --output=.next/${directory} --reporter=list,github`)
   expect(jobs[lane].steps.find(step=>step.uses==='actions/upload-artifact@v6')?.with?.path).toContain(`.next/${directory}/**/*.png`)
  }
  for(const step of matching)expect(step['continue-on-error']).toBeUndefined()
  expect(Object.values(jobs).reduce((count,job)=>count+(job.strategy?.matrix.include.length??1),0)).toBe(20)
 })

 it('runs knockout draw journeys once per engine on the existing assessment runners',()=>{
  const mobile=jobs['native-mobile-browser']
  const matching=Object.values(jobs).flatMap(job=>job.steps.filter(step=>step.env?.PLAYWRIGHT_TOURNAMENT_GROUP==='draw-knockout'))
  expect(matching).toHaveLength(1)
  const step=matching[0]
  expect(mobile.steps).toContain(step)
  expect(step.name).toBe('Verify knockout draw connections')
  expect(step.if).toBe("matrix.suite == 'coach-assessment' && (matrix.project == 'mobile-chrome' || matrix.tournament_event_day == true)")
  expect(step.run).toBe('npx playwright test --config=tests/playwright.native-tournaments.config.ts --project=${{ matrix.project }} --workers=1 --output=.next/tournament-knockout-results --reporter=list,github')
  expect(step.env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:'draw-knockout'})
  expect(step['continue-on-error']).toBeUndefined()
  expect(mobile.strategy?.matrix.include.filter(row=>row.suite==='coach-assessment'&&(row.project==='mobile-chrome'||row.tournament_event_day===true)).map(row=>[row.name,row.project])).toEqual([
   ['Native Coach assessments (Chromium)','mobile-chrome'],['Native Coach assessments (WebKit 3/3)','mobile-webkit'],
  ])
  expect(mobile.steps.indexOf(step)).toBeGreaterThan(mobile.steps.findIndex(check=>check.run==='npm run build:bundled --prefix mobile'))
  const artifact=mobile.steps.find(check=>check.name==='Save synthetic assessment UI fixtures')
  expect(artifact?.with?.path).toContain('.next/tournament-knockout-results/**/*.png')
  expect(artifact?.with?.['retention-days']).toBe(3)
  expect(Object.values(jobs).reduce((count,job)=>count+(job.strategy?.matrix.include.length??1),0)).toBe(20)
 })

 it('prepares each fresh runner and bundles styles before its isolated league, readiness or tournament checks',()=>{
  for(const lane of lanes){
   const job=jobs[lane]
   expect(job['runs-on']).toBe('ubuntu-24.04')
   expect(job.needs).toBeUndefined();expect(job.if).toBeUndefined()
   expect(job['continue-on-error']).toBeUndefined()
   expect(job['timeout-minutes']).toBeLessThanOrEqual(30)
   expect(job.steps.some(step=>step.run==='npm ci')).toBe(true)
   expect(job.steps.some(step=>step.run==='npx playwright install --with-deps chromium webkit')).toBe(true)
   expect(job.steps.find(step=>step.uses==='actions/setup-node@v6')?.with).toMatchObject({'node-version':22,cache:'npm'})
   expect(JSON.stringify(job)).not.toContain('secrets.')
   for(const step of job.steps)expect(step['continue-on-error']).toBeUndefined()
  }
  for(const lane of ['native-league-browser','native-match-readiness-browser','native-tournament-browser']){
   const job=jobs[lane],build=job.steps.findIndex(step=>step.run==='npm run build:bundled --prefix mobile'),test=job.steps.findIndex(step=>step.run?.includes('npx playwright test '))
   expect(build).toBeGreaterThan(-1);expect(test).toBeGreaterThan(build)
   expect(job['timeout-minutes']).toBe(lane==='native-match-readiness-browser'?20:30)
  }
 })

 it('keeps schedule links and connected SQL with the complete Match Day readiness suite',()=>{
  const readiness=jobs['native-match-readiness-browser'],league=jobs['native-league-browser']
  expect(readiness.name).toBe('Native Match Day readiness')
  for(const config of ['tests/playwright.schedule-confirmation.config.ts','tests/playwright.schedule-roundtrip.config.ts']){
   const matches=steps.filter(step=>step.run?.includes('--config='+config))
   expect(matches,config).toHaveLength(1)
   expect(readiness.steps).toContain(matches[0])
   expect(matches[0].run).not.toMatch(/--(?:grep|grep-invert|shard|workers|retries|timeout)\b/)
   expect(matches[0].if).toBeUndefined()
  }
  expect(league.steps.some(step=>step.run?.includes('mobile-competition-readiness.e2e.ts'))).toBe(false)
  const artifacts=readiness.steps.filter(step=>step.uses==='actions/upload-artifact@v6')
  expect(artifacts).toHaveLength(1)
  expect(artifacts[0].with).toEqual({name:'schedule-confirmation-ui-fixtures-${{ github.sha }}',path:'.next/competitions-results/**/round-*.png\n.next/competitions-results/**/practice-confirmation-*.png\n.next/competitions-results/**/native-confirmation-*.png\n.next/schedule-confirmation-results/**/*.png\n.next/schedule-roundtrip-results/**/*.png\n.next/tournament-event-day-results/**/*.png\n.next/tournament-result-match-results/**/*.png\n','if-no-files-found':'ignore','retention-days':3})
  expect(artifacts[0].if).toBe('always()')
 })

 it('retains the existing diagnostic images and bounded retention on failure',()=>{
  const paths=['tournaments-results/**/tournaments-*.png','tournaments-chromium-results/**/tournaments-*.png','competitions-results/**/competitions-*.png','import-corrections-results/**/import-corrections-*.png','native-insights-results/**/native-insights-*.png','lab-scoreboard-results/**/lab-scoreboard-*.png','chat-experience-results/**/chat-experience-*.png','chat-poll-results/**/chat-poll-*.png','playwright-results/**/apple-membership-*.png','playwright-results/**/google-membership-*.png','captain-workspace-results/**/*.png']
  for(const path of paths){
   const matching=steps.filter(step=>step.uses==='actions/upload-artifact@v6'&&String(step.with?.path).trim().split('\n').includes('.next/'+path))
   expect(matching,path).toHaveLength(1)
   expect(matching[0].if).toBe('always()')
   expect(matching[0].with).toMatchObject({'retention-days':3,'if-no-files-found':'ignore'})
  }
 })

 it('keeps Verify and Schema Audit as real checks with their established entry points',()=>{
  for(const key of ['verify','tiq-schema-audit']){
   expect(jobs[key].if).toBeUndefined();expect(jobs[key]['continue-on-error']).toBeUndefined()
   for(const step of jobs[key].steps)expect(step['continue-on-error']).toBeUndefined()
  }
  expect(jobs.verify.steps.some(step=>step.run==='npm run verify')).toBe(true)
  expect(jobs['tiq-schema-audit'].steps.some(step=>step.run==='npm run db:audit:tiq')).toBe(true)
 })
})
