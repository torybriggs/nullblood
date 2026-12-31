// `tools/lib/hold.mjs`: some runs take and free one lock as fast as they can, and none ends with an error.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../../tools/lib/files.mjs'

test('a run that takes the lock while the last one still frees it causes no error', async () => {
  const name = `test-${process.pid}`, file = JSON.stringify(join(root, 'tools/lib/hold.mjs'))
  const code = `import { hold } from ${file}; for (const to = Date.now() + 1500; Date.now() < to;) hold('${name}')()`
  const run = () => new Promise((done) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'ignore', 'pipe'] })
    let text = ''
    child.stderr.on('data', (d) => { text += d })
    child.on('close', (status) => done(status ? text : ''))
  })
  assert.deepEqual(await Promise.all([run(), run(), run(), run()]), ['', '', '', ''])
  assert.ok(!existsSync(join(root, '.build/locks', name)))
})
