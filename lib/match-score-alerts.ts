import { updateId } from './native-updates-contract'

export const scorePushHeader = 'X-TenAceIQ-Score-Alerts'
export const scoreTitles = {
  report: 'Court score to review',
  returnScore: 'Check your court score',
  approve: 'Court score approved',
} as const
export type ScoreAlertKind = keyof typeof scoreTitles

export function scoreAlertKind(title: string) {
  return (Object.keys(scoreTitles) as ScoreAlertKind[]).find(kind => scoreTitles[kind] === title)
}

// Resolve a single inbox record under the current session. The device never
// needs a team name, score, player ID or court assignment in the payload.
export function scorePushHref(notice: string) {
  if (!updateId(notice)) throw Error('Invalid Match Day update')
  return '/mylab?matchScoreNotice=' + notice
}
export function readScorePush(data: unknown, owner: string): string | null {
  const row = data && typeof data === 'object' ? data as Record<string, unknown> : {}
  if (!updateId(owner) || row.recipient !== owner || typeof row.href !== 'string') return null
  const notice = row.href.slice('/mylab?matchScoreNotice='.length)
  return updateId(notice) && row.href === scorePushHref(notice) ? notice : null
}
