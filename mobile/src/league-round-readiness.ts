import type {OfficeDetail,OfficeFixture} from '../../lib/native-league-office-contract'
import {isValidCalendarDate,formatCalendarDay} from '../../lib/calendar-date'
import {html} from './html'

export function leagueRoundReadiness(fixtures:OfficeFixture[],today:string){
 if(!isValidCalendarDate(today))throw Error('Check the league date.')
 return fixtures.flatMap(fixture=>{
  if(['completed','cancelled'].includes(fixture.status))return []
  const dateSet=isValidCalendarDate(fixture.date)
  if(fixture.status!=='postponed'&&dateSet&&fixture.date<today)return []
  const reasons:string[]=[]
  if(fixture.status==='postponed')reasons.push('Awaiting a new date')
  else{
   if(!dateSet)reasons.push('Date needed')
   if(!/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(fixture.time))reasons.push('Time needed')
   if(!fixture.facility.trim())reasons.push('Court or venue needed')
   if(fixture.status==='proposed')reasons.push('Awaiting confirmation')
  }
  return reasons.length?[{fixture,reasons}]:[]
 }).sort((a,b)=>Number(a.fixture.status!=='postponed')-Number(b.fixture.status!=='postponed')||a.fixture.date.localeCompare(b.fixture.date)||a.fixture.id.localeCompare(b.fixture.id))
}

export function leagueRoundReadinessHtml(detail:Pick<OfficeDetail,'fixtures'|'moreFixtures'>,today:string){
 const rows=leagueRoundReadiness(detail.fixtures,today)
 if(!rows.length)return ''
 return `<section class="competition-round-readiness" aria-label="Upcoming match readiness"><h3>Upcoming match readiness</h3><p>${rows.length?`${rows.length} ${rows.length===1?'match needs':'matches need'} scheduling attention.`:'The upcoming matches checked have dates and locations confirmed.'}${detail.moreFixtures?' Showing the loaded schedule; open Schedule to check other matches.':''}</p>${rows.length?`<ul class="competition-attention-list">${rows.slice(0,5).map(({fixture,reasons})=>`<li><article class="competition-fixture"><p class="competition-attention-reason">${html(reasons.join(' · '))}</p><h4>${html(fixture.a)} vs ${html(fixture.b)}</h4>${fixture.status!=='postponed'&&isValidCalendarDate(fixture.date)?`<p>${html(formatCalendarDay(fixture.date))}</p>`:''}<button type="button" class="secondary" data-readiness-schedule="${html(fixture.id)}">Review schedule<span class="sr-only"> for ${html(fixture.a)} vs ${html(fixture.b)}</span></button></article></li>`).join('')}</ul>${rows.length>5?'<p>Open Schedule for the remaining matches.</p>':''}`:''}</section>`
}
