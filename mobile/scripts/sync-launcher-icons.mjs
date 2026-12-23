import { readFile, writeFile } from 'node:fs/promises'
import { appIcon } from '../../scripts/app-icon.mjs'
import sharp from 'sharp'
import { iosIcon } from './ios-icon.mjs'

// Capacitor recreates both native projects outside version control.
const platform = process.env.CAPACITOR_PLATFORM_NAME || process.argv[2]
if (platform === 'ios') {
  const catalog = new URL('../ios/App/App/Assets.xcassets/AppIcon.appiconset/', import.meta.url)
  const { images } = JSON.parse(await readFile(new URL('Contents.json', catalog), 'utf8'))
  const name = images.find(image => image.size === '1024x1024')?.filename
  if (!name || !/^[\w@-]+\.png$/.test(name)) throw new Error('Unexpected iOS icon catalog')
  await writeFile(new URL(name, catalog), await iosIcon())
}

if (platform === 'android') {
  const res = new URL('../android/app/src/main/res/', import.meta.url)
  await writeAndroidIcons((path, data) => writeFile(new URL(path, res), data))
}

export async function writeAndroidIcons(save) {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
  // Keep both the T and the Q inside the 66 dp safe circle at all densities.
  const placement = { width: 56.9, x: -1, y: -2 }
  for (const [density, scale] of Object.entries(densities)) {
    const prefix = `mipmap-${density}/ic_launcher`
    await save(prefix + '.png', await appIcon(48 * scale))
    const render = (canvas, viewport, foreground) => appIcon(canvas * scale, {
      width: placement.width / viewport,
      x: 0.5 + placement.x / viewport,
      y: 0.5 + placement.y / viewport,
      foreground,
    })
    await save(prefix + '_round.png', await render(48, 68, false))
    await save(prefix + '_foreground.png', await render(108, 108, true))
  }
  // Extend the court beyond the visible 72 dp viewport for launcher motion.
  const court = new URL('../../public/brand/icons/court-gloss.svg', import.meta.url)
  const background = await sharp(await readFile(court)).resize(288, 288)
    .extend({ top: 72, bottom: 72, left: 72, right: 72, extendWith: 'copy' })
    .removeAlpha().png().toBuffer()
  await save('mipmap-xxxhdpi/ic_launcher_court.png', background)
  const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_court"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`
  for (const suffix of ['', '_round']) {
    await save('mipmap-anydpi-v26/ic_launcher' + suffix + '.xml', adaptive)
  }
}
