import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

/** Schema-only fixture plus real migrations; no production credentials or data. */
export async function sandboxCompetitionDb(options:{recover?:boolean;parentEnvironment?:boolean;metadataRead?:boolean}={}) {
  const db = new PGlite()
  const installed=JSON.parse(await readFile('tests/fixtures/deployed-organizer-migrations.json','utf8')) as {
    migrations:Record<string,{sha256:string;sql:string}>
  }
  const source = async (name: string) => {
    const archived=installed.migrations[name]
    let sql:string
    try{sql=await readFile('supabase/migrations/'+name+'.sql','utf8')}
    catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT'||!archived)throw error;sql=archived.sql}
    sql=sql.replaceAll('\r\n','\n')
    if(archived&&createHash('sha256').update(sql).digest('hex')!==archived.sha256)throw Error('Installed organizer fixture source changed: '+name)
    return sql
  }
  const migration = async (name: string) => {
    try { await db.exec(await source(name)) }
    catch (error) { throw new Error('Migration: ' + name + ': ' + (error instanceof Error ? error.message : String(error))) }
  }
  try {
    await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
    await db.exec("create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$")
    for(const name of ['20261028000100_native_account_requests','20261028000200_automated_account_erasure',
      '20261028000300_apple_purchase_records','20261028000400_apple_purchase_erasure_guard'])await migration(name)
    await db.exec("create function public.is_admin() returns boolean language sql stable security definer as $$select exists(select 1 from public.profiles where id=auth.uid() and role='admin')$$;create function public.can_run_club_competition(uuid) returns boolean language sql stable as $$select false$$;alter table public.api_rate_limits add unique(scope,key_hash,window_started_at)")
    const permissions = await source('20260815000100_prelaunch_entitlements_and_tournament_privacy')
    for (const name of ['consume_api_rate_limit','can_manage_tiq_tournament']) {
      const definition=permissions.slice(permissions.indexOf('create or replace function public.'+name))
      await db.exec(definition.slice(0,definition.indexOf('$$;',definition.indexOf('as $$'))+3))
    }
    await migration('20261030000100_native_tournament_registration')
    await db.exec(await readFile('tests/fixtures/sandbox-competition-bootstrap.sql','utf8'))
    for (const name of [
      '20260507174500_link_tiq_schedule_items_to_results',
      '20261113000200_native_first_party_league_entry','20261113000300_native_first_party_league_decisions',
      '20261113000400_native_first_party_league_schedule','20261113000500_native_league_schedule_notification_guard',
      '20261113000600_native_league_score_review',
      '20261113000700_native_league_score_outcomes','20261113000800_native_league_match_day',
      '20261113000900_native_league_score_attention','20261113001000_native_league_postponement',
      '20260902190000_archive_finished_team_seasons','20260902191500_reopen_tiq_league_when_schedule_changes',
      '20261115000800_native_published_league_operations','20261115000900_native_individual_league_scores',
      '20261115000500_native_league_drafts','20261115000600_native_league_checkout',
      '20261115000700_native_league_registration','20261115001000_native_league_entry_updates',
      '20261115001100_native_league_entry_rehearsals','20261115001200_native_league_match_day_rehearsals',
      '20261115001300_native_league_paired_match_day',
      '20261201000200_apple_sandbox_league_preparation',
      '20260524000100_create_tiq_tournaments','20260525000100_add_tiq_tournament_schedule',
      '20261007000100_tournament_event_divisions','20261007000300_fix_event_division_metadata_trigger',
      '20260525000500_create_tiq_tournament_entries',
      '20261112000800_native_first_party_tournament_entry',
      '20261113000100_native_testflight_tournament','20261114001200_native_tournament_drafts',
      '20261114001300_native_tournament_desk','20261114001400_native_tournament_setup_settings',
      '20261114001500_native_tournament_publication','20261114001600_native_tournament_draw_plan',
      '20261114001700_native_tournament_results','20261114001800_native_tournament_trophies',
      '20261115000100_private_tournament_trophy_rehearsal','20261115000200_tournament_checkout_cancellation',
      '20261115000300_native_tournament_schedule_updates','20261115000400_private_tournament_alert_rehearsal',
      '20261115001400_private_tournament_walkthrough','20261115001500_native_tournament_walkthrough_entry_names',
      '20261203000100_private_competition_demo_window',
    ]) await migration(name)
    const desk=await source('20261008000100_tournament_event_registration_desk')
    await db.exec('begin;'+desk.slice(desk.indexOf('create function public.save_')))
    for (const [name,marker] of [
      ['20261007000400_tournament_event_arrivals','alter table public.tiq_tournament_arrivals'],
      ['20261008000200_tournament_event_court_calling','alter table public.tiq_event_court_statuses'],
    ]) {
      const text=await source(name)
      await db.exec('begin;'+text.slice(text.indexOf(marker)))
    }
    for (const name of [
      '20261007000500_tournament_arrival_privileges','20261008000300_tournament_event_court_safeguards',
      '20261204000100_native_tournament_event_operations','20261204000200_native_league_weather_delay',
      '20261204000300_native_schedule_acknowledgements',
      '20261207000100_private_sandbox_publication','20261207000200_private_sandbox_organizer_tools',
      '20261207000300_private_sandbox_sample_entries',
    ]) await migration(name)
    // Install the real read policies over the schema-only snapshot. This makes
    // the integrated flow exercise caller-bound RLS, including result children.
    for(const name of ['20260507162000_require_tiq_league_entry_approval',
      '20260507170000_create_tiq_league_schedule_items','20260420000500_create_tiq_individual_results',
      '20260421000200_tiq_team_match_results']){
      const policies=(await source(name)).match(/create policy[\s\S]*?;/g)??[]
      for(const policy of policies.filter(value=>/for select/i.test(value))){
        const table=policy.match(/on public\.([a-z_]+)/)?.[1]
        if(!table)throw Error('Read policy table missing: '+name)
        await db.exec('alter table public.'+table+' enable row level security;grant select on public.'+table+' to anon,authenticated;'+policy)
      }
    }
    if(options.recover!==false)await migration('20261207000400_private_sandbox_recovery')
    if(options.parentEnvironment!==false)await migration('20261208000200_tournament_parent_purchase_environment')
    // Match deployed column permissions; a table-wide fixture grant concealed
    // the missing environment read permission and bypassed contact privacy.
    const grantsStart=permissions.indexOf('revoke select on table public.tiq_tournaments')
    const grantsEnd=permissions.indexOf('\nalter table public.profiles',grantsStart)
    if(grantsStart<0||grantsEnd<grantsStart)throw Error('Tournament column-grant baseline changed')
    await db.exec(permissions.slice(grantsStart,grantsEnd))
    await db.exec('grant select(event_id,is_event,event_details,registration_email) on public.tiq_tournaments to anon,authenticated')
    if(options.metadataRead!==false)await migration('20261208000300_native_tournament_environment_read')
    return { db, migration, close:()=>db.close() }
  } catch (error) {
    await db.close()
    throw error
  }
}
