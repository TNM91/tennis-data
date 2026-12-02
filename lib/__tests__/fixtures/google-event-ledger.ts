import { readFile } from 'node:fs/promises'
import type { SupabaseClient } from '@supabase/supabase-js'
import { googleLedgerFixture } from './google-purchase-ledger'
import { GOOGLE_PLAY_PRODUCTS } from '../../google-play-products'

export const eventOwner = '11111111-1111-4111-8111-111111111111'
export const eventOther = '22222222-2222-4222-8222-222222222222'
export const eventTarget = '33333333-3333-4333-8333-333333333333'
export const eventRevision = '44444444-4444-4444-8444-444444444444'
export const eventAttempt = '55555555-5555-4555-8555-555555555555'
export const eventCancelKey = '66666666-6666-4666-8666-666666666666'
export const eventOperation = '77777777-7777-4777-8777-777777777777'
export const leagueDetails = { name: 'Private Google League', format: 'team', location: 'Northside Tennis', startsOn: '2099-06-01', weeks: 8, timeZone: 'America/Chicago' }
export const tournamentDetails = { name: 'Private Google Open', date: '2099-06-08', venue: 'Northside Tennis', division: 'Open Doubles', discipline: 'doubles', format: 'round_robin' }
export const tournamentSettings = { registrationClosesOn: '2099-06-06', timeZone: 'America/Chicago', divisions: [{ id: eventRevision, name: 'Open Doubles', discipline: 'doubles', format: 'round_robin' }] }

export async function googleEventLedgerFixture() {
  const f = await googleLedgerFixture()
  try {
    await f.db.exec('reset role; create schema private; revoke all on schema private from public,anon,authenticated,service_role;')
    for (const name of ['20261115000500_native_league_drafts', '20261114001200_native_tournament_drafts', '20261114001300_native_tournament_desk', '20261114001400_native_tournament_setup_settings', '20261202004000_google_event_delivery']) {
      await f.db.exec(await readFile(new URL('../../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8'))
    }
    await f.db.exec('set role service_role')
    const account = await f.enable()
    await f.rpc('save_native_league_draft', [eventOwner, null, eventTarget, leagueDetails])
    await f.rpc('save_native_tournament_draft', [eventOwner, null, eventTarget, tournamentDetails])
    await f.rpc('prepare_native_tournament', [eventOwner, eventTarget])
    await f.rpc('save_native_tournament_settings', [eventOwner, eventTarget, null, eventRevision, tournamentSettings])
    const service = {
      async rpc(name: string, args: Record<string, unknown> = {}) {
        const keys = Object.keys(args), parameters = keys.map((key, index) => key + '=>$' + (index + 1)).join(',')
        try { return { data: (await f.db.query<{ r: unknown }>('select public.' + name + '(' + parameters + ') r', keys.map(key => args[key]))).rows[0].r, error: null } }
        catch { return { data: null, error: { code: 'database_unavailable' } } }
      },
    } as unknown as SupabaseClient
    function checkout(kind: 'league' | 'tournament', action = 'prepare', attempt = eventAttempt, cancelKey = eventCancelKey, target = eventTarget, owner = eventOwner, expected = kind === 'league' ? eventTarget : eventRevision) {
      return f.rpc('google_event_checkout', [owner, GOOGLE_PLAY_PRODUCTS.find(product => product.kind === kind)!.id, target, action, expected, attempt, cancelKey])
    }
    return { ...f, account, service, checkout }
  } catch (error) {
    await f.db.close()
    throw error
  }
}
