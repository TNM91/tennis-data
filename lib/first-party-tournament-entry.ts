import type { SupabaseClient } from '@supabase/supabase-js'
import { isUsableNativeTournament, nativeTournamentEntryColumns, publishedNativeTournamentId, readTournamentEntryApprovals, tournamentEntryDigest, tournamentEntryPublication } from './native-tournament-approvals'
import { includeOwnedSandboxWorkspace, isOwnedSandboxWorkspace } from './native-sandbox-workspaces'
import { readTestflightTournament, testflightTournamentId } from './testflight-tournament'

type Publication = Record<string, unknown> & {id:string;event_id:string|null;is_event:boolean;name:string}

export async function loadTournamentEntryPublications(
  db: SupabaseClient,
  ids: string[],
  approvals = readTournamentEntryApprovals(),
  signal = AbortSignal.timeout(12000),
  owner = '',
) {
  const allowed = ids.filter(id => approvals.has(id) || publishedNativeTournamentId(id))
  const demo = owner && ids.includes(testflightTournamentId(owner))
    ? await readTestflightTournament(db, owner, nativeTournamentEntryColumns, signal) as Publication | null : null
  const fields = `${nativeTournamentEntryColumns},native_purchase_environment,created_by_user_id` as const
  const query = db.from('tiq_tournaments').select(fields)
    .in('id', allowed).in('status', ['open', 'scheduled', 'completed'])
  if(allowed.some(publishedNativeTournamentId))includeOwnedSandboxWorkspace(query, owner)
  else query.eq('is_public',true)
  const { data, error } = allowed.length ? await query.abortSignal(signal) : { data: [], error: null }
  if (error || !data || data.length > allowed.length) throw Error('Tournament entry details unavailable')
  const publications = new Map<string, Publication>(data.filter(row => allowed.includes(row.id) &&
    (row.is_public === true || isOwnedSandboxWorkspace(row, owner)) &&
    (isUsableNativeTournament(row, owner) || approvals.get(row.id) === tournamentEntryDigest(row)))
    .map(row => [row.id, tournamentEntryPublication(row) as Publication]))
  if (demo) publications.set(demo.id, demo)
  return publications
}
