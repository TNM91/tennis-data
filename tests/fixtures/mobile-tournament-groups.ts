type TournamentGroupFilters={grep?:RegExp;grepInvert?:RegExp}
const eventDayPattern=/(?:competition operations|organizer tournament queue|match check-in|queue scheduling|player match schedule|tournament confirmations|event day result):/

export function tournamentGroupFilters(group='all'):TournamentGroupFilters{
 if(group==='all')return {}
 if(group==='draw')return {grepInvert:eventDayPattern}
 if(group==='event-day')return {grep:eventDayPattern}
 if(group==='event-day-entries')return {grep:/competition operations: (?!needs attention)/}
 if(group==='event-day-courts')return {grep:/(?:organizer tournament queue|match check-in|queue scheduling):/}
 if(group==='event-day-results')return {grep:/(?:event day result:|player match schedule:|tournament confirmations:|competition operations: needs attention)/}
 throw Error('Unknown native tournament test group: '+JSON.stringify(group))
}
