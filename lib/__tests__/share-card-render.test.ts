import { expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { renderTiqShareCard } from '../share-card-image'

it('renders the development badge without downloading a checkmark font', async () => {
  const fetchLocal = globalThis.fetch
  const remote = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    if (String(url).startsWith('data:')) return fetchLocal(url, init)
    throw new Error('Unexpected network request')
  })
  try {
    const response = renderTiqShareCard({kind:'development', title:'Court movement', subtitle:'Split step', detail:'Practice complete'})
    const image = sharp(Buffer.from(await response.arrayBuffer()))
    expect(await image.metadata()).toMatchObject({width:1200, height:630, format:'png'})
    expect(remote.mock.calls.every(([url]) => String(url).startsWith('data:'))).toBe(true)
  } finally {
    remote.mockRestore()
  }
})
