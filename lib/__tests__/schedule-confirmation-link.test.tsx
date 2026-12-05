import {describe,it,expect,vi} from 'vitest'
import {renderToString} from 'react-dom/server'
import {scheduleConfirmationHref,scheduleConfirmationUrl,scheduleConfirmationQuery,scheduleConfirmationSelection} from '../schedule-confirmation-link'
import {readAppLink,createAppLinkHandoff} from '../../mobile/src/app-links'
import {isSafeLocalNextHref} from '../plan-intent'
import SeasonPrivacyBoundary from '../../app/components/season-privacy-boundary'
import {getAuthEntryNextIntent} from '../auth-entry-next-intent'
vi.mock('next/navigation',()=>({usePathname:()=>'/schedule/confirm'}))
const id='10000000-0000-4000-8000-000000000001'
const cases=[['practice',id],['league',id],['tournament','tiq-native-division-'+id+':r1-m1']] as const
describe('exact schedule links',()=>{
 it.each(cases)('opens one %s schedule with no account or roster information in its URL',(source,resource)=>{
  const url=scheduleConfirmationUrl(source,resource),u=new URL(url)
  expect([...u.searchParams.keys()]).toEqual(['source','resource'])
  expect(readAppLink(url)).toEqual({kind:'schedule-confirmation',source,resource})
  expect(scheduleConfirmationQuery(Object.fromEntries(u.searchParams))).toEqual({source,resource})
  expect(isSafeLocalNextHref(scheduleConfirmationHref(source,resource),'fallback')).toBe(u.pathname+u.search)
 })
 it('keeps a supported native-browser privacy marker and rejects extra or duplicate parameters',()=>{
  expect(scheduleConfirmationQuery({source:'practice',resource:id,tiq_app:'ios'})).toEqual({source:'practice',resource:id})
  expect(readAppLink(scheduleConfirmationUrl('practice',id)+'&tiq_app=ios')?.kind).toBe('schedule-confirmation')
  for(const query of [{source:['practice'],resource:id},{source:'practice',resource:[id,id]},{source:'practice',resource:id,next:'/admin'},{source:'league',resource:'round:tiq-native-league-'+id},{source:'practice',resource:id,tiq_app:['ios']},{source:'practice',resource:id,tiq_app:'unknown'},{source:'practice'},{source:'other',resource:id}])expect(scheduleConfirmationQuery(query)).toBeNull()
  for(const tail of ['&source=league','&resource='+id,'&next=/admin','&tiq_app=other','&tiq_app=ios&tiq_app=ios'])expect(readAppLink(scheduleConfirmationUrl('practice',id)+tail)).toBeNull()
 })
 it('rejects malformed resources, manager round lists and unsafe link destinations',()=>{
  for(const [source,resource] of [['practice','bad'],['league','round:tiq-native-league-'+id],['tournament',id],['tournament','tiq-native-division-'+id+':r1-m1:other'],['practice',id+'/extra']])expect(()=>scheduleConfirmationSelection(source,resource)).toThrow()
  const link=scheduleConfirmationUrl('practice',id)
  for(const href of [link.replace('www.tenaceiq.com','evil.test'),link.replace('https:','http:'),link+'#other',link.replace('/schedule/confirm','/schedule/confirm/other'),link.replace('www.tenaceiq.com','user:pass@www.tenaceiq.com')])expect(readAppLink(href)).toBeNull()
 })
 it('carries an exact link through initial sign-in and drops it on account changes',async()=>{
  const link=scheduleConfirmationUrl('practice',id)
  const handoff=createAppLinkHandoff(()=>{},{addListener:async()=>({remove:async()=>{}}),getLaunchUrl:async()=>({url:link})} as never)
  await handoff.ready;expect(handoff.take('A')).toBeNull();handoff.setOwner('A')
  expect(handoff.take('A')).toEqual({kind:'schedule-confirmation',source:'practice',resource:id});expect(handoff.peek()).toBeNull()
  handoff.clear();handoff.receive(link);handoff.setOwner('B');expect(handoff.peek()).toBeNull();handoff.dispose()
 })
 it('does not render advertising or analytics on the private browser fallback',()=>{
  expect(renderToString(<SeasonPrivacyBoundary><div>third-party scripts</div></SeasonPrivacyBoundary>)).toBe('')
 })
 it('keeps sign-in focused on the exact shared schedule and rejects misleading destinations',()=>{
  const href=scheduleConfirmationHref('league',id)
  expect(getAuthEntryNextIntent(encodeURIComponent(href))?.title).toBe('Review your tennis schedule.')
  expect(getAuthEntryNextIntent('https://evil.test'+href)).toBeNull()
  expect(getAuthEntryNextIntent(href+'&resource='+id)).toBeNull()
  expect(getAuthEntryNextIntent(href+'&__proto__=other')).toBeNull()
  expect(scheduleConfirmationQuery(Object.create({source:'practice',resource:id}))).toBeNull()
 })
})
