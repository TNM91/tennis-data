import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {iosIcon} from './ios-icon.mjs'

test('App Store tile preserves the complete approved artwork at full tile size without extra padding', async () => {
  const source = await readFile(new URL('../../public/brand/icons/app-icon-1024.png', import.meta.url))
  const icon = await iosIcon()
  const metadata = await sharp(icon).metadata()
  assert.equal(metadata.hasAlpha, false)
  assert.equal(metadata.width, 1024)
  assert.equal(metadata.height, 1024)
  assert.deepEqual(icon, source)
  const pixels = await sharp(icon).removeAlpha().raw().toBuffer()
  // Only the white letters and lime ball have high red and green channels.
  let left = 1024, right = 0, top = 1024, bottom = 0
  for (let i = 0; i < pixels.length; i += 3) {
    if (pixels[i] < 128 || pixels[i+1] < 160) continue
    const x = (i / 3) % 1024
    const y = Math.floor(i / 3 / 1024)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  for (const [actual, expected] of [[left, 53], [right, 943], [top, 199], [bottom, 831]]) {
    assert.ok(Math.abs(actual - expected) <= 2, `expected ${expected}, got ${actual}`)
  }
  const rgb = (x, y) => Array.from(pixels.subarray(3 * (y * 1024 + x), 3 * (y * 1024 + x) + 3))
  for (const [x, y] of [[155, 267], [241, 301], [441, 383], [402, 538]]) {
    assert.deepEqual(rgb(x, y), [255, 255, 255])
  }
  assert.deepEqual(rgb(632, 538), [177, 238, 40])
  assert.ok(rgb(170, 10)[2] > 235 && rgb(30, 550)[2] < 80)
})
