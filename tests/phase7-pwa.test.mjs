// Phase 7: production PWA assets and safe cache versioning.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')

test('manifest is installable: names, standalone display, start URL and icons', () => {
  assert.ok(manifest.name && manifest.short_name)
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.scope, './')
  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.type}`)
  assert.ok(sizes.includes('192x192:image/png'))
  assert.ok(sizes.includes('512x512:image/png'))
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'))
})

test('manifest theme matches the app theme-color meta', () => {
  assert.match(html, /name="theme-color" content="#faf6ef"/)
  assert.equal(manifest.theme_color, '#faf6ef')
  assert.equal(manifest.background_color, '#faf6ef')
})

test('service worker uses a v4 cache, clears old caches and caches the shell', () => {
  assert.match(sw, /const CACHE = 'haircycle-life-v4'/)
  assert.match(sw, /keys\(\)/)
  assert.match(sw, /caches\.delete\(k\)/)
  for (const asset of ['./index.html', './manifest.webmanifest', './icons/icon-192.png']) {
    assert.ok(sw.includes(asset), `${asset} is precached`)
  }
})

test('service worker registration is production-only and local-first', () => {
  assert.match(main, /'serviceWorker' in navigator/)
  assert.match(main, /import\.meta\.env\.PROD/)
  assert.match(main, /register\('\.\/sw\.js'\)/)
})
