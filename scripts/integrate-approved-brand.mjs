import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import sharp from 'sharp'

// Export each approved outline once and reuse the same bytes at every alias.
const aliases = {
  'b2/TenAceIQ-B2-White-Plain.svg': ['web/header-logo-transparent.png', 'web/footer-logo-dark-bg.png', 'logos/tenaceiq-full-transparent.png', 'logos/tenaceiq-full-white.png'],
  'b2/TenAceIQ-B2-Navy-Plain.svg': ['web/header-logo-light-bg.png', 'web/footer-logo-light-bg.png', 'logos/tenaceiq-full-for-light-bg.png', 'logos/tenaceiq-full-black.png'],
  'b2/Stacked-B2-White-Plain.svg': ['web/stacked-white.png'],
  'tiq-solid/05-TiQ-Solid-White-Plain.svg': ['web/home-watermark.png', 'logos/tenaceiq-iq-white.png', 'logos/tenaceiq-iq-transparent.png'],
  'tiq-solid/01-TiQ-Solid-Navy-Plain.svg': ['web/header-iq-light-bg.png', 'logos/tenaceiq-iq-black.png', 'logos/tenaceiq-iq-for-light-bg.png'],
}

const iconAliases = {
  'app-icon-1024.png': ['public/brand/web/header-iq-compact.png'],
  'apple-touch-icon.png': ['public/apple-touch-icon.png', 'public/apple-touch-icon-180x180.png', 'public/apple-touch-icon-precomposed.png', 'app/apple-icon.png'],
  'pwa-192.png': ['public/android-chrome-192x192.png'],
  'pwa-512.png': ['public/android-chrome-512x512.png'],
  'favicon-16.png': ['public/favicon-16x16.png'],
  'favicon-32.png': ['public/favicon-32x32.png'],
  'favicon.ico': ['app/favicon.ico'],
}

for (const [original, destinations] of Object.entries(iconAliases)) {
  for (const destination of destinations) {
    await copyFile(`public/brand/icons/${original}`, destination)
  }
}

for (const [original, destinations] of Object.entries(aliases)) {
  const png = await sharp(`public/brand/apparel/${original}`, { density: 144 }).png().toBuffer()
  for (const alias of destinations) {
    const destination = `public/brand/${alias}`
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, png)
  }
}
