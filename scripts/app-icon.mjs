import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const source = new URL('../public/brand/apparel/tiq-solid/05-TiQ-Solid-White-Plain.svg', import.meta.url)
const backdrop = new URL('../public/brand/icons/court-gloss.svg', import.meta.url)
// Visible width excludes the SVG's clear margins. Leave room for the Q tail.
const placement = { width: 0.87, x: 0.487, y: 0.503 }

export async function appIcon(size, { width = placement.width, x = placement.x, y = placement.y, foreground = false } = {}) {
  const [svg, court] = await Promise.all([readFile(source, 'utf8'), readFile(backdrop, 'utf8')])
  const [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
  const scale = size * width / (0.99 * w)
  const dx = x * size - w * scale / 2
  const dy = y * size - h * scale / 2
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    ${foreground ? '' : court}
    <g transform="translate(${dx} ${dy}) scale(${scale})" fill-rule="evenodd">
      ${svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))}
    </g>
  </svg>`
  const image = sharp(Buffer.from(tile))
  if (!foreground) image.removeAlpha()
  return image.png().toBuffer()
}
