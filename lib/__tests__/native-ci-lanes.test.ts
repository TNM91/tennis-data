import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

type Step={name?:string;run?:string;uses?:string;if?:string;env?:Record<string,string>;with?:Record<string,string|number>;'continue-on-error'?:boolean}
type MatrixRow={name:string;suite:string;browsers:string;project?:string;workers?:number;shard?:string;navigation_group?:string}
type Job={name:string;steps:Step[];'runs-on':string;'timeout-minutes':number;if?:string;needs?:unknown;'continue-on-error'?:boolean;strategy?:{'fail-fast':boolean;matrix:{include:MatrixRow[]}}}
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
  expect(job['runs-on']).toBe('ubuntu-24.04');expect(job['timeout-minutes']).toBe(25)
  expect(job.strategy?.['fail-fast']).toBe(false)
  expect(job.if).toBeUndefined();expect(job['continue-on-error']).toBeUndefined()
  const checks=job.steps.filter(step=>step.if==="matrix.suite == 'navigation'"&&step.run)
  expect(checks).toHaveLength(1)
  expect(checks[0].run).toBe('npx playwright test --config=tests/playwright.native-navigation.config.ts --project="$PLAYWRIGHT_PROJECT" --workers="$PLAYWRIGHT_WORKERS" --shard="$PLAYWRIGHT_SHARD" --output=.next/navigation-results --reporter=list,github')
  expect(checks[0].env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4283',PLAYWRIGHT_PROJECT:'${{ matrix.project }}',PLAYWRIGHT_WORKERS:'${{ matrix.workers }}',PLAYWRIGHT_SHARD:'${{ matrix.shard }}',PLAYWRIGHT_NAVIGATION_GROUP:'${{ matrix.navigation_group }}'})
  for(const step of job.steps)expect(step['continue-on-error']).toBeUndefined()
 })

 it('keeps every ungrouped phone suite exactly once with both engines and its original isolated origin',()=>{
  for(const [file,lane,port]of suites){
   const matching=steps.filter(step=>step.run?.includes('tests/e2e/'+file))
   expect(matching,file).toHaveLength(1)
   expect(jobs[lane].steps).toContain(matching[0])
   expect(matching[0].run).toContain('--project=mobile-chrome')
   expect(matching[0].run).toContain('--project=mobile-webkit')
   expect(matching[0].run).not.toMatch(/--(?:grep|grep-invert|shard|workers)\b/)
   expect(matching[0].env?.PLAYWRIGHT_BASE_URL).toBe('http://127.0.0.1:'+port)
  }
  expect(steps.filter(step=>step.run==='npm run test:e2e:captain-week')).toHaveLength(1)
  expect(steps.filter(step=>step.run?.includes('node mobile/scripts/app-lock-ui-smoke.mjs'))).toHaveLength(1)
 })

 it('keeps complete tournament coverage in complementary existing jobs without adding a release gate',()=>{
  const config='--config=tests/playwright.native-tournaments.config.ts',matching=steps.filter(step=>step.run?.includes(config))
  expect(matching).toHaveLength(2)
  for(const [lane,group]of [['native-match-readiness-browser','event-day'],['native-tournament-browser','draw']]){
   const step=jobs[lane].steps.find(step=>step.run?.includes(config))!
   expect(step).toBeDefined();expect(step.env).toEqual({PLAYWRIGHT_BASE_URL:'http://127.0.0.1:4266',PLAYWRIGHT_TOURNAMENT_GROUP:group})
   expect(step.run).toContain('--project=mobile-chrome');expect(step.run).toContain('--project=mobile-webkit')
   expect(step.run).not.toMatch(/--(?:grep|grep-invert|shard|workers|retries|timeout)\b/)
   expect(step.if).toBeUndefined();expect(step['continue-on-error']).toBeUndefined();expect(jobs[lane]['timeout-minutes']).toBe(20)
  }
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
   expect(job['timeout-minutes']).toBe(20)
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
  expect(artifacts[0].with).toEqual({name:'schedule-confirmation-ui-fixtures-${{ github.sha }}',path:'.next/competitions-results/**/round-*.png\n.next/competitions-results/**/practice-confirmation-*.png\n.next/competitions-results/**/native-confirmation-*.png\n.next/schedule-confirmation-results/**/*.png\n.next/schedule-roundtrip-results/**/*.png\n.next/tournament-event-day-results/**/*.png\n','if-no-files-found':'ignore','retention-days':3})
  expect(artifacts[0].if).toBe('always()')
 })

 it('retains the existing diagnostic images and bounded retention on failure',()=>{
  const paths=['tournaments-results/**/tournaments-*.png','competitions-results/**/competitions-*.png','import-corrections-results/**/import-corrections-*.png','native-insights-results/**/native-insights-*.png','lab-scoreboard-results/**/lab-scoreboard-*.png','chat-experience-results/**/chat-experience-*.png','chat-poll-results/**/chat-poll-*.png','playwright-results/**/apple-membership-*.png','playwright-results/**/google-membership-*.png','captain-workspace-results/**/*.png']
  for(const path of paths){
   const matching=steps.filter(step=>step.uses==='actions/upload-artifact@v6'&&step.with?.path==='.next/'+path)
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
