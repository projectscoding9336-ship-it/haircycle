// Step 7: hidden-tab pausing is user-visible and the 3D stays optional.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const home = readFileSync(new URL('../src/components/UniverseHome.jsx', import.meta.url), 'utf8')

test('hidden tab pauses the scene and explains it', () => {
  assert.match(home, /paused=\{hidden \|\| paused\}/)
  assert.match(home, /hidden && enabled/)
  assert.match(home, /tab is in the background/)
  assert.match(home, /document.addEventListener\('visibilitychange', onVisibility\)/)
})

test('one canvas policy: the scene only mounts after the Universe opens', () => {
  assert.match(home, /everOpened/)
  assert.match(home, /show3D && everOpened \?/)
  assert.match(home, /fallback=\{<Universe2D/)
})