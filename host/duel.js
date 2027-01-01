// A match of two devices. The rules, the prediction and the rollback are in `engine/duel/link.blood`. This file carries the messages.
// Only a game for two loads it. `?duel=<room>` starts a match with the next device in that room.

/** Starts a match in a game of `loadGame`. It has no browser API, so Node can use it. */
export function openLink(game, seat, seed) {
  const link = game.call('nullblood_link_open', seat, seed)
  return {
    seat,
    frame: (seconds) => game.call('nullblood_link_frame', link, seconds),
    step: (ticks) => game.call('nullblood_link_step', link, ticks),
    /** The text for the other side. Send it after each frame. */
    message: () => game.call('nullblood_link_message', link),
    /** Takes a text of the other side. It ignores a text that is not a list. `Link.take` checks the numbers. */
    take(text) {
      let list
      try { list = JSON.parse(text) } catch { return }
      if (!Array.isArray(list) || game.stopped()) return
      const words = Uint32Array.from(list)
      game.guard(() => {
        const at = game.exports.blood_alloc(words.byteLength, 16) >>> 0
        new Uint32Array(game.exports.memory.buffer, at, words.length).set(words)
        game.call('nullblood_link_take', link, at, words.length)
        game.exports.blood_free(at, words.byteLength)
      })
    },
    /** `tick`, `settled`, the `stats` of `Link` and the state of the world that is final. */
    report: () => JSON.parse(game.call('nullblood_link_report', link)),
    close: () => game.call('nullblood_link_close', link, seed),
  }
}

const LOOK = `
  .partner { position: fixed; z-index: 1; top: calc(var(--safe-top) + 4px); left: calc(var(--safe-left) + 52px); right: calc(var(--safe-right) + 52px); height: 44px;
    display: grid; place-content: center; text-align: center; color: #FFC24A; font: 500 13px/1.2 system-ui; letter-spacing: 0.12em; text-decoration: none;
    text-shadow: 0 0 6px #0C0C0C, 0 0 2px #0C0C0C; transition: opacity 0.3s }
  .partner:not([href]) { pointer-events: none }
  @media (min-aspect-ratio: 6/5) { .partner { left: auto; right: calc(var(--safe-right) + 6px); width: calc(50vw - 50vh - 12px); height: auto; min-height: 44px } } /* The free column. */
  body:not([data-state=play]) .partner, body[data-busy] .partner[href] { opacity: 0; visibility: hidden }`

/** The line at the top of the page. With no match it is a link that starts one. */
function createLine() {
  const style = document.createElement('style')
  style.textContent = LOOK
  const line = document.createElement('a')
  line.className = 'partner'
  line.setAttribute('role', 'status')
  document.body.append(style, line)
  return line
}

/** Offers a match to a person who plays alone. */
export function offer() {
  const line = createLine()
  line.textContent = 'TWO PLAYERS'
  line.href = '?duel=1'
}

/**
 * Gives a game that plays alone until another device comes. `address` is the relay (`tools/lib/relay.mjs`). It pairs
 * the devices and gives each one its seat. `fail(message)` reports a fault.
 */
export function withPartner(game, address, fail) {
  const line = createLine()
  const say = (text) => { line.textContent = text }
  let link = null, socket, closed = false, heard = 0, away = false, told = false

  function connect() {
    if (closed || document.hidden || socket?.readyState < 2) return
    say('CONNECTING')
    socket = new WebSocket(address)
    socket.onopen = () => say('WAITING FOR THE OTHER PLAYER')
    socket.onmessage = ({ data }) => {
      heard = performance.now()
      if (link) { link.take(data); return }
      const { seat, seed } = JSON.parse(data) // The first text is from the relay.
      link = openLink(game, seat, seed)
      say('')
    }
    socket.onclose = () => {
      if (closed) return
      if (!game.stopped()) link?.close()
      say(link ? 'THE OTHER PLAYER LEFT' : 'NO CONNECTION')
      link = null
      away = told = false
      setTimeout(connect, 2000)
    }
  }
  // A page that nobody looks at does not wait for a partner.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); else if (!link) socket?.close() })
  connect()

  return {
    ...game,
    get exports() { return game.exports },
    get link() { return link },
    frame(seconds) {
      if (!link) { game.frame(seconds); return }
      link.frame(seconds)
      // A slow line keeps old messages. A new one has all that they have.
      if (socket.readyState === 1 && socket.bufferedAmount < 4096) socket.send(link.message())
      const silent = performance.now() - heard > 1500
      if (silent !== away) say((away = silent) ? 'THE OTHER PLAYER IS AWAY' : '')
      if (told || game.ticks() % 60) return
      const { broken } = link.report().stats
      if (broken) { told = true; fail(`The two devices have different worlds since tick ${broken}`) }
    },
    close() { closed = true; socket?.close(); game.close() },
  }
}
