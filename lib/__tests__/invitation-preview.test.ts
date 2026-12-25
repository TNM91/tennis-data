import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { generateMetadata } from '../../app/chats/join/page'
import HitDirections, { dynamicParams, generateStaticParams } from '../../app/hit/[club]/page'
import GetApp from '../../app/get-app/page'
import { stLouisHittingClubs } from '../hitting-clubs'
import { playerChatInviteHref, playerChatInviteToken } from '../player-chats-contract'
import { invitationImage, invitationPreview, type InvitationKind } from '../invitation-preview'
import cards from '../invitation-cards.json'

describe('invitation link previews', () => {
  const token = 'a'.repeat(64)
  it('links only listed clubs and preserves the same destination for both map apps', async () => {
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual(stLouisHittingClubs.map(({id}) => ({club:id})))
    for (const club of stLouisHittingClubs) {
      const page = await HitDirections({params:Promise.resolve({club:club.id})})
      const [apple, google] = page.props.actions as Array<{href:string}>
      expect(apple.href).toBe('https://maps.apple.com/?daddr='+encodeURIComponent(club.destination))
      expect(google.href).toBe('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(club.destination))
    }
    await expect(HitDirections({params:Promise.resolve({club:'unlisted'})})).rejects.toThrow()
  })

  it('keeps both store destinations behind the app link', () => {
    expect(GetApp().props.actions).toEqual([
      {label:'iPhone & iPad', href:'https://apps.apple.com/app/id6826324431'},
      {label:'Android', href:'https://play.google.com/store/apps/details?id=com.tenaceiq.app'},
    ])
  })

  it.each([false, true])('keeps the chat destination and token out of the preview, group=%s', async group => {
    const url = playerChatInviteHref(token, group)
    expect(playerChatInviteToken(url)).toBe(token)
    const query = Object.fromEntries(new URL(url).searchParams)
    const metadata = await generateMetadata({searchParams: Promise.resolve(query)})
    expect(metadata).toEqual(invitationPreview(group ? 'group' : 'connect'))
    expect(JSON.stringify(metadata)).not.toContain(token)
    for (const extra of ['&group=0', '&group=1&group=1', '&next=/account', '&invite='+token]) {
      expect(playerChatInviteToken(url + extra)).toBe('')
    }
  })

  it.each(Object.keys(cards) as InvitationKind[])('serves one fixed, branded JPEG for %s', kind => {
    const meta = invitationPreview(kind)
    const url = invitationImage(kind)
    expect(meta.openGraph?.images).toEqual([{url, width:1200, height:630, type:'image/jpeg', alt:expect.any(String)}])
    expect(meta.twitter?.images).toEqual([url])
    expect(meta.referrer).toBe('no-referrer')
    const bytes = readFileSync('public'+url)
    expect(bytes.subarray(0,3)).toEqual(Buffer.from([255,216,255]))
    expect(bytes.length).toBeLessThan(300000)
  })
})
