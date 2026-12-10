import type {ScheduleAcknowledgement} from './native-schedule-acknowledgement'

export type TournamentPlayerSchedule={resource:string;match:string;sides:[string,string];date:string;time:string;court:string;zone:string}
export type TournamentPlayerScheduleState='changed'|'confirmed'|'unconfirmed'|'unavailable'

/** A confirmation belongs to one exact matchup and published slot, not just a matching display name. */
export function matchesTournamentPlayerSchedule(expected:TournamentPlayerSchedule,confirmation:ScheduleAcknowledgement){
 const s=confirmation.snapshot
 return confirmation.source==='tournament'&&confirmation.resource===expected.resource&&
  confirmation.title===expected.sides.join(' vs ')&&s.date===expected.date&&s.time===expected.time&&
  s.court===expected.court&&s.zone===expected.zone
}

export function tournamentPlayerScheduleState(expected:TournamentPlayerSchedule,confirmation:ScheduleAcknowledgement):TournamentPlayerScheduleState{
 if(!matchesTournamentPlayerSchedule(expected,confirmation)||!confirmation.open||!confirmation.canAcknowledge)return 'unavailable'
 return confirmation.acknowledged?'confirmed':confirmation.previouslyAcknowledged?'changed':'unconfirmed'
}
