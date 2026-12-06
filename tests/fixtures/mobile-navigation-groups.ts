export const coachPracticeNavigationTag='@navigation-coach-practice'

type NavigationGroupFilters={grep?:RegExp;grepInvert?:RegExp}
const coachPracticePattern=new RegExp('(?:^|\\s)'+coachPracticeNavigationTag+'(?:\\s|$)')

export function navigationGroupFilters(group='all'):NavigationGroupFilters{
 if(group==='all')return {}
 if(group==='general')return {grepInvert:coachPracticePattern}
 if(group==='coach-practice')return {grep:coachPracticePattern}
 throw Error('Unknown native navigation test group: '+JSON.stringify(group))
}
