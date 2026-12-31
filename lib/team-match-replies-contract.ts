import {isStrength,readStrength,type StrengthNote} from './match-strengths'
import { fixtureId } from './team-fixtures-contract'
import { readSavedTeamLineup, type SavedTeamLineup } from './team-match-lineup-contract'
import { readTeamLineupReply, type TeamLineupReply } from './team-match-lineup-contract'
import { readCourtCheckIns, type CourtCheckIns } from './native-team-court-check-in'

export const teamReplyLabels = { in: 'In', maybe: 'Maybe', out: 'Out' } as const
export type TeamMatchChoice = keyof typeof teamReplyLabels
export type TeamMatchReply = { id: string; choice: TeamMatchChoice }
export type TeamMatchReplyChange = TeamMatchReply & { revision: string; expected: string | null }
export type TeamLineupPlayer = { strength?: NonNullable<StrengthNote['skill']>; id: string; name: string; choice: TeamMatchChoice | null }
export type TeamMatchReplies = {
  strength?: StrengthNote
  own: TeamMatchReply | null
  team?: { name: string; choice: TeamMatchChoice }[]
  awaiting?: string[]
  awaitingTeammates?: number
  rosterComplete?: boolean
  lineupRoster?: TeamLineupPlayer[]
  savedLineup?: SavedTeamLineup
  sharedLineup?: SavedTeamLineup
  revisedCourts?: number[]
  lineupReply?: TeamLineupReply | null
  lineupReplies?: (TeamLineupReply & { profileId: string })[]
  arrivals?: CourtCheckIns
}

export const isTeamMatchChoice = (choice: unknown): choice is TeamMatchChoice =>
  typeof choice === 'string' && Object.hasOwn(teamReplyLabels, choice)

function readReply(value: unknown): TeamMatchReply {
  const row = value as Partial<TeamMatchReply> | null
  if (!row || !fixtureId(row.id) || !isTeamMatchChoice(row.choice)) throw Error('Invalid match reply')
  return { id: row.id, choice: row.choice }
}

export function readTeamMatchReplyChange(row: Record<string, unknown>): TeamMatchReplyChange | null {
  if (!fixtureId(row.revision) || !fixtureId(row.id) || !isTeamMatchChoice(row.choice) ||
      row.expected !== null && !fixtureId(row.expected) || row.id === row.expected) return null
  return { revision: row.revision, id: row.id, choice: row.choice, expected: row.expected }
}

export function readLineupRoster(roster: TeamLineupPlayer[]):TeamLineupPlayer[] {
  if (!Array.isArray(roster) || roster.length > 100 || roster.some(player => !player || !fixtureId(player.id) ||
      typeof player.name!=='string' || !player.name.trim() || player.name.length>100 ||
      player.choice !== null && !isTeamMatchChoice(player.choice)) ||
      new Set(roster.map(player=>player.id)).size!==roster.length) throw Error('Invalid lineup roster')
  return roster.map(({id,name,choice})=>({id,name,choice}))
}

export function readTeamMatchReplies(value: unknown, owner?: string): TeamMatchReplies {
  const row = value as Partial<TeamMatchReplies> | null
  if (!row || typeof row !== 'object') throw Error('Invalid availability')
  const own = row.own === null ? null : readReply(row.own)
  const sharedLineup = readSavedTeamLineup(row.sharedLineup)
  const publication: Pick<TeamMatchReplies, 'strength' | 'sharedLineup' | 'lineupReply' | 'lineupReplies' | 'arrivals'> = sharedLineup ? { sharedLineup } : {}
  const strength=own?.choice==='in'?readStrength(row.strength,own.id):undefined
  if(strength)publication.strength=strength
  if (row.arrivals !== undefined) {
    if (!sharedLineup || !owner) throw Error('Invalid match check-ins')
    publication.arrivals = readCourtCheckIns(row.arrivals, sharedLineup, owner)
  }
  if (row.lineupReply !== undefined) {
    const reply = row.lineupReply === null ? null : readTeamLineupReply(row.lineupReply)
    if (reply && reply.version !== sharedLineup?.version) throw Error('Stale lineup confirmation')
    publication.lineupReply = reply
  }
  if (row.team === undefined) {
    return { own, ...publication }
  }
  if (!Array.isArray(row.team) || row.team.length > 100) throw Error('Invalid team availability')
  const validName = (name: unknown): name is string => typeof name === 'string' && Boolean(name.trim()) && name.length <= 100
  const team = row.team.map(item => {
    if (!item || !validName(item.name) || !isTeamMatchChoice(item.choice)) {
      throw Error('Invalid teammate reply')
    }
    return { name: item.name, choice: item.choice }
  })
  if (row.awaiting === undefined) return { own, team }
  if (!Array.isArray(row.awaiting) || team.length + row.awaiting.length > 100 ||
      !row.awaiting.every(validName) || typeof row.rosterComplete !== 'boolean') throw Error('Invalid availability roster')
  const awaitingTeammates = row.awaitingTeammates
  if (awaitingTeammates !== undefined &&
      (!Number.isInteger(awaitingTeammates) || awaitingTeammates < 0 || awaitingTeammates > row.awaiting.length)) {
    throw Error('Invalid availability count')
  }
  let lineupRoster: TeamLineupPlayer[] | undefined
  if (row.lineupRoster !== undefined) {
    const roster = row.lineupRoster
    lineupRoster = readLineupRoster(roster)
    // Keep the delegated editor's readLineupRoster path free of private choices.
    lineupRoster.forEach((player,i)=>{
      const skill=roster[i].strength
      if(player.choice==='in'&&isStrength(skill))player.strength=skill
    })
    if (lineupRoster.length !== team.length + row.awaiting.length) throw Error('Invalid lineup roster')
  }
  const savedLineup = readSavedTeamLineup(row.savedLineup)
  const revisedCourts = row.revisedCourts
  if (revisedCourts !== undefined && (!sharedLineup || !lineupRoster || !Array.isArray(revisedCourts) ||
      revisedCourts.length > sharedLineup.courts.length || new Set(revisedCourts).size !== revisedCourts.length ||
      revisedCourts.some(n => !Number.isInteger(n) || n < 1 || n > sharedLineup.courts.length))) throw Error('Invalid revised courts')
  if (row.lineupReplies !== undefined) {
    if (!sharedLineup || !Array.isArray(row.lineupReplies) || row.lineupReplies.length > 60) throw Error('Invalid lineup confirmations')
    const seen = new Set<string>()
    publication.lineupReplies = row.lineupReplies.map(item => {
      const reply = readTeamLineupReply(item)
      if (!fixtureId(item.profileId) || !Object.hasOwn(sharedLineup.names, item.profileId) || seen.has(item.profileId) ||
          reply.version !== sharedLineup.version) throw Error('Invalid lineup confirmation player')
      seen.add(item.profileId)
      return { ...reply, profileId: item.profileId }
    })
  }
  return { own, team, awaiting: row.awaiting, awaitingTeammates, rosterComplete: row.rosterComplete,
    ...publication, ...(revisedCourts ? {revisedCourts} : {}), ...(lineupRoster ? { lineupRoster } : {}), ...(savedLineup ? { savedLineup } : {}) }
}
