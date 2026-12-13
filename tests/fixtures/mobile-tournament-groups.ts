type TournamentGroupFilters={grep?:RegExp;grepInvert?:RegExp}
const eventDayPattern=/(?:competition operations|organizer tournament queue|match check-in|queue scheduling|player match schedule|tournament confirmations|event day result):/
const drawFollowupPattern=/(?:entrant refresh |draw match refresh |native Back from a draw match |long standings return |standings filters reset |standings refresh errors |saved schedule changes: tournament player)/
const knockoutPattern=/knockout draw:/
const entryPattern=/competition operations: (?!needs attention)/
const entryFollowupPattern=/competition operations: entry (?:desk|decision|changes)/
const courtFollowupPattern=/(?:organizer tournament queue: (?:reviews identify the players and schedule before each court action|an uncertain court save)|match check-in: review, cancel and saved arrivals|queue scheduling: (?:unfinished fields retain|conflicts preserve))/
const resultMatchPattern=/event day result: the current on-court match opens/
const resultCorrectionPattern=/event day result: (?:failed fresh desk reads|changed (?:players|slot|result) withhold|inactive parent controls)/

export function tournamentGroupFilters(group='all'):TournamentGroupFilters{
 if(group==='all')return {}
 if(group==='draw')return {grepInvert:eventDayPattern}
 if(group==='draw-main')return {grepInvert:new RegExp(eventDayPattern.source+'|'+drawFollowupPattern.source+'|'+knockoutPattern.source)}
 if(group==='draw-main-chromium')return {grepInvert:new RegExp(eventDayPattern.source+'|'+knockoutPattern.source)}
 if(group==='draw-knockout')return {grep:knockoutPattern}
 if(group==='draw-followups')return {grep:drawFollowupPattern}
 if(group==='event-day')return {grep:eventDayPattern}
 if(group==='event-day-entries')return {grep:entryPattern}
 if(group==='event-day-entries-main')return {grep:entryPattern,grepInvert:entryFollowupPattern}
 if(group==='event-day-entry-followups')return {grep:entryFollowupPattern}
 if(group==='event-day-courts')return {grep:/(?:organizer tournament queue|match check-in|queue scheduling):/}
 if(group==='event-day-courts-main')return {grep:/(?:organizer tournament queue|match check-in|queue scheduling):/,grepInvert:courtFollowupPattern}
 if(group==='event-day-court-followups')return {grep:courtFollowupPattern}
 if(group==='event-day-results')return {grep:/(?:event day result:|player match schedule:|tournament confirmations:|competition operations: needs attention)/}
 if(group==='event-day-results-main')return {grep:/competition operations: needs attention/}
 if(group==='event-day-confirmations')return {grep:/tournament confirmations:/}
 if(group==='event-day-result-matches')return {grep:resultMatchPattern}
 if(group==='event-day-result-corrections')return {grep:resultCorrectionPattern}
 if(group==='event-day-player-results')return {grep:/(?:event day result:|player match schedule:)/,grepInvert:new RegExp(resultMatchPattern.source+'|'+resultCorrectionPattern.source)}
 throw Error('Unknown native tournament test group: '+JSON.stringify(group))
}
