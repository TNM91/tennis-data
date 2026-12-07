import { isLeagueDraftRevision } from './native-league-draft-contract'

/** Row access also requires the paid-owner RLS policy. A client flag is never a receipt. */
export function isOwnedSandboxWorkspace(row: Record<string, unknown>, owner: string) {
  return isLeagueDraftRevision(owner) && row.created_by_user_id === owner &&
    row.native_purchase_environment === 'Sandbox' && row.is_public === false
}

/** Keep discovery public. Use only for an authenticated owner's selected or owned competitions. */
export function includeOwnedSandboxWorkspace(query: {
  or(filter: string): unknown
  eq(column: string, value: boolean): unknown
}, owner: string) {
  if (isLeagueDraftRevision(owner)) {
    query.or('is_public.eq.true,and(native_purchase_environment.eq.Sandbox,created_by_user_id.eq.' + owner + ')')
  } else query.eq('is_public', true)
}
