// The relay for two players against bad devices. It must stay alive, because the server of the gallery has it.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer, get } from 'node:http'
import { connect } from 'node:net'
import { join } from 'node:path'
import { root } from '../lib/files.mjs'
import { relay } from '../lib/relay.mjs'

const ALIVE = 600
const server = createServer((_, response) => response.end('ok'))
relay(server, ALIVE)
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const { port } = server.address()
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/** A device that is not a browser. */
function raw(room, path = '/duel') {
  const s = connect(port, '127.0.0.1')
  s.on('error', () => {})
  s.write(`GET ${path}?room=${room} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: abc\r\n\r\n`)
  return s
}
function browser(room) {
  const w = new WebSocket(`ws://127.0.0.1:${port}/duel?room=${room}`)
  w.got = []
  w.onmessage = ({ data }) => w.got.push(data)
  return w
}
function frame(op, size) {
  const head = size < 126 ? [0x80 | op, 0x80 | size] : [0x80 | op, 0xfe, size >> 8, size & 255]
  return Buffer.concat([Buffer.from([...head, 0, 0, 0, 0]), Buffer.alloc(size, 65)])
}

// Bytes that are no message, parts, messages that are too large, and a cut line.
for (const bytes of [Buffer.from([0x81, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9]), Buffer.from([1, 0x85]), Buffer.from('GET / HTTP/1.1\r\n\r\n'), frame(1, 16385), frame(8, 100), Buffer.alloc(1e6, 0x81)]) {
  const s = raw('bad')
  await wait(10)
  s.write(bytes)
  await wait(10)
  s.resetAndDestroy()
}
for (const path of ['/duel%', '//', '/other']) raw('bad', path)

// A device that sends pings and never reads.
const flood = raw('flood'), before = process.memoryUsage().arrayBuffers
flood.pause()
for (let i = 0; i < 20000; i++) if (!flood.write(frame(9, 125))) await once(flood, 'drain', { signal: AbortSignal.timeout(5000) })
await wait(50)
assert(process.memoryUsage().arrayBuffers - before < 8e6, 'the answers to pings fill the memory')
flood.destroy()

// A third device waits, and it gets the next partner. The device that stays is told that its partner left.
const [a, b] = [browser('three'), browser('three')]
await wait(50)
const c = browser('three')
await wait(50)
assert.deepEqual([a, b, c].map((w) => w.got.length), [1, 1, 0])
assert.deepEqual([...new Set([a, b].map((w) => JSON.parse(w.got[0]).seat))].sort(), [0, 1])
a.send('x'.repeat(16000))
await wait(50)
assert.equal(b.got[1].length, 16000)
a.close()
await wait(50)
assert.equal(b.readyState, WebSocket.CLOSED)
const d = browser('three')
await wait(50)
assert.deepEqual([c, d].map((w) => w.got.length), [1, 1])

// A phone with no network does not say that it leaves. It must not get a partner.
const lost = raw('lost'), half = raw('half')
lost.resume(); half.resume()
half.end()
await wait(ALIVE * 2)
const [e, f] = [browser('lost'), browser('half')]
await wait(50)
assert.deepEqual([e, f].map((w) => w.got.length), [0, 0], 'a device that left got a partner')
// A browser that waits answers the pings, so it stays.
await wait(ALIVE * 2)
assert.equal(e.readyState, WebSocket.OPEN)
assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'ok')

// An address that is not correct must not stop the server of the gallery.
const free = createServer().listen(0, '127.0.0.1')
await once(free, 'listening')
const gallery = free.address().port
await new Promise((done) => free.close(done))
const child = spawn(process.execPath, [join(root, 'tools/serve'), String(gallery)], { stdio: ['ignore', 'pipe', 'inherit'] })
process.on('exit', () => child.kill())
await once(child.stdout, 'data')
for (const path of ['/%', '//', '/%2e%2e/%2e%2e/package.json']) {
  const answer = await new Promise((done, fail) => get({ host: '127.0.0.1', port: gallery, path }, done).on('error', fail))
  assert.equal(answer.statusCode, 404, path)
  answer.resume()
}
console.log('bad bytes, ping flood, three devices, lost devices and bad addresses')
process.exit()
