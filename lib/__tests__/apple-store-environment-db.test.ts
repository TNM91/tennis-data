import {expect,it} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222'

it('keeps store environment selection service-only, token-bound, and isolated from live purchase history',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function public.is_admin() returns boolean language sql stable as $$select false$$;
   create table profiles(id uuid primary key,player_plus_subscription_active boolean default false,coach_subscription_active boolean default false,coach_subscription_status text,coach_access_expires_at timestamptz);
   create table account_deletion_requests(account_id uuid,automatic_consent boolean);
   insert into auth.users values('${owner}'),('${other}');insert into profiles(id) values('${owner}'),('${other}');
   grant usage on schema public,auth to anon,authenticated,service_role;`)
  for(const file of ['20261028000300_apple_purchase_records.sql','20261114001100_apple_pro_membership.sql','20261201000100_apple_store_environment_access.sql'])
   await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'))
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role)
   await expect(db.query("select apple_purchase_access_for_environment($1,'Sandbox')",[owner])).rejects.toThrow()
   await expect(db.query('select apple_purchase_confirm_sandbox($1,$2)',[owner,other])).rejects.toThrow()
   await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const account=(await db.query<{r:{accountToken:string}}>('select apple_purchase_account($1,true) r',[owner])).rows[0].r
  await db.exec('reset role')
  await db.query(`insert into tenaceiq_private.apple_memberships
   (environment,original_transaction_id,owner_id,account_token,transaction_id,product_id,expires_at,signed_at,status,revoked,upgraded)
   values ('Sandbox','1001',$1,$2,'1002','com.tenaceiq.app.pro.monthly',now()+interval '1 day',now(),1,false,false),
          ('Production','2001',$1,$2,'2002','com.tenaceiq.app.captain.monthly',now()+interval '1 day',now(),1,false,false)`,[owner,account.accountToken])
  await db.exec('set role service_role')
  const access=async(environment:string)=>(await db.query<{r:{ownerId:string;proExpiresAt:string|null;captainExpiresAt:string|null}|null}>('select apple_purchase_access_for_environment($1,$2) r',[owner,environment])).rows[0].r
  const confirm=async(who:string|null,token:string|null)=>(await db.query<{r:boolean}>('select apple_purchase_confirm_sandbox($1,$2) r',[who,token])).rows[0].r
  expect(await access('Sandbox')).toMatchObject({ownerId:owner,proExpiresAt:null,captainExpiresAt:null})
  expect(await access('Production')).toMatchObject({proExpiresAt:null,captainExpiresAt:expect.any(String)})
  expect(await access('Other')).toBeNull()
  expect(await confirm(null,account.accountToken)).toBe(false)
  expect(await confirm(other,account.accountToken)).toBe(false)
  expect(await confirm(owner,other)).toBe(false)
  expect(await confirm(owner,account.accountToken)).toBe(true)
  expect(await access('Sandbox')).toMatchObject({proExpiresAt:expect.any(String)})
  expect(await access('Production')).toMatchObject({proExpiresAt:null})
  await db.exec('reset role')
  expect((await db.query('select environment from tenaceiq_private.apple_memberships')).rows).toEqual([{environment:'Sandbox'},{environment:'Production'}])
  await db.query('insert into account_deletion_requests values($1,true)',[owner]);await db.exec('set role service_role')
  expect(await confirm(owner,account.accountToken)).toBe(false)
  expect(await access('Production')).toMatchObject({captainExpiresAt:null})
 }finally{await db.close()}
},30000)
