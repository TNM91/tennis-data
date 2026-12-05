import {describe,it,expect,vi} from 'vitest'
import {renderToString} from 'react-dom/server'
import {scheduleConfirmationHref,scheduleConfirmationUrl,scheduleConfirmationQuery,scheduleConfirmationSelection} from '../schedule-confirmation-link'
import {isSafeLocalNextHref} from '../plan-intent'
import SeasonPrivacyBoundary from '../../app/components/season-privacy-boundary'
import {getAuthEntryNextIntent} from '../auth-entry-next-intent'
vi.mock('next/navigation',()=>({usePathname:()=>'/schedule/confirm'}))
const id='10000000-0000-4000-8000-000000000001'
const cases=[['practice',id],['league',id],['tournament','tiq-native-division-'+id+':r1-m1']] as const

describe('private schedule browser destinations',()=>{
 it.each(cases)('preserves the exact %s schedule through sign-in without personal data in its URL',(source,resource)=>{
  const url=new URL(scheduleConfirmationUrl(source,resource))
  expect(url.origin).toBe('https://www.tenaceiq.com')
  expect([...url.searchParams.keys()]).toEqual(['source','resource'])
  expect(scheduleConfirmationQuery(Object.fromEntries(url.searchParams))).toEqual({source,resource})
  expect(isSafeLocalNextHref(scheduleConfirmationHref(source,resource),'fallback')).toBe(url.pathname+url.search)
  expect(getAuthEntryNextIntent(encodeURIComponent(url.pathname+url.search))?.title).toBe('Review your tennis schedule.')
 })
 it('rejects duplicate, extra, unsupported and inherited parameters',()=>{
  expect(scheduleConfirmationQuery({source:'practice',resource:id,tiq_app:'ios'})).toEqual({source:'practice',resource:id})
  for(const query of [{source:['practice'],resource:id},{source:'practice',resource:[id,id]},{source:'practice',resource:id,next:'/admin'},{source:'practice',resource:id,tiq_app:['ios']},{source:'practice',resource:id,tiq_app:'unknown'},{source:'practice'},{source:'other',resource:id},Object.create({source:'practice',resource:id})])expect(scheduleConfirmationQuery(query)).toBeNull()
 })
 it('rejects malformed resources and coordinator round lists',()=>{
  for(const [source,resource] of [['practice','bad'],['league','round:tiq-native-league-'+id],['tournament',id],['tournament','tiq-native-division-'+id+':r1-m1:other'],['practice',id+'/extra']])expect(()=>scheduleConfirmationSelection(source,resource)).toThrow()
 })
 it('keeps analytics and advertising off shared schedule pages',()=>{
  expect(renderToString(<SeasonPrivacyBoundary><div>third-party scripts</div></SeasonPrivacyBoundary>)).toBe('')
 })
 it('does not label an external or ambiguous destination as a shared schedule',()=>{
  const href=scheduleConfirmationHref('league',id)
  for(const candidate of ['https://evil.test'+href,href+'&resource='+id,href+'&__proto__=other',href+'#other'])expect(getAuthEntryNextIntent(candidate)).toBeNull()
 })
})
