// A WebSocket relay for two players, with no package: the few parts of RFC 6455 that short text messages need.
// It pairs the devices of one room in the order of their arrival, gives each one a seat, and passes each text to the other.
import { createHash } from 'node:crypto'

const LIMIT = 16384 // Bytes that one device can have in its buffer. A message has about 100.
const ALIVE = 15_000 // ms with no byte. A game sends 60 messages a second, and a page that waits answers a ping.

function frame(op, text = '') {
  const body = Buffer.from(text)
  const head = body.length < 126 ? Buffer.from([0x80 | op, body.length]) : Buffer.from([0x80 | op, 126, body.length >> 8, body.length & 255])
  return Buffer.concat([head, body])
}

/** Calls `text` for each message of a browser. It answers a ping and a close. A device that does not read gets no answer, so the memory stays small. */
function read(socket, text) {
  let kept = Buffer.alloc(0), over = false
  socket.on('data', (bytes) => {
    if (over) return
    kept = Buffer.concat([kept, bytes])
    for (;;) {
      if (kept.length < 2) return
      const op = kept[0] & 15, short = kept[1] & 127
      const at = short === 126 ? 4 : 2
      if (!(kept[0] & 128) || !(kept[1] & 128) || short === 127) { socket.destroy(); return } // No parts, no plain and no giant messages.
      if (kept.length < at + 4) return
      const size = short === 126 ? kept.readUInt16BE(2) : short
      if (size > LIMIT) { socket.destroy(); return }
      if (kept.length < at + 4 + size) return
      const mask = kept.subarray(at, at + 4)
      const body = Buffer.from(kept.subarray(at + 4, at + 4 + size).map((b, i) => b ^ mask[i & 3]))
      kept = kept.subarray(at + 4 + size)
      if (op === 8) { over = true; socket.end(frame(8)); return }
      if (op === 9 && size < 126 && socket.writableLength < LIMIT) socket.write(frame(10, body))
      if (op === 1) text(body.toString())
    }
  })
}

/** Adds the relay to a server of `node:http` at `/duel?room=<name>`. A device that sends no byte for `alive` ms has left. */
export function relay(server, alive = ALIVE) {
  const waiting = new Map() // For each room: the socket with no partner.
  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {}) // An error with no listener stops the server.
    socket.unshift(head)
    const url = URL.parse(request.url, 'http://x')
    const key = request.headers['sec-websocket-key']
    // Another site must not use a browser of ours to come in.
    const { origin, host } = request.headers
    if (url?.pathname !== '/duel' || !key || (origin && URL.parse(origin)?.host !== host)) { socket.destroy(); return }
    const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    socket.setNoDelay(true)
    // A timeout of the socket also counts our own pings, so a phone with no network would stay for ever.
    let heard = Date.now()
    socket.on('data', () => { heard = Date.now() })
    socket.on('end', () => socket.destroy())
    const ping = setInterval(() => { if (Date.now() - heard > alive) socket.destroy(); else if (socket.writable) socket.write(frame(9)) }, alive / 3)
    const room = (url.searchParams.get('room') ?? '').slice(0, 64)
    let other = waiting.get(room)
    const join = (partner) => { other = partner }
    socket.on('close', () => {
      clearInterval(ping)
      if (waiting.get(room)?.socket === socket) waiting.delete(room)
      other?.socket.end(frame(8))
    })
    read(socket, (text) => { if (other && other.socket.writableLength < LIMIT) other.socket.write(frame(1, text)) })
    if (!other) { waiting.set(room, { socket, join }); return }
    waiting.delete(room)
    other.join({ socket })
    const seed = Math.floor(Math.random() * 2 ** 31)
    other.socket.write(frame(1, JSON.stringify({ seat: 0, seed })))
    socket.write(frame(1, JSON.stringify({ seat: 1, seed })))
  })
}
