import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

// The approved tile includes the optical offset and opaque court background.
export async function iosIcon() {
  const source = await readFile(new URL('../../public/brand/icons/app-icon-1024.png', import.meta.url))
  const metadata = await sharp(source).metadata()
  assert.equal(metadata.width, 1024)
  assert.equal(metadata.height, 1024)
  assert.equal(metadata.hasAlpha, false)
  return source
}
