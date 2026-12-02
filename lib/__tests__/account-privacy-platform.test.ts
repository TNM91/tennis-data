import {expect, it} from 'vitest'
import {accountPrivacySections, ACCOUNT_PRIVACY_SECTIONS} from '../account-privacy'

it('directs Android members to Google Play while preserving iPhone purchase guidance', () => {
  const android = accountPrivacySections('android')
  expect(android.find(section => section.title === 'Google Play purchases')?.body)
    .toContain('Google Play subscription settings')
  expect(android.some(section => section.title === 'Apple memberships')).toBe(false)
  expect(accountPrivacySections('ios')).toEqual(ACCOUNT_PRIVACY_SECTIONS)
  expect(ACCOUNT_PRIVACY_SECTIONS.some(section => section.title === 'Apple memberships')).toBe(true)
})
