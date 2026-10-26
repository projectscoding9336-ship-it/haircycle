// Generates the PWA icons as PNGs using only Node built-ins (no dependencies).
// Draws a rounded-square lavender gradient with a white droplet.
// Run: node scripts/make-icons.mjs
import zlib from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.join(__dirname, '..', 'public', 'icons')

// ---------- minimal PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const t = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])))
  return Buffer.concat([len, t, data, crc])
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const stride = width * 4 + 1
  const raw = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0 // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4)
  }
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))])
}

// ---------- shapes ----------
function insideRoundedRect(x, y, w, h, rad) {
  const dx = Math.max(rad - x, 0, x - (w - rad))
  const dy = Math.max(rad - y, 0, y - (h - rad))
  return dx * dx + dy * dy <= rad * rad
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by)
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy)
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay)
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNeg && hasPos)
}

function drawIcon(size, { maskable = false } = {}) {
  const ss = 2 // supersampling
  const W = size * ss
  const out = Buffer.alloc(size * size * 4)
  const top = [161, 138, 212] // #a18ad4
  const bottom = [111, 95, 168] // #6f5fa8
  const cx = W / 2
  const rad = W * (maskable ? 0.20 : 0.26) // droplet scale (smaller when maskable)
  const circleCy = W * (maskable ? 0.52 : 0.55)
  const circleR = rad * 0.78
  const apexY = circleCy - circleR * 2.05
  const corner = maskable ? W / 2 : W * 0.22 // maskable: full-bleed square (OS masks it)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = x * ss + sx + 0.5
          const py = y * ss + sy + 0.5
          const inBg = insideRoundedRect(px, py, W, W, corner)
          if (!inBg) continue
          const t = py / W
          let cr = top[0] + (bottom[0] - top[0]) * t
          let cg = top[1] + (bottom[1] - top[1]) * t
          let cb = top[2] + (bottom[2] - top[2]) * t
          // droplet = circle + triangle apex
          const inCircle = (px - cx) ** 2 + (py - circleCy) ** 2 <= circleR * circleR
          const inTri = pointInTriangle(px, py, cx, apexY, cx - circleR, circleCy, cx + circleR, circleCy)
          if (inCircle || inTri) {
            cr = 255
            cg = 255
            cb = 255
          }
          r += cr
          g += cg
          b += cb
          a += 255
        }
      }
      const n = ss * ss
      const i = (y * size + x) * 4
      out[i] = Math.round(r / n)
      out[i + 1] = Math.round(g / n)
      out[i + 2] = Math.round(b / n)
      out[i + 3] = Math.round(a / n)
    }
  }
  return out
}

// ---------- write files ----------
fs.mkdirSync(OUT_DIR, { recursive: true })

const targets = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true },
]

for (const { file, size, maskable } of targets) {
  const rgba = drawIcon(size, { maskable })
  fs.writeFileSync(path.join(OUT_DIR, file), encodePNG(size, size, rgba))
  console.log('wrote', path.join('public/icons', file), `${size}x${size}`)
}
console.log('done')
