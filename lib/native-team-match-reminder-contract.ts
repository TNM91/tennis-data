import {fixtureId} from './team-fixtures-contract'
import type {TeamRoomScope} from './team-room'

export const matchReminderLimit = 100
export type MatchReminderReview = {alreadySent: boolean; recipients: {id: string; name: string}[]}
export type MatchReminderSend = {requestId: string; recipientIds: string[]}

export function matchReminderScope(params: URLSearchParams) {
  const lineupVersion = params.get('lineupVersion')
  const keys = ['team', 'league', 'flight', 'matchReminder', ...(lineupVersion === null ? [] : ['lineupVersion'])]
  if ([...params].length !== keys.length || keys.some(key => params.getAll(key).length !== 1)) return null
  const teamName = params.get('team')!, leagueName = params.get('league')!, flight = params.get('flight')!
  const revision = params.get('matchReminder')
  if (!teamName.trim() || !leagueName.trim() || teamName.length > 160 || leagueName.length > 160 ||
      flight.length > 120 || /[\u0000-\u001f\u007f]/.test(teamName + leagueName + flight) || !fixtureId(revision) ||
      lineupVersion !== null && !fixtureId(lineupVersion)) return null
  return {scope: {teamName, leagueName, flight}, revision, ...(lineupVersion ? {lineupVersion} : {})}
}

export function matchReminderQuery(scope: TeamRoomScope, revision: string, lineupVersion?: string) {
  return new URLSearchParams({team: scope.teamName, league: scope.leagueName, flight: scope.flight,
    matchReminder: revision, ...(lineupVersion ? {lineupVersion} : {})})
}

export function readMatchReminderSend(input: Record<string, unknown> | null): MatchReminderSend | null {
  if (!input || Object.keys(input).length !== 2 || !fixtureId(input.requestId) ||
      !Array.isArray(input.recipientIds) || input.recipientIds.length < 1 || input.recipientIds.length > matchReminderLimit ||
      !input.recipientIds.every(fixtureId)) return null
  const ids = input.recipientIds.map(id => id.toLowerCase())
  if (new Set(ids).size !== ids.length) return null
  return {requestId: input.requestId.toLowerCase(), recipientIds: ids}
}
