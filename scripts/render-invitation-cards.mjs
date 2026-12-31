// Run from the project root. Append card names to render just those invitations.
// Compose only approved full-width scenes and the unmodified dark-UI wordmark.
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cards = JSON.parse(await readFile('lib/invitation-cards.json', 'utf8'))
const selected = process.argv.length > 2 ? new Set(process.argv.slice(2)) : new Set(Object.keys(cards))
for (const kind of selected) {
  if (!Object.hasOwn(cards, kind)) throw Error('Unknown invitation card ' + kind)
}
const folder = resolve('public/brand/social/invites')
const brand = pathToFileURL(resolve('public/brand')).href
await mkdir(folder, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(brand + '/docs/MANIFEST.txt')
  if ([...selected].some(kind => cards[kind].mark?.file === 'tiq-ball-print')) await prepareBallPrint(page)
  await renderCards(page)
} finally {
  await browser.close()
}

async function prepareBallPrint(page) {
  // Single-ink print for tennis-ball cards only, using the current TiQ Solid
  // silhouette at its original size. Separate out the lime using the three
  // palette colors. Navy (#06172f) and white seams give a dot product of 0,
  // lime (#9be11d) gives -5012. Felt shows through the unprinted center.
  await page.setContent(`<!doctype html><style>
    body { margin:0 }
    img { display:block;filter:url(#ball-ink) }
    svg { position:absolute }
  </style>
  <svg width="0" height="0">
    <filter id="ball-ink" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="
        0 0 0 0 ${6/255}
        0 0 0 0 ${23/255}
        0 0 0 0 ${47/255}
        ${24*255/5012} ${-41*255/5012} ${17*255/5012} 0 1" result="ink"/>
      <feComposite in="ink" in2="SourceGraphic" operator="in"/>
    </filter>
  </svg>
  <img src="${brand}/web/header-iq-light-bg.png" alt="TiQ Solid">`)
  const plate = page.locator('img')
  await plate.evaluate(img => img.decode())
  if (!await plate.evaluate(img => img.naturalWidth === 2400 && img.naturalHeight === 1710)) {
    throw Error('Expected the current TiQ Solid navy master')
  }
  await plate.screenshot({ path: resolve('public/brand/web/tiq-ball-print.png'), omitBackground: true })
}

async function renderCards(page) {
  await page.setContent(`<!doctype html><html lang="en"><style>
    * { box-sizing:border-box }
    body { width:1200px;height:630px;margin:0;background:#041325;color:#fff;font-family:Arial,sans-serif }
    img { display:block;object-fit:contain }
    #scene { width:1200px;height:400px }
    #imprint { position:absolute; transform:translate(-50%,-50%); height:auto }
    #mark { position:absolute;top:63px;left:64px;width:392px }
    header { position:absolute;top:270px;left:72px;color:#bcf54c;display:flex;align-items:center;gap:24px;
      text-transform:uppercase;font-weight:700;font-size:37px;letter-spacing:4px }
    header:before { content:'';display:block;width:11px;height:36px;transform:skewX(-24deg);
      background:#bcf54c;box-shadow:17px 0 #6c9dff;margin-right:17px }
    /* Leave the sloping arm of the bench and both grips clear. */
    .bench #mark { left:46px;top:162px;width:316px }
    .bench header { top:266px;left:60px;font-size:30px;letter-spacing:1.8px;gap:18px }
    .bench header:before { width:9px;height:29px;box-shadow:14px 0 #6c9dff;margin-right:14px }
    footer { position:relative;height:230px;display:flex;align-items:center;padding:0 65px;justify-content:space-between;
      background:linear-gradient(118deg,#07182e 30%,#0b2756 80%,#10428b);border-top:2px solid #5683b380;overflow:hidden }
    footer:before { content:'';position:absolute;top:0;right:-80px;width:420px;bottom:0;
      transform:skewX(-34deg);border-left:3px solid #4770ab66;box-shadow:-36px 0 #0c2d5c,-39px 0 #4770ab55 }
    strong { position:relative;font-size:111px;letter-spacing:-5px;white-space:nowrap }
    svg { position:relative;flex:none }
  </style><body>
    <img id="scene" alt=""><img id="mark" alt="TenAceIQ" src="${brand}/web/header-logo-transparent.png">
    <img id="imprint" alt="" hidden>
    <header></header>
    <footer><strong></strong><svg width="120" height="120" viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="60" fill="#bcf54c"/>
      <path d="M36 60H83M61 37L84 60L61 83" stroke="#07182e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    </svg></footer></body></html>`)
  for (const kind of selected) {
    const card = cards[kind]
    await page.evaluate(async ({ card, brand }) => {
      document.body.classList.toggle('bench', card.scene === 'bench-v2')
      document.querySelector('#scene').src = brand + '/tennis/' + card.scene + '.webp'
      const imprint = document.querySelector('#imprint')
      imprint.style.display = card.mark ? 'block' : 'none'
      if (card.mark) {
        const { file, x, y, width, opacity } = card.mark
        imprint.src = brand + '/web/' + file + '.png'
        imprint.style.transform = 'translate(-50%, -50%) rotate(' + (card.mark.angle || 0) + 'deg)'
        Object.assign(imprint.style, { left: x + 'px', top: y + 'px', width: width + 'px', opacity })
      }
      await Promise.all(Array.from(document.images).filter(image => image.src).map(image => image.decode()))
      const title = document.querySelector('strong')
      title.textContent = card.headline
      const label = document.querySelector('header')
      label.textContent = card.label
      for (let size = 111; size >= 80; size--) {
        title.style.fontSize = size + 'px'
        if (title.offsetWidth <= 890) break
      }
      if (title.offsetWidth > 890 || label.offsetWidth > 540) throw Error('Invitation text overflows')
      if (card.scene === 'bench-v2') {
        const logo = imprint.getBoundingClientRect()
        const name = document.querySelector('#mark').getBoundingClientRect()
        const caption = label.getBoundingClientRect()
        if (Math.abs(logo.left + logo.width / 2 - (name.left + name.width / 2)) > 1 ||
            logo.bottom > name.top - 16 || name.bottom > caption.top - 16 || caption.right > 350) {
          throw Error('Check bench logo spacing and player label clearance')
        }
      }
    }, { card, brand })
    const path = resolve(folder, kind + '-v1.jpg')
    // Retain fine navy print against bright felt when the ball is small in frame.
    if (card.mark?.file === 'tiq-ball-print' && card.mark.width < 40) {
      const cover = await page.screenshot({ type: 'png' })
      await sharp(cover).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(path)
    } else {
      await page.screenshot({ path, quality: 92 })
    }
  }
}
