import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const owner = '10000000-0000-4000-8000-000000000001'
const other = '10000000-0000-4000-8000-000000000002'
const event = '10000000-0000-4000-8000-000000000003'
const revision = '10000000-0000-4000-8000-000000000004'
const token = '10000000-0000-4000-8000-000000000005'
const secondToken = '10000000-0000-4000-8000-000000000006'
const signed = '2026-12-07T12:00:00Z'
const db = new PGlite()
const migration = async (name: string) => db.exec(await readFile(new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8'))
const rpc = async (sql: string, parameters: unknown[] = []) =>
  (await db.query<{ result: Record<string, unknown> }>('select public.' + sql + ' result', parameters)).rows[0].result
const checkout = (kind: string, environment = 'Sandbox', action = 'prepare', attempt = token, actor = owner) => kind === 'league'
  ? rpc('native_league_checkout($1,$2,$3,$4,$5,$6)', [actor,event,environment,action,attempt,revision])
  : rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)', [actor,event,environment,action,attempt,revision,revision])
const settle = (kind: string, environment = 'Sandbox', revoked = false, timestamp = signed, attempt = token,
  actor: string | null = owner, target: string | null = event, transaction = '1001') => kind === 'league'
  ? rpc('complete_native_league_purchase($1,$2,$3,$4,$5,$6,$7)', [actor,target,attempt,environment,transaction,timestamp,revoked])
  : rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,$6,$7)', [actor,attempt,environment,transaction,timestamp,revoked,target])
const authenticated = async (actor: string | null) => {
  await db.exec(actor ? 'set role authenticated' : 'set role anon')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor ?? ''])
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema private;
    create table auth.users(id uuid primary key);
    create table public.account_deletion_requests(account_id uuid,automatic_consent boolean not null default false);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated;
    create function public.can_run_club_competition(uuid) returns boolean language sql stable as $$select false$$;
    create function public.has_current_league_access(uuid) returns boolean language sql stable as $$select false$$;
    create function public.has_current_full_court_access(uuid) returns boolean language sql stable as $$select false$$;
    create function public.apple_purchase_account(uuid) returns jsonb language sql as $$select '{"sandboxEnabled":true}'::jsonb$$;
    create table public.tiq_leagues(id text primary key,league_name text,league_format text,season_label text,
      season_status text not null default 'draft',location_label text,starts_on text,ends_on text,schedule_time_zone text,
      max_weeks integer,is_public boolean not null default false,created_by_user_id uuid,updated_by_user_id uuid,
      teams text[] not null default '{}',players text[] not null default '{}',
      constraint tiq_leagues_team_vs_individual_check check(season_status='draft' or cardinality(teams)>0 or cardinality(players)>0));
    alter table public.tiq_leagues enable row level security;
    create policy fixture_read_leagues on public.tiq_leagues for select to anon,authenticated using(true);
  `)
  await migration('20260524000100_create_tiq_tournaments')
  await db.exec('alter table public.tiq_tournaments add column club_id uuid')
  for (const name of ['20260525000100_add_tiq_tournament_schedule',
    '20261007000100_tournament_event_divisions','20261114001200_native_tournament_drafts',
    '20261114001300_native_tournament_desk','20261114001400_native_tournament_setup_settings',
    '20261114001500_native_tournament_publication']) await migration(name)
  await db.exec('create table private.native_tournament_rehearsals(owner_id uuid,event_id uuid)')
  await migration('20261115000200_tournament_checkout_cancellation')
  await migration('20261115000500_native_league_drafts')
  await migration('20261115000600_native_league_checkout')
  await migration('20261201000200_apple_sandbox_league_preparation')
  await migration('20261207000100_private_sandbox_publication')
  await db.exec(`grant select on public.tiq_leagues,public.tiq_tournaments to anon,authenticated;
    create policy fixture_read_tournaments on public.tiq_tournaments for select to anon,authenticated using(true)`)
}, 30000)

beforeEach(async () => {
  await db.exec('begin')
  await db.query('insert into auth.users values ($1),($2)', [owner,other])
  await db.query('insert into private.native_league_drafts values ($1,$2,$3)', [owner,event,JSON.stringify({
    name:'Private test season',format:'team',startsOn:'2099-06-06',weeks:8,location:'Sample Tennis Club',timeZone:'America/Chicago',
  })])
  await db.query('insert into private.native_tournament_setups(owner_id,id,draft,settings,settings_revision) values($1,$2,$3,$4,$5)',
    [owner,event,JSON.stringify({name:'Private test open',date:'2099-06-06',venue:'Sample Tennis Club'}),JSON.stringify({
      timeZone:'America/Chicago',registrationClosesOn:'2099-06-04',divisions:[
        {name:'Singles',discipline:'singles',format:'single_elimination'},
        {name:'Doubles',discipline:'doubles',format:'round_robin'},
      ],
    }),revision])
  await db.exec('set role service_role')
})
afterEach(async () => { await db.exec('rollback; reset role') })
afterAll(async () => { await db.close() })

for (const kind of ['league','tournament']) {
  const table = kind === 'league' ? 'tiq_leagues' : 'tiq_tournaments'
  it(kind + ': activates exactly one private Sandbox workspace, with caller-bound reads', async () => {
    expect(await checkout(kind)).toMatchObject({state:'pending',start:true})
    expect(await settle(kind,'Sandbox',false,signed,token,other)).toEqual({code:'missing'})
    expect(await settle(kind,'Sandbox',false,signed,token,owner,revision)).toEqual({code:'missing'})
    expect(await settle(kind,'Production')).toEqual({code:'missing'})
    const paid = await settle(kind)
    expect(paid).toMatchObject({state:'paid',token,publicId:null,privateId:expect.stringMatching(kind === 'league' ? /^tiq-native-league-/ : /^tiq-native-event-/)})
    expect(await settle(kind)).toEqual(paid)
    expect(await checkout(kind,'Sandbox','status')).toEqual(paid)
    await db.exec('reset role')
    const stored = await db.query<Record<string,unknown>>('select id,is_public,native_purchase_environment,created_by_user_id from ' + table)
    expect(stored.rows).toHaveLength(kind === 'league' ? 1 : 3)
    expect(stored.rows.every(row => row.is_public === false && row.native_purchase_environment === 'Sandbox' && row.created_by_user_id === owner)).toBe(true)
    for (const actor of [other,null]) {
      await authenticated(actor)
      expect((await db.query('select id from ' + table)).rows).toEqual([])
      expect(await rpc('can_read_native_sandbox_competition($1,$2)', [kind,paid.privateId])).toBe(false)
    }
    await authenticated(owner)
    expect((await db.query('select id from ' + table)).rows).toHaveLength(stored.rows.length)
    expect((await db.query('select id from ' + table + ' where is_public')).rows).toEqual([])
    await expect(settle(kind)).rejects.toThrow(/permission denied/)
  })

  it(kind + ': refunds close private access and stale or duplicate receipts cannot reopen it', async () => {
    await checkout(kind)
    const paid = await settle(kind)
    expect(await settle(kind,'Sandbox',true,'2026-12-08T12:00:00Z')).toMatchObject({state:'refunded',publicId:null,privateId:paid.privateId})
    expect(await settle(kind)).toMatchObject({state:'refunded'})
    expect(await settle(kind,'Sandbox',false,'2026-12-08T12:00:00Z')).toMatchObject({state:'refunded'})
    await authenticated(owner)
    expect((await db.query('select id from ' + table)).rows).toEqual([])
    expect(await rpc('can_read_native_sandbox_competition($1,$2)', [kind,paid.privateId])).toBe(false)
    await db.exec('reset role')
    expect((await db.query('select id from ' + table + ' where is_public')).rows).toEqual([])
    expect((await db.query('select id from ' + table)).rows).toHaveLength(kind === 'league' ? 1 : 3)
  })

  it(kind + ': reserves the environment before checkout and never repurposes a test workspace', async () => {
    await checkout(kind)
    expect(await checkout(kind,'Production','prepare',secondToken)).toEqual({code:'conflict'})
    const paid = await settle(kind)
    expect(await checkout(kind,'Production','prepare',secondToken)).toEqual({code:'conflict'})
    await db.exec('reset role')
    await expect(db.query('update ' + table + ' set is_public=true where id=$1', [paid.privateId])).rejects.toThrow(/sandbox_.*_are_private/)
  })

  it(kind + ': preserves ordinary Production publication and refund handling', async () => {
    await checkout(kind,'Production')
    const paid = await settle(kind,'Production')
    expect(paid).toMatchObject({state:'paid',publicId:expect.any(String)})
    expect(await checkout(kind,'Sandbox','prepare',secondToken)).toEqual({code:'conflict'})
    await db.exec('reset role')
    expect((await db.query('select id from ' + table + " where is_public and native_purchase_environment='Production'")).rows).toHaveLength(kind === 'league' ? 1 : 3)
    await db.exec('set role service_role')
    expect(await settle(kind,'Production',true,'2026-12-08T12:00:00Z')).toMatchObject({state:'refunded'})
    await db.exec('reset role')
    expect((await db.query('select id from ' + table + ' where is_public')).rows).toEqual([])
  })

  it(kind + ': preserves cancellation, unknown-token rejection and deletion guards', async () => {
    expect(await checkout(kind,'Sandbox','cancel')).toEqual({state:'ready'})
    expect(await checkout(kind)).toEqual({state:'ready'})
    expect(await settle(kind)).toEqual({code:'conflict'})
    expect(await settle(kind,'Sandbox',false,signed,secondToken)).toEqual({code:'missing'})
    expect(await checkout(kind,'Sandbox','prepare',secondToken)).toMatchObject({start:true})
    await db.exec('reset role')
    await db.query('insert into account_deletion_requests values($1,true)', [owner])
    await db.exec('set role service_role')
    expect(await settle(kind,'Sandbox',false,signed,secondToken)).toEqual({code:'forbidden'})
    await db.exec('reset role')
    expect((await db.query('select id from ' + table)).rows).toEqual([])
  })

  it(kind + ': recovers an earlier verified paid Sandbox receipt without duplicating its workspace', async () => {
    await checkout(kind)
    await db.exec('reset role')
    const purchases = kind === 'league' ? 'native_league_purchases' : 'native_tournament_purchases'
    const state = kind === 'league' ? 'state' : 'status'
    await db.query('update private.' + purchases + ' set ' + state + "='paid',transaction_id='1001',signed_at=$1 where token=$2", [signed,token])
    await db.exec('set role service_role')
    const paid = await settle(kind)
    expect(paid).toMatchObject({state:'paid',publicId:null,privateId:expect.any(String)})
    expect(await settle(kind)).toEqual(paid)
    await db.exec('reset role')
    expect((await db.query('select id from ' + table)).rows).toHaveLength(kind === 'league' ? 1 : 3)
  })

  it(kind + ': keeps the test environment immutable even for privileged writes', async () => {
    await checkout(kind)
    const paid = await settle(kind)
    await db.exec('reset role')
    await expect(db.query('update ' + table + " set native_purchase_environment='Production' where id=$1", [paid.privateId]))
      .rejects.toThrow(/native_purchase_environment_is_immutable/)
  })

  it(kind + ': does not grant access from a Sandbox marker without a verified paid purchase', async () => {
    await checkout(kind)
    const paid = await settle(kind)
    await db.exec('reset role')
    const purchases = kind === 'league' ? 'native_league_purchases' : 'native_tournament_purchases'
    await db.query('delete from private.' + purchases + ' where token=$1', [token])
    await authenticated(owner)
    expect(await rpc('can_read_native_sandbox_competition($1,$2)', [kind,paid.privateId])).toBe(false)
    expect((await db.query('select id from ' + table)).rows).toEqual([])
  })
}
