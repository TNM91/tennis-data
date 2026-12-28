import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {expect} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {POST} from '../../../app/api/mobile/family/alerts/route'
import {readGuardianAlert,type GuardianDeviceAction} from '../../guardian-alert'
import type {Database} from './isolated-school-services'

// Load just the production registration and eligibility definitions into the
// isolated auth fixture. The separate upgrade rehearsal uses the full schema.
export async function installGuardianDevices(db:Database){
 const sql=(file:string)=>readFile('supabase/migrations/'+file+'.sql','utf8')
 await db.query('create table private.native_chat_hit_reminders(id uuid primary key,due_at timestamptz)')
 for(const [file,stop] of [
  ['20261114000700_native_chat_hit_push','create function public.claim_native_hit_push'],
  ['20261119000100_native_coach_activity','create table private.native_coach_activity_notices']
 ]){
  const migration=await sql(file)
  expect(migration).toContain(stop)
  await db.query(migration.split(stop)[0]+'commit;')
 }
 await db.query(await sql('20261127000100_android_activity_push'))
 const social=await sql('20261224000700_native_social_permissions')
 const start=social.indexOf('create function public.native_eligible_recipients')
 expect(start).toBeGreaterThan(0)
 await db.query(social.split('create or replace function private.native_player_chat_visible')[0]+social.slice(start))
 await db.query(await sql('20261228000100_guardian_device_alerts'))
}

export type Delivery={recipient:string;href:string;aps:{alert:{title:string;body:string};sound:string}}
export type Journey={
  settings:(owner:string,action:GuardianDeviceAction,scope:string)=>Promise<{enabled:boolean;scope:string}>
  tap:()=>Promise<string>
  revoked:()=>Promise<void>
}

export async function guardianJourney(admin:SupabaseClient,guardian:string,session:string,other:string,
 flush:()=>Promise<{apple:Delivery[];android:Delivery[]}>):Promise<Journey>{
 const register=async(android:boolean)=>{
  const installationId=randomUUID(),secret=randomBytes(32).toString('hex')
  const {data,error}=await admin.rpc(android?'bind_native_android_activity_push':'bind_native_hit_push',{
   p_installation:installationId,p_secret_hash:createHash('sha256').update(secret).digest('hex'),
   p_profile:guardian,p_token:randomBytes(32).toString('hex'),p_enabled:true,p_coach_activity:true
  }).retry(false)
  expect(error).toBeNull()
  expect(data).toBe(true)
  return async(action:GuardianDeviceAction,target:string,token=session,status=200)=>{
   const response=await POST(new Request('https://tennis.invalid/api/mobile/family/alerts',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({installationId,secret,action,target})
   }))
   expect(response.status,action).toBe(status)
   expect(response.headers.get('cache-control')).toMatch(/private.*no-store/)
   const result=await response.json()
   if(status===200)expect(result).toMatchObject({owner:guardian,ok:true})
   else expect(result).toEqual({ok:false})
   return result
  }
 }
 const apple=await register(false),android=await register(true)
 let link='',key=''
 return {
  async settings(owner,action,scope){
   expect(owner).toBe(guardian)
   if(!link){
    link=scope
    expect(await flush()).toEqual({apple:[],android:[]})
    await apple('enable',scope,other,403)
    await apple('enable',scope,'invalid',401)
    expect((await android('read',link)).enabled).toBe(false)
   }
   expect(scope).toBe(link)
   const state=await apple(action,scope)
   if(action==='disable'){
    expect((await android('read',link)).enabled).toBe(false)
    expect((await android('enable',link)).enabled).toBe(true)
   }
   return {scope:state.scope,enabled:state.enabled}
  },
  async tap(){
   const deliveries=await flush()
   expect(deliveries.apple).toHaveLength(1)
   expect(deliveries.android).toHaveLength(1)
   const [ios,droid]=[deliveries.apple[0],deliveries.android[0]]
   for(const alert of [ios,droid]){
    expect(alert.aps).toEqual({alert:{title:'TenAceIQ',body:'Open the app to review an update.'},sound:'default'})
    expect(alert.href).not.toContain(link)
   }
   key=readGuardianAlert(ios,guardian)!
   const androidKey=readGuardianAlert(droid,guardian)!
   expect(androidKey).not.toBe(key)
   await apple('open',androidKey,session,403)
   await apple('open',key,other,403)
   expect((await android('open',androidKey)).scope).toBe(link)
   const opened=await apple('open',key)
   expect(opened.scope).toBe(link)
   return opened.scope
  },
  async revoked(){
   expect(key).toBeTruthy()
   await apple('open',key,session,403)
   await apple('read',link,session,403)
  }
 }
}
