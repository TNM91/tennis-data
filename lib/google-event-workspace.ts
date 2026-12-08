import { appleUuid } from './apple-purchase-contract'

/** Workspace isolation is independent of the store receipt's environment name. */
export function googleEventWorkspace(
  value: { publicId?: unknown; privateId?: unknown },
  environment: 'Test' | 'Production', kind: 'league' | 'tournament',
): string | null {
  const forbidden = environment === 'Test' ? value.publicId : value.privateId
  if (forbidden != null) throw Error('google_invalid_workspace')
  const id = environment === 'Test' ? value.privateId : value.publicId
  if (id == null) return null
  const prefix = kind === 'league' ? 'tiq-native-league-' : 'tiq-native-event-'
  if (typeof id !== 'string' || !id.startsWith(prefix) || !appleUuid(id.slice(prefix.length))) throw Error('google_invalid_workspace')
  return id
}
