import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

it('keeps private examples bounded while allowing a complete store review window',async()=>{
  const db=new PGlite()
  try {
    await db.exec(`create schema private; create schema auth;
      create table auth.users(id uuid primary key);
      create table public.tiq_tournaments(id text primary key);
      create table private.native_tournament_setups(owner_id uuid,id uuid,primary key(owner_id,id));`)
    const original=await readFile('supabase/migrations/20261115000100_private_tournament_trophy_rehearsal.sql','utf8')
    await db.exec(original.slice(original.indexOf('create table private.native_tournament_rehearsals'),original.indexOf('revoke all on private.native_tournament_rehearsals')))
    const owner='11111111-1111-4111-8111-111111111111', event='22222222-2222-4222-8222-222222222222'
    const key='tiq-native-event-74697166-6c74-4e10-8f11-000000000001'
    await db.query('insert into auth.users values($1)',[owner])
    await db.query('insert into tiq_tournaments values($1)',[key])
    await db.query('insert into private.native_tournament_setups values($1,$2)',[owner,event])
    const insert=(days:number)=>db.query(`insert into private.native_tournament_rehearsals(owner_id,event_id,event_key,expires_at)
      values($1,$2,$3,statement_timestamp()+($4::text||' days')::interval)`,[owner,event,key,days])
    await expect(insert(89)).rejects.toThrow(/check constraint/)
    await db.exec(await readFile('supabase/migrations/20261203000100_private_competition_demo_window.sql','utf8'))
    await insert(89)
    expect((await db.query('select count(*)::int as total from private.native_tournament_rehearsals')).rows).toEqual([{total:1}])
    await expect(db.exec("update private.native_tournament_rehearsals set expires_at=created_at+interval '91 days'")).rejects.toThrow(/demo_expiry_window/)
    await expect(db.exec("update private.native_tournament_rehearsals set expires_at=created_at")).rejects.toThrow(/demo_expiry_window/)
    expect((await db.query("select relrowsecurity as protected from pg_class where oid='private.native_tournament_rehearsals'::regclass")).rows).toEqual([{protected:true}])
    await db.exec("update private.native_tournament_rehearsals set created_at=now()-interval '2 days',expires_at=now()-interval '1 day'")
    expect((await db.query('select count(*)::int as total from private.native_tournament_rehearsals where expires_at>statement_timestamp()')).rows).toEqual([{total:0}])
  } finally {await db.close()}
})
