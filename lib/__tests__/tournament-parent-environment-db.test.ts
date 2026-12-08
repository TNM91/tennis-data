import { afterAll,afterEach,beforeAll,beforeEach,expect,it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { googleOrganizerDb } from '../../tests/fixtures/google-organizer-db'

const owner='8a000000-0000-4000-8000-000000000001'
const other='8a000000-0000-4000-8000-000000000002'
const root='tiq-native-event-8a000000-0000-4000-8000-000000000003'
const child='tiq-native-division-8a000000-0000-4000-8000-000000000004'
const fix='20261208000200_tournament_parent_purchase_environment'
let fixture:Awaited<ReturnType<typeof googleOrganizerDb>>
let fixSql:string
beforeAll(async()=>{
  fixture=await googleOrganizerDb(true,{parentEnvironment:false})
  // Run the exact migration body inside each test's rollback transaction.
  fixSql=(await readFile('supabase/migrations/'+fix+'.sql','utf8')).replaceAll('\r\n','\n').replace('begin;\n','').replace(/\ncommit;\n$/,'\n')
},30000)
const applyFix=()=>fixture.db.exec(fixSql)
beforeEach(async()=>{
  await fixture.db.exec('begin')
  for(const id of [owner,other]){
    await fixture.db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,id+'@example.test'])
    await fixture.db.query("insert into public.profiles(id,email,role) values($1,$2,'member')",[id,id+'@example.test'])
  }
})
afterEach(async()=>{await fixture.db.exec('rollback')})
afterAll(async()=>{await fixture.close()})
async function parent(environment='Production'){
  await fixture.db.query(`insert into public.tiq_tournaments(id,name,format,entrant_type,status,is_event,created_by_user_id,updated_by_user_id,starts_on,location_label,event_theme,registration_email,event_details,is_public,native_purchase_environment)
    values($1,'Parent test open','single_elimination','players','draft',true,$2,$2,'2099-01-16','Sample club','classic','organizer@example.test','{"timeZone":"UTC"}',$3,$4)`,[root,owner,environment==='Production',environment])
}
async function division(environment='Production',actor=owner){
  return (await fixture.db.query(`insert into public.tiq_tournaments(id,event_id,name,format,entrant_type,status,created_by_user_id,updated_by_user_id,starts_on,location_label,is_public,native_purchase_environment)
    values($1,$2,'Singles','single_elimination','players','draft',$3,$3,'2099-02-01','Not inherited yet',false,$4)
    returning starts_on::text,location_label,event_theme,registration_email,event_details,is_public,native_purchase_environment`,[child,root,actor,environment])).rows[0]
}
async function rejected(run:()=>Promise<unknown>,code:string){
  await fixture.db.exec('savepoint expected_failure')
  await expect(run()).rejects.toMatchObject({code})
  await fixture.db.exec('rollback to savepoint expected_failure;release savepoint expected_failure')
}
it('reproduces the deployed restricted-record failure and preserves parent metadata after the fix',async()=>{
  await parent()
  await rejected(()=>division(),'42703')
  await applyFix()
  expect(await division()).toMatchObject({starts_on:'2099-01-16',location_label:'Sample club',event_theme:'classic',registration_email:'organizer@example.test',event_details:{timeZone:'UTC'},is_public:true,native_purchase_environment:'Production'})
  await fixture.db.query("update public.tiq_tournaments set location_label='Updated sample club' where id=$1",[root])
  expect((await fixture.db.query('select location_label from public.tiq_tournaments where id=$1',[child])).rows[0]).toEqual({location_label:'Updated sample club'})
})
it('keeps Sandbox divisions private and rejects another environment or organizer',async()=>{
  await parent('Sandbox')
  await applyFix()
  await rejected(()=>division('Production'),'23514')
  await rejected(()=>division('Sandbox',other),'P0001')
  expect(await division('Sandbox')).toMatchObject({is_public:false,native_purchase_environment:'Sandbox',location_label:'Sample club'})
})
it('stops on an unexpected parent lookup instead of replacing a changed trigger',async()=>{
  const original=(await fixture.db.query<{source:string}>("select pg_get_functiondef('public.validate_tournament_event_division()'::regprocedure) as source")).rows[0].source
  const changed=original.replace('event_details, is_public','event_details, is_public /* changed lookup */')
  expect(changed).not.toBe(original)
  await fixture.db.exec(changed)
  await fixture.db.exec('savepoint expected_drift')
  await expect(applyFix()).rejects.toThrow('Tournament parent validation changed')
  await fixture.db.exec('rollback to savepoint expected_drift;release savepoint expected_drift')
  expect((await fixture.db.query<{source:string}>("select pg_get_functiondef('public.validate_tournament_event_division()'::regprocedure) as source")).rows[0].source).toBe(changed)
})
