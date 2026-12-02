import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
import sharp from 'sharp'

// The supplied artwork is placed intact and proportionally. Court decoration is
// a new regulation-ratio diagram, not an alteration of a supplied court image.
const logoPath = 'public/brand/approved/TenAceIQ_Light_Transparent.png'
const iconPath = 'public/brand/approved/TiQ_Icon_512.png'
const target = 'public/brand/store/google-play-feature-20261201.png'
const logo = await readFile(logoPath)
const icon = await readFile(iconPath)
const iconInfo = await sharp(icon).metadata()
if (iconInfo.width !== 512 || iconInfo.height !== 512 || icon.length > 1024 * 1024) {
  throw new Error('The approved Google Play icon must be 512 × 512 and at most 1 MB.')
}

// Horizontal doubles court: 78 × 36 ft, 27 ft singles width, service lines
// 21 ft from the net. Service-center lines stop at the two service lines.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
<defs>
  <linearGradient id="navy" x2="1" y2=".7"><stop stop-color="#040f20"/><stop offset="1" stop-color="#0b2142"/></linearGradient>
  <radialGradient id="light"><stop stop-color="#1955c6" stop-opacity=".38"/><stop offset="1" stop-color="#1955c6" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1024" height="500" fill="url(#navy)"/>
<ellipse cx="800" cy="266" rx="360" ry="290" fill="url(#light)"/>
<g fill="none" stroke="#72b8ed" stroke-opacity=".55" stroke-width="1.5">
  <rect x="548" y="190" width="416" height="192"/>
  <path d="M548 214H964M548 358H964M644 214V358M868 214V358M644 286H868"/>
  <path d="M548 286H552M960 286H964"/>
</g>
<path d="M756 182V390" stroke="#c0eb58" stroke-opacity=".85" stroke-width="2"/>
<text x="60" y="260" fill="#f8fbff" font-family="Segoe UI,Arial,sans-serif" font-size="56" font-weight="700" letter-spacing="-1.6">More tennis.</text>
<text x="60" y="326" fill="#b8ea38" font-family="Segoe UI,Arial,sans-serif" font-size="56" font-weight="700" letter-spacing="-1.6">One app.</text>
<text x="63" y="408" fill="#b2c6df" font-family="Segoe UI,Arial,sans-serif" font-size="16" font-weight="600" letter-spacing="3">PLAY · CONNECT · IMPROVE</text>
</svg>`
await mkdir(dirname(target), {recursive: true})
await sharp(Buffer.from(svg)).composite([
  {input: await sharp(logo).resize({width: 452}).png().toBuffer(), left: 58, top: 70},
]).png({compressionLevel: 9}).toFile(target)

const output = process.argv[2] ?? 'output/android-launch-20261201'
await mkdir(output, {recursive: true})
await writeFile(`${output}/google-play-feature-1024x500.png`, await readFile(target))
await writeFile(`${output}/google-play-icon-512.png`, icon)
const sha256 = value => createHash('sha256').update(value).digest('hex')
const feature = await readFile(target)
await writeFile(`${output}/brand-assets-proof.json`, JSON.stringify({
  logo: {source: logoPath, sha256: sha256(logo), treatment: 'proportional placement; original unchanged'},
  icon: {source: iconPath, sha256: sha256(icon), treatment: 'byte-for-byte copy'},
  feature: {source: target, sha256: sha256(feature), width: 1024, height: 500, bytes: feature.length},
  screenshotStatus: 'Capture separately from the tested Android package; do not reuse iPhone screenshots.',
}, null, 2) + '\n')
console.log(`Prepared Google Play feature graphic and approved icon in ${output}`)
