type TournamentGroupFilters={grep?:RegExp;grepInvert?:RegExp}
const eventDayPattern=/(?:competition operations|organizer tournament queue|match check-in|queue scheduling|event day result):/

export function tournamentGroupFilters(group='all'):TournamentGroupFilters{
 if(group==='all')return {}
 if(group==='draw')return {grepInvert:eventDayPattern}
 if(group==='event-day')return {grep:eventDayPattern}
 throw Error('Unknown native tournament test group: '+JSON.stringify(group))
}
