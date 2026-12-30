// The page of the Safari tests: it has its own graphics process, and nothing of it stays.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { test } from 'node:test'
import { mac } from '../../tools/lib/os.mjs'
import { withSafari } from '../../tools/lib/safari.mjs'

const skip = !mac && 'WebKit runs only on a Mac'

const lives = (pid) => spawnSync('ps', ['-o', 'pid=', '-p', `${pid}`], { encoding: 'utf8' }).stdout.trim() !== ''
const gone = async (pid) => { for (let i = 0; i < 1200 && lives(pid); i++) await sleep(50); return !lives(pid) }

test('a page runs a script, names its error, and has live frames', { skip }, async () => {
  const pid = await withSafari(async ({ open, run, size, pid }) => {
    await size(951, 640)
    await open('data:text/html,<title>one</title>')
    assert.deepEqual(await run('return [document.title, innerWidth, document.hidden]'), ['one', 951, false])
    assert.equal(await run('await new Promise((r) => requestAnimationFrame(r))'), undefined)
    await assert.rejects(run(`throw Error('no road')`), /no road/)
    return pid
  })
  assert.ok(await gone(pid))
})

test('a script that never ends stops at the limit', { skip }, async () => {
  let pid
  await assert.rejects(withSafari((page) => { pid = page.pid; return page.run('await new Promise(() => {})') }, 2), /no answer from WebKit in 2 s/)
  assert.ok(await gone(pid))
})

test('the program ends when its test is killed', { skip }, async () => {
  const code = `import { withSafari } from '${new URL('../../tools/lib/safari.mjs', import.meta.url)}'
    await withSafari(async ({ pid, run }) => { await run('return 1'); console.log(pid); await new Promise(() => {}) })`
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] })
  const pid = parseInt(`${(await once(child.stdout, 'data'))[0]}`)
  assert.ok(lives(pid))
  child.kill('SIGKILL')
  assert.ok(await gone(pid))
})
