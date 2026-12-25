import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import cards from '../invitation-cards.json'
import { inviteText, shareInvitation } from '../../mobile/src/team-contacts'

const phone = vi.hoisted(() => ({
  platform: 'ios', available: true, draftText: vi.fn(), shareInvitation: vi.fn(), share: vi.fn(),
}))
// Local device packaging installs Capacitor under mobile as well. CI uses
// the project's root install. Exercise the same bridge in both layouts.
const mocks = vi.hoisted(() => ({
  core: {
    Capacitor: { getPlatform: () => phone.platform, isPluginAvailable: () => phone.available },
    registerPlugin: () => phone,
  },
  sharing: { Share: { share: phone.share } },
}))
vi.mock('@capacitor/core', () => mocks.core)
vi.mock('@capacitor/share', () => mocks.sharing)
vi.mock('../../mobile/node_modules/@capacitor/core', () => mocks.core)
vi.mock('../../mobile/node_modules/@capacitor/share', () => mocks.sharing)

describe('app invitations', () => {
  it('sends one URL through Messages and one URL item through the iOS share sheet', async () => {
    const url = 'https://www.tenaceiq.com/chats/join?invite=' + 'a'.repeat(64)
    await inviteText('+1 (314) 555-0101', url, 'connect')
    expect(phone.draftText).toHaveBeenCalledWith({ phone: '+13145550101', message: url, card: 'connect' })
    await shareInvitation('group', { title: 'Invitation', text: 'Join our chat.', url: url + '&group=1' })
    expect(phone.shareInvitation).toHaveBeenCalledWith({
      title: 'Invitation', message: url + '&group=1', card: 'group', isLink: true,
    })
    expect(phone.share).not.toHaveBeenCalled()
  })

  it('preserves the reviewed time and location when sharing a hitting plan', async () => {
    const text = 'Tennis at Vetta West tomorrow at 5 PM.\nhttps://www.tenaceiq.com/hit/vetta-west'
    await shareInvitation('play', { title: 'Tennis', text })
    expect(phone.shareInvitation).toHaveBeenCalledWith({ title: 'Tennis', message: text, card: 'play', isLink: false })
  })

  it('sends just the link on Android and the generic share sheet too', async () => {
    const options = { title: 'Practice', text: 'Can you play?', url: 'https://www.tenaceiq.com/pr/test' }
    try {
      phone.platform = 'android'
      await shareInvitation('practice', options)
      phone.platform = 'ios'
      phone.available = false
      await shareInvitation('practice', options)
      expect(phone.share).toHaveBeenCalledTimes(2)
      expect(phone.share).toHaveBeenCalledWith({title: options.title, url: options.url, dialogTitle: undefined})
    } finally {
      phone.platform = 'ios'
      phone.available = true
    }
  })

  it('pairs the two rackets with a separate TiQ mark above the wordmark', () => {
    expect(cards.connect).toMatchObject({ scene: 'bench-v1', mark: { file: 'home-watermark' } })
    const { x, width } = cards.connect.mark
    expect(x + width / 2).toBeLessThan(400)
    const scenes = Object.values(cards).map(card => card.scene)
    expect(new Set(scenes).size).toBe(scenes.length)
  })

  it('pairs the native allowlist with local cards and verifies the remaining ball prints', async () => {
    const swift = readFileSync('mobile/native/TenAceIQPurchases.swift', 'utf8')
    const names = swift.match(/enum InvitationCard: String \{\s*case ([^\n\r]+)/)?.[1].split(', ')
    expect(names?.sort()).toEqual(Object.keys(cards).sort())
    expect(swift).toContain('composer.body = message')
    expect(swift).not.toMatch(/composer\.addAttachment|InvitationArtwork/)
    expect(swift).toContain('UIActivityViewController(activityItems: [item]')
    expect(swift).toContain('metadata.originalURL = url')
    expect(swift).toContain('subdirectory: "public/brand/social/invites"')
    const prints: string[] = []
    for (const [name, card] of Object.entries(cards)) {
      const data = readFileSync('public/brand/social/invites/' + name + '-v1.jpg')
      expect(data.length).toBeLessThan(300000)
      const image = sharp(data)
      expect(await image.metadata()).toMatchObject({ width: 1200, height: 630, format: 'jpeg' })
      if (card.mark?.file !== 'tiq-ball-print') continue
      const { x, y, width, opacity } = card.mark
      expect(opacity).toBeGreaterThanOrEqual(0.9)
      const pixels = await image.extract({ left: x - Math.floor(width / 2),
        top: y - Math.floor(width / 2), width, height: width }).raw().toBuffer()
      let ink = 0
      for (let i = 0; i < pixels.length; i += 3) {
        if (pixels[i] < 60 && pixels[i + 1] < 60 && pixels[i + 2] > pixels[i]) ink++
      }
      expect(ink / (width * width), name).toBeGreaterThan(0.15)
      prints.push(name)
    }
    expect(prints.sort()).toEqual(['coach', 'play', 'season'])
  })
})
