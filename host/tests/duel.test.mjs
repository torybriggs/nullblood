import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import test from 'node:test'
import { relay } from '../../tools/lib/relay.mjs'

async function serve(t) {
  const server = createServer()
  relay(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const { port } = server.address()
  /** The messages wait in an inbox, because the first one can come with the answer of the server. */
  const join = async (room) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/duel?room=${room}`)
    t.after(() => socket.close())
    const inbox = [], waits = []
    socket.onmessage = ({ data }) => { if (waits.length) waits.shift()(data); else inbox.push(data) }
    await once(socket, 'open')
    const next = () => inbox.length ? Promise.resolve(inbox.shift()) : new Promise((resolve) => waits.push(resolve))
    return { socket, inbox, next, send: (text) => socket.send(text) }
  }
  return { port, join }
}

test('two devices of a room get two seats and one seed, and hear each other', { timeout: 5000 }, async (t) => {
  const { join } = await serve(t)
  const a = await join('x'), stranger = await join('y'), b = await join('x')
  const [one, two] = [JSON.parse(await a.next()), JSON.parse(await b.next())]
  assert.deepEqual([one.seat, two.seat], [0, 1])
  assert.equal(one.seed, two.seed)
  for (const text of ['[1,2]', `[${'9,'.repeat(200)}9]`]) { // The second one needs the longer header.
    a.send(text)
    assert.equal(await b.next(), text)
    b.send(text)
    assert.equal(await a.next(), text)
  }
  assert.deepEqual(stranger.inbox, [], 'a device of another room got a message')
  const ended = once(a.socket, 'close')
  b.socket.close()
  await ended
  // The room is free for the next two.
  const c = await join('x'), d = await join('x')
  assert.equal(JSON.parse(await c.next()).seat, 0)
  assert.equal(JSON.parse(await d.next()).seat, 1)
})

test('a page of another site cannot use the relay', { timeout: 5000 }, async (t) => {
  const { port } = await serve(t)
  for (const [path, origin] of [['/duel', 'https://example.com'], ['/duel', 'null'], ['//', undefined]]) {
    const headers = { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': 'eA==', ...(origin && { origin }) }
    const ask = request({ port, host: '127.0.0.1', path, headers })
    ask.on('upgrade', () => assert.fail(`the relay accepted ${origin}`))
    ask.end()
    await once(ask, 'error')
  }
})
