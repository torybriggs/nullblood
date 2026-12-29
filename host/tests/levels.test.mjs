import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import { mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLevels, stamp } from '../../tools/lib/levels.mjs'
import { root } from '../../tools/lib/files.mjs'

const HEAD = 'namespace hop\n\n/// A comment.\npub const YARD: str = r"'
const ours = { host: 'mac.tail1.ts.net:8455', origin: 'https://mac.tail1.ts.net:8455', 'content-type': 'application/json' }

const names = ['127.0.0.1', 'mac.tail1.ts.net']

async function place() {
  const root = await mkdtemp(join(tmpdir(), 'levels-'))
  const folder = join(root, 'games/hop/levels')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'yard.blood'), `${HEAD}\nold\n"\n`)
  await writeFile(join(root, 'games/hop/world.blood'), `${HEAD}\nold\n"\n`)
  await writeFile(join(folder, 'code.blood'), '// = r"\npub fn f() {}\n// "\n')
  await symlink(join(root, 'games/hop/world.blood'), join(folder, 'link.blood'))
  const check = async (_, game, text) => text.includes('bad') ? [{ line: 1, text: `${game} has no bad` }] : []
  const levels = createLevels(root, { check, names })
  const ask = (path, request) => levels(path, Object.assign(request, { headers: request.headers ?? ours }))
  const put = (body, headers = ours, path = '/level/hop/yard') =>
    ask(path, Object.assign(Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]), { method: 'PUT', headers }))
  return { root, ask, put, read: () => readFile(join(folder, 'yard.blood'), 'utf8') }
}

test('a save changes only the text of the level', async () => {
  const { ask, put, read } = await place()
  const level = await ask('/level/hop/yard', { method: 'GET' })
  assert.deepEqual(level, { file: 'games/hop/levels/yard.blood', text: '\nold\n', stamp: stamp('\nold\n') })
  const saved = await put({ text: '\nnew // é\n', stamp: level.stamp })
  assert.equal(await read(), `${HEAD}\nnew // é\n"\n`)
  await put({ text: '\nold\n', stamp: saved.stamp })
  assert.equal(await read(), `${HEAD}\nold\n"\n`)
})

test('a save over a newer file is refused', async () => {
  const { put, read } = await place()
  await assert.rejects(put({ text: 'x', stamp: stamp('other') }), { status: 409 })
  assert.match(await read(), /old/)
})

test('the text cannot end its string, and a page of another site cannot save', async () => {
  const { put, read } = await place()
  const from = stamp('\nold\n')
  for (const text of ['"\npub fn bad() {}', 'a\0b', 'a\rb', 7]) await assert.rejects(put({ text, stamp: from }), { status: 400 })
  for (const more of [{ origin: 'https://evil.example' }, { origin: undefined }, { origin: 'null' }, { host: 'evil.example', origin: 'https://evil.example' }, { host: 'evil.tail2.ts.net', origin: 'https://evil.tail2.ts.net' }, { origin: 'http://mac.tail1.ts.net:8455' }]) {
    await assert.rejects(put({ text: 'x', stamp: from }, { ...ours, ...more }), { status: 403 })
  }
  await assert.rejects(put({ text: 'x', stamp: from }, { ...ours, 'content-type': 'text/plain' }), { status: 415 })
  await assert.rejects(put({ text: 'x'.repeat(600000), stamp: from }), { status: 413 })
  assert.match(await read(), /old/)
})

test('a text that the game cannot read is not saved', async () => {
  const { root, put, read } = await place()
  await assert.rejects(put({ text: 'bad', stamp: stamp('\nold\n') }), { status: 422, message: 'line 1: hop has no bad' })
  await assert.rejects(put('{', ours), { status: 400 })
  assert.match(await read(), /old/)
  // With no build there is no reader, so there is no save.
  const real = createLevels(root, { names })
  const request = Object.assign(Readable.from([Buffer.from(JSON.stringify({ text: 'x', stamp: stamp('\nold\n') }))]), { method: 'PUT', headers: ours })
  await assert.rejects(real('/level/hop/yard', request), { status: 409 })
})

const serve = (more, env = {}) => {
  const port = String(20000 + Math.floor(Math.random() * 20000))
  const server = spawn(process.execPath, ['tools/serve', port, ...more], { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  return { server, url: `http://127.0.0.1:${port}/level/lablevel/yard`, origin: `http://127.0.0.1:${port}` }
}

test('a published or frozen copy has no save', async () => {
  for (const SERVE_DIST of ['/tmp', '']) {
    const { server } = serve(['--edit'], { SERVE_DIST })
    assert.equal((await once(server, 'exit'))[0], 1)
  }
  const { server, url, origin } = serve([])
  try {
    await once(server.stdout, 'data')
    for (const method of ['GET', 'PUT']) {
      const answer = await fetch(url, { method, headers: { origin, 'content-type': 'application/json' }, body: method === 'PUT' ? '{}' : undefined })
      assert.equal(answer.status, 404)
    }
  } finally { server.kill() }
})

// `tools/build lablevel` makes the reader. The merge has it.
test('the true reader refuses a fault through the true server', { skip: !existsSync(join(root, 'dist/lablevel/game.wasm')) || statSync(join(root, '.git')).isDirectory() }, async () => {
  const { server, url, origin } = serve(['--edit'])
  try {
    await once(server.stdout, 'data')
    const level = await (await fetch(url)).json()
    const answer = await fetch(url, { method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ text: `${level.text}\nwallx at 0 0 0`, stamp: level.stamp }) })
    assert.equal(answer.status, 422)
    assert.match(await answer.text(), /no kind `wallx`/)
  } finally { server.kill() }
})

test('only a level file has an address', async () => {
  const { ask, put } = await place()
  for (const path of ['/level/hop/world', '/level/hop/../world', '/level/../games/hop', '/level/hop/yard.blood', '/level/Hop/yard', '/level/hop', '/level/hop/link', '/level/hop/code']) {
    await assert.rejects(ask(path, { method: 'GET' }), (e) => e.status === 400 || e.status === 404)
    await assert.rejects(put({ text: 'x', stamp: '' }, ours, path), (e) => e.status === 400 || e.status === 404)
  }
  for (const url of ['/level/x/../hop/yard', '/level/x/%2e%2e/hop/yard']) await assert.rejects(ask('/level/hop/yard', { method: 'GET', url }), { status: 400 })
  await assert.rejects(ask('/level/hop/yard', { method: 'GET', headers: { host: 'evil.example' } }), { status: 403 })
})

test('a plain clone is a place to edit, and the checkout of tools/merge is not', async () => {
  const { root } = await place()
  await mkdir(join(root, '.git'))
  createLevels(root)
  await writeFile(join(root, '.git/ichor-merge.log'), '')
  assert.throws(() => createLevels(root), /checkout of tools\/merge/)
})
