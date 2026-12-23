import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { writeAndroidIcons } from './sync-launcher-icons.mjs'

test('Android ships the solid TiQ and glossy court at all five densities inside the adaptive safe circle', async () => {
  const resources = new Map()
  await writeAndroidIcons((path, data) => resources.set(path, data))
  for (const suffix of ['', '_round']) {
    const xml = resources.get('mipmap-anydpi-v26/ic_launcher' + suffix + '.xml')
    assert.match(xml, /@mipmap\/ic_launcher_court"/)
    assert.match(xml, /@mipmap\/ic_launcher_foreground"/)
  }
  const court = await sharp(resources.get('mipmap-xxxhdpi/ic_launcher_court.png')).metadata()
  assert.deepEqual([court.width, court.height, court.hasAlpha], [432, 432, false])
  for (const [density, scale] of Object.entries({mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4})) {
    const prefix = 'mipmap-' + density + '/ic_launcher'
    for (const suffix of ['.png', '_round.png']) {
      const image = await sharp(resources.get(prefix + suffix)).metadata()
      assert.equal(image.width, 48 * scale)
      assert.equal(image.height, 48 * scale)
    }
    const { data, info } = await sharp(resources.get(prefix + '_foreground.png'))
      .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
    assert.equal(info.width, 108 * scale)
    assert.equal(info.height, 108 * scale)
    let radius = 0
    for (let i = 0; i < data.length; i++) {
      if (data[i] < 128) continue
      const x = (i % info.width + 0.5) / scale - 54
      const y = (Math.floor(i / info.width) + 0.5) / scale - 54
      radius = Math.max(radius, Math.hypot(x, y))
    }
    assert.ok(radius > 32 && radius <= 33, density)
  }
})
