import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { appIcon } from './app-icon.mjs'

const icons = new URL('../public/brand/icons/', import.meta.url)
const save = (name, bytes) => writeFile(new URL(name, icons), bytes)

for (const [name, size] of Object.entries({
  'app-icon-1024': 1024, 'apple-touch-icon': 180, 'pwa-192': 192, 'pwa-512': 512,
  'favicon-16': 16, 'favicon-32': 32, 'favicon-256': 256, 'favicon-512': 512,
})) {
  await save(name + '.png', await appIcon(size))
}
// Keep the compatibility tile within a circular mask, outside the "any" set.
await save('pwa-maskable-512.png', await appIcon(512, { width: 0.68, x: 0.48, y: 0.475 }))

// ICO directory followed by its full-color PNG frames.
const sizes = [16, 32, 48, 64, 128, 256]
const directory = Buffer.alloc(6 + 16 * sizes.length)
directory.writeUInt16LE(1, 2)
directory.writeUInt16LE(sizes.length, 4)
const frames = []
let offset = directory.length
for (const [i, size] of sizes.entries()) {
  // Next's ICO decoder requires RGBA frames, even for fully opaque artwork.
  const frame = await sharp(await appIcon(size)).ensureAlpha().png().toBuffer()
  const entry = 6 + i * 16
  directory[entry] = directory[entry + 1] = size % 256
  directory.writeUInt16LE(1, entry + 4)
  directory.writeUInt16LE(32, entry + 6)
  directory.writeUInt32LE(frame.length, entry + 8)
  directory.writeUInt32LE(offset, entry + 12)
  frames.push(frame)
  offset += frame.length
}
await save('favicon.ico', Buffer.concat([directory, ...frames]))
await import('./integrate-approved-brand.mjs')
