// Loads one game module. It has no browser API, so Node can run a game without a GPU.

const utf8 = new TextEncoder()
const text = new TextDecoder()

/**
 * `submit(memory, address, words, staging, stagingWords)` gets each command buffer.
 * `sound(state, cues)` gets the audio commands as two byte arrays. They are copies.
 * `rumble(strong, weak, seconds)` gets the shake of the gamepad.
 */
export async function loadGame(bytes, submit, sound = () => {}, rumble = () => {}) {
  let answer = ''
  let failed = null
  let trapped // The first trap. Blood refuses each call into a module after one, so a later call tells this one again.
  const env = {
    nullblood_submit: (at, count, staging, stagingCount) => submit(e.memory.buffer, at >>> 0, count, staging >>> 0, stagingCount),
    nullblood_reply: (at, size) => { answer = text.decode(new Uint8Array(e.memory.buffer, at >>> 0, size)) },
    nullblood_sound: (state, stateSize, cues, cuesSize) => sound(
      new Uint8Array(e.memory.buffer, state >>> 0, stateSize).slice(), new Uint8Array(e.memory.buffer, cues >>> 0, cuesSize).slice()),
    nullblood_rumble: rumble,
  }
  // An error must not cross the Blood code: it would leave the game taken from its box, and Blood takes no call after it.
  // `guard` throws it when the call has returned.
  for (const [name, fn] of Object.entries(env)) env[name] = (...values) => { try { fn(...values) } catch (error) { failed ??= error } }
  // A build from before the engine got its name, 2026-12-29, says `ichor_`. The tools run such builds: an old visit, an old reference.
  for (const name of Object.keys(env)) env[name.replace('nullblood_', 'ichor_')] = env[name]
  const named = ({ exports }) => exports.ichor_open ? Object.fromEntries(Object.entries(exports).map(([name, value]) => [name.replace('ichor_', 'nullblood_'), value])) : exports
  const { module, instance } = await WebAssembly.instantiate(bytes, { env })
  let e = named(instance) // The only reference to the memory of the game. `close` drops it.
  e.__wasm_call_ctors?.()
  const scratch = e.blood_alloc(128, 16) >>> 0
  let game = 0n
  let initialSeed
  let work = 0 // The time of the last frame in ms. The size of the 3D picture depends on it.

  const tuned = new Map() // The knobs that differ from the game. They stay after a reset.
  const write = (string) => utf8.encodeInto(string, new Uint8Array(e.memory.buffer, scratch, 64)).written
  const tune = (name, value) => guard(() => e.nullblood_tune(game, scratch, write(name), value) !== 0)

  const floats = (list) => { new Float32Array(e.memory.buffer, scratch, list.length).set(list); return scratch }
  const words = (list) => { new Uint32Array(e.memory.buffer, scratch + 64, list.length).set(list); return scratch + 64 }

  // A Blood trap is a WebAssembly `unreachable`. The module keeps what failed and where.
  const guard = (fn) => {
    if (trapped) throw trapped
    let result
    try { result = fn() } catch (error) {
      const told = trapError(e, error)
      if (told.trap) trapped = told
      throw told
    }
    if (failed) {
      const error = failed
      failed = null
      throw error
    }
    return result
  }

  /** Calls an export with a list in the memory of the game: its place and its length, then `values`. */
  const lend = (name, bytes, size, values, result) => guard(() => {
    const room = bytes.length || 1
    const at = e.blood_alloc(room, 16) >>> 0
    new Uint8Array(e.memory.buffer, at).set(bytes)
    answer = ''
    const given = result(at, e[name](game, at, bytes.length / size, ...values))
    e.blood_free(at, room)
    return given
  })

  const snapshot = () => guard(() => {
    e.nullblood_state(game)
    const state = JSON.parse(answer)
    e.nullblood_input(game)
    const input = JSON.parse(answer)
    const snap = { seed: initialSeed, tick: Number(e.nullblood_ticks(game)), input, state }
    if (tuned.size) snap.tune = Object.fromEntries(tuned)
    return snap
  })
  return {
    get exports() { return e },
    /** True after a trap: each call then throws that trap. Ask before a call that only tidies up or reports. */
    stopped: () => trapped !== undefined,
    /**
     * Call it before you put back a copy of the whole memory, of `size` bytes. After a trap it makes a new instance for the copy:
     * the old one is dead, and its stack pointer, which is not in the memory, stays where the trap left it.
     */
    revive(size) {
      if (trapped) {
        e = named(new WebAssembly.Instance(module, { env }))
        trapped = undefined
        failed = null
      }
      const more = size - e.memory.buffer.byteLength // A new instance starts small, and a later copy can be larger than the first one.
      if (more > 0) e.memory.grow(Math.ceil(more / 65536))
    },
    /** For `duel.js`: runs `fn`, which calls the exports. A trap in it ends the game, as in each other call. */
    guard,
    /** For `duel.js`: a call of an export with the game as its first value. The answer is what the game replied, or the result. */
    call: (name, ...values) => guard(() => { answer = ''; return e[name](game, ...values) ?? answer }),
    /** The same with a text as the first value after the game. The level editor uses it, and its server, which has no open game. */
    told: (name, string, ...values) => lend(name, utf8.encode(string), 1, values, () => answer),
    /** The same with a list of floats. The answer is the list after the call. */
    lent: (name, list) => lend(name, new Uint8Array(new Float32Array(list).buffer), 4, [], (at) => new Float32Array(e.memory.buffer, at, list.length).slice()),
    /** Drops the memory of the game. Safari keeps the page after a leave, and all that the page still holds. No call can follow. */
    close() { e = undefined },
    /**
     * `screen`: width, height, dpr, and the top, right, bottom and left safe insets.
     * `caps`: feature bits and limits, in the order of `Caps.from_words`. Without it, the smallest device.
     * `debug`: the text of the debug menu (`debug.js`). Without it, the menu is off.
     */
    open(seed, quality, screen, caps = [], debug = '') {
      initialSeed = seed >>> 0
      guard(() => {
        if (game) e.nullblood_close(game)
        const bytes = utf8.encode(debug), at = e.blood_alloc(bytes.length || 1, 16) >>> 0
        new Uint8Array(e.memory.buffer, at).set(bytes)
        game = e.nullblood_open(seed, quality, floats(screen), screen.length, words(caps), caps.length, at, bytes.length)
        e.blood_free(at, bytes.length || 1)
        for (const [name, value] of tuned) tune(name, value)
      })
    },
    resize: (screen) => guard(() => e.nullblood_resize(game, floats(screen), screen.length)),
    /** Gives the bytes of a finished GPU read to the game. A read can end after the game stopped: then nobody wants it. */
    result(id, buffer) {
      if (trapped) return
      guard(() => {
        const at = e.blood_alloc(buffer.byteLength, 16) >>> 0
        new Uint8Array(e.memory.buffer, at).set(new Uint8Array(buffer))
        e.nullblood_result(game, id, at, buffer.byteLength / 4)
        e.blood_free(at, buffer.byteLength)
      })
    },
    /** Gives the saved text of earlier visits to the game. */
    recall(saved) {
      this.told('nullblood_recall', saved)
    },
    /** The text to save, or '' if nothing is new. */
    keep: () => guard(() => { answer = ''; e.nullblood_keep(game); return answer }),
    /** The host works beside the game, so the time of this frame says nothing about the size of the 3D picture (`Pace.work`). */
    disturb: () => { work = -1 },
    frame(seconds) {
      const from = performance.now()
      guard(() => e.nullblood_frame(game, seconds, work))
      work = performance.now() - from
    },
    step: (ticks) => guard(() => e.nullblood_step(game, ticks)),
    ticks: () => guard(() => Number(e.nullblood_ticks(game))),
    dropped: () => guard(() => Number(e.nullblood_dropped(game))),
    pointer: (id, x, y, width, height, down, mouse) =>
      guard(() => e.nullblood_pointer(game, id, x, y, width, height, down ? 1 : 0, mouse ? 1 : 0)),
    draw: (alpha = 0) => guard(() => e.nullblood_draw(game, alpha)),
    /** Counts one displayed frame of `ms` and gives the scale of the 3D picture. 0 only reads it. `engine/gfx/pace.blood` */
    pace: (ms = 0) => guard(() => e.nullblood_pace(game, ms)),
    /** The pixels of the 3D picture in the last frame: [width, height], or [0, 0] for a game without one. */
    sceneSize: () => guard(() => { const size = e.nullblood_scene_size(game) >>> 0; return [size >>> 16, size & 65535] }),
    /** The bodies with bones that moved in the last frame. A build from before 2026-12-29 does not count them. */
    skins: () => e.nullblood_skins && guard(() => e.nullblood_skins(game)),
    /** The first scale, from the time of one picture. Below 0 the scale stays 1. */
    paceStart: (ms) => guard(() => e.nullblood_pace_start(game, ms)),
    state: () => guard(() => { e.nullblood_state(game); return answer }),
    snapshot,
    hash: (value = snapshot()) => hash(value),
    /** Sets a value that the game names in `knobs`. It stays after a reset. */
    tune(name, value) {
      if (!Number.isFinite(value) || !tune(name, value)) throw Error(`no knob ${name} = ${value}`)
      tuned.set(name, value)
    },
    /** The values of `tune`. The time machine puts old ones back. */
    tuned,
    /** `{ name: { value, min, max } }` */
    knobs: () => guard(() => { e.nullblood_knobs(game); return JSON.parse(answer) }),
    /** The debug menu after a frame: what the page must do as bits, and the text for it. `facts` is '' or `name=value;name=value`. */
    debug: (facts) => lend('nullblood_debug', utf8.encode(facts), 1, [], (_, bits) => ({ bits, answer })),
    /** What the game wants from the page now (`Sim.asks`). */
    asks() {
      const bits = guard(() => e.nullblood_asks(game))
      return { mouse: (bits & 1) > 0, menu: (bits & 2) > 0, open: (bits & 4) > 0, leaves: (bits & 8) > 0, debug: (bits & 32) > 0, letters: !(bits & 64), next: bits & 16 ? answer : '' }
    },
    key: (code, down) => guard(() => e.nullblood_key(game, scratch, write(code), down ? 1 : 0)),
  }
}

const TRAPS = { 1: 'integer overflow', 4: 'index out of bounds', 5: '`requires` failed', 9: 'assert failed' }

/**
 * Where a trap is, innermost first. `tools/build` keeps the function names, so the stack of the browser has them.
 * `tools/pack` takes them away: then these are the numbers of the functions, and `tools/names` turns them into names.
 */
export function placesOf(stack) {
  const names = [...stack.matchAll(/blood\$([\w.]+)\$[0-9a-f]{32}/g)].slice(0, 4).map((m) => m[1])
  return names.length ? names : [...stack.matchAll(/wasm-function\[(\d+)\](?::(0x[0-9a-f]+))?/g)].slice(0, 8).map(([, n, at]) => `function ${n}${at ? ` at ${at}` : ''}`)
}

function trapError(e, error) {
  // A call that goes too deep ends the module too, but it is an error of the browser and not a trap of Blood.
  if (/call stack|recursion/i.test(error.message)) return Object.assign(Error(`Blood trap: calls that are too deep\n  in ${placesOf(`${error.stack}`).join('\n  from ')}`, { cause: error }), { trap: true })
  if (!(error instanceof WebAssembly.RuntimeError)) return error
  const [kind, expr] = new Uint32Array(e.memory.buffer, e.__blood_last_trap_ptr() >>> 0, 2)
  return Object.assign(Error(`Blood trap: ${TRAPS[kind] ?? `kind ${kind}`}, expression ${expr}\n  in ${placesOf(`${error.stack}`).join('\n  from ')}`, { cause: error }), { trap: true })
}

/** FNV-1a over a JSON snapshot. Sort object keys and keep array order.
 * Games must expose integers outside the JS safe range as strings. */
export function hash(value) {
  const s = JSON.stringify(value, (_, item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
  })
  let h = 0x811c9dc5
  for (const b of utf8.encode(s)) h = Math.imul(h ^ b, 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}
