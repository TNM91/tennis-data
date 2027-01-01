export const coachPracticeNavigationTag='@navigation-coach-practice'
export const extendedNavigationTag='@navigation-extended'

type NavigationGroupFilters={grep?:RegExp;grepInvert?:RegExp}
const coachPracticePattern=new RegExp('(?:^|\\s)'+coachPracticeNavigationTag+'(?:\\s|$)')
const extendedPattern=new RegExp('(?:^|\\s)'+extendedNavigationTag+'(?:\\s|$)')
const singleWorkerPattern=new RegExp(coachPracticePattern.source+'|'+extendedPattern.source)

export function navigationGroupFilters(group='all'):NavigationGroupFilters{
 if(group==='all')return {}
 if(group==='general')return {grepInvert:singleWorkerPattern}
 if(group==='extended')return {grep:extendedPattern}
 if(group==='coach-practice')return {grep:coachPracticePattern}
 throw Error('Unknown native navigation test group: '+JSON.stringify(group))
}
