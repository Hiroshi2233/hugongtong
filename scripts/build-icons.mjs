import { statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const assets = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
const source = join(assets, 'app-icon-source.png')

const base = sharp(source).resize(1024, 1024, { fit: 'cover' }).png()
const baseBuffer = await base.toBuffer()

// Full-bleed app icon
await sharp(baseBuffer).toFile(join(assets, 'icon.png'))

// Favicon
await sharp(baseBuffer).resize(64, 64).png().toFile(join(assets, 'favicon.png'))

// Splash mark: rounded-square card with transparent corners
const splashSize = 768
const splashRadius = 168
const splashRect = await sharp(baseBuffer)
  .resize(splashSize, splashSize)
  .composite([
    {
      input: Buffer.from(
        `<svg width="${splashSize}" height="${splashSize}"><rect width="${splashSize}" height="${splashSize}" rx="${splashRadius}" ry="${splashRadius}" fill="#fff"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ])
  .png()
  .toBuffer()
await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: splashRect, left: 128, top: 128 }])
  .png()
  .toFile(join(assets, 'splash-icon.png'))

// Adaptive foreground: softly blurred backdrop + centered scene inside the safe zone
const bgLayer = await sharp(baseBuffer).blur(38).modulate({ brightness: 1.04 }).png().toBuffer()
const sceneSize = 840
const scene = await sharp(baseBuffer)
  .resize(sceneSize, sceneSize)
  .composite([
    {
      input: Buffer.from(
        `<svg width="${sceneSize}" height="${sceneSize}"><defs><filter id="f"><feGaussianBlur stdDeviation="14"/></filter></defs><rect x="16" y="16" width="${sceneSize - 32}" height="${sceneSize - 32}" rx="196" ry="196" fill="#fff" filter="url(#f)"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ])
  .png()
  .toBuffer()
await sharp(bgLayer)
  .composite([{ input: scene, left: (1024 - sceneSize) / 2, top: (1024 - sceneSize) / 2 }])
  .png()
  .toFile(join(assets, 'android-icon-foreground.png'))

// Monochrome icon: white arch + lightning cutout + wave line
const mono = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <mask id="arch">
      <rect width="1024" height="1024" fill="black"/>
      <path d="M312 512 A200 200 0 0 1 712 512 L712 772 Q712 800 684 800 L340 800 Q312 800 312 772 Z" fill="white"/>
      <path d="M524 438 L410 616 L502 616 L448 792 L632 568 L534 568 L590 438 Z" fill="black"/>
    </mask>
  </defs>
  <rect width="1024" height="1024" fill="white" mask="url(#arch)"/>
  <path d="M214 856 Q356 812 512 852 T810 848" fill="none" stroke="white" stroke-width="34" stroke-linecap="round"/>
</svg>`
await sharp(Buffer.from(mono)).png().toFile(join(assets, 'android-icon-monochrome.png'))

for (const name of [
  'icon.png',
  'favicon.png',
  'splash-icon.png',
  'android-icon-foreground.png',
  'android-icon-monochrome.png',
]) {
  const fileInfo = statSync(join(assets, name))
  console.log(`${name.padEnd(30)} ${(fileInfo.size / 1024).toFixed(0)} KB`)
}
