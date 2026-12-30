// Offline audio for tools: runs the synth of a built game in Node, measures it and writes WAV and PNG.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { PART, samples as pack } from '../../host/audio.js'
import { root } from './files.mjs'
import { mac, need } from './os.mjs'

export const RATE = 48000
const QUANTUM = 128

/** One synth without a browser. `render(samples)` gives { left, right }. With `net`, in Mbit/s, the files come one after the other as on a slow network. */
export async function openSynth(game = 'labaudio', seed = 1, net = Infinity) {
  const module = await WebAssembly.compile(await readFile(join(root, 'dist', game, 'synth.wasm')))
  const env = Object.fromEntries(WebAssembly.Module.imports(module).map((i) => [i.name, () => 0]))
  const { exports: e } = await WebAssembly.instantiate(module, { env })
  e.__wasm_call_ctors?.()
  const synth = e.nullblood_audio_open(seed)
  const at = e.blood_alloc(QUANTUM * 8, 16) >>> 0
  /** The page does this in `host/audio.js`. */
  const give = (file) => {
    const { rate, sides } = readSound(join(root, 'dist', game, 'assets', file)), frames = sides[0].length
    for (let from = 0; from < frames; from += PART) {
      const part = pack(sides, from), name = e.blood_alloc(file.length, 16) >>> 0, p = e.blood_alloc(part.byteLength, 16) >>> 0
      new Uint8Array(e.memory.buffer, name).set(Buffer.from(file))
      new Int16Array(e.memory.buffer, p).set(part)
      e.nullblood_audio_give(synth, name, file.length, rate, sides.length, frames, p, part.length)
      e.blood_free(name, file.length)
      e.blood_free(p, part.byteLength)
    }
  }
  const coming = []
  let clock = 0
  const arrive = () => { while (coming[0]?.at <= clock) give(coming.shift().file) }
  const feed = (bytes) => {
    arrive()
    if (!bytes.length) return
    const p = e.blood_alloc(bytes.length, 16) >>> 0
    new Uint8Array(e.memory.buffer, p).set(bytes)
    e.nullblood_audio_feed(synth, p, bytes.length)
    e.blood_free(p, bytes.length)
    for (let size; (size = e.nullblood_audio_wanted(synth, at, QUANTUM * 8));) {
      const file = Buffer.from(e.memory.buffer, at, size).toString(), long = statSync(join(root, 'dist', game, 'assets', file)).size * 8 / net / 1e6
      if (long) coming.push({ file, at: Math.max(clock, coming.at(-1)?.at ?? 0) + long * RATE })
      else give(file)
    }
  }
  return {
    feed,
    /** The files that came since the last call. The page tells them to the game: result 0 of `host/web`. */
    came() { const ids = []; for (let id; (id = e.nullblood_audio_arrived(synth) >>> 0);) ids.push(id); return ids },
    busy: () => e.nullblood_audio_busy(synth),
    most: () => e.nullblood_audio_most(synth),
    stolen: () => e.nullblood_audio_stolen(synth),
    memory: () => e.memory.buffer.byteLength,
    play(name, amount = 0.5, volume = 1, pitch = 1, pan = 0) {
      const { written } = new TextEncoder().encodeInto(name, new Uint8Array(e.memory.buffer, at, 64))
      if (!e.nullblood_audio_try(synth, at, written, amount, volume, pitch, pan)) throw Error(`no sound "${name}"`)
    },
    stop: () => e.nullblood_audio_reset(synth),
    song: (id, intensity) => e.nullblood_audio_song(synth, id, intensity),
    render(samples) {
      const left = new Float32Array(samples), right = new Float32Array(samples)
      for (let i = 0; i < samples; i += QUANTUM) {
        const n = Math.min(QUANTUM, samples - i)
        arrive()
        clock += n
        e.nullblood_audio_render(synth, at, n, at + QUANTUM * 4, n)
        left.set(new Float32Array(e.memory.buffer, at, n), i)
        right.set(new Float32Array(e.memory.buffer, at + QUANTUM * 4, n), i)
      }
      return { left, right }
    },
  }
}

/** A sound file as { rate, sides }. It reads WAV (16 bit). `afconvert` of the Mac or `ffmpeg` makes a WAV from each other format: the two start at the same sample. */
export function readSound(file) {
  if (!file.endsWith('.wav')) {
    if (!mac) need('ffmpeg')
    const folder = mkdtempSync(join(tmpdir(), 'nullblood-sound-')), wav = join(folder, 'sound.wav')
    try {
      if (mac) execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', file, wav])
      else execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-c:a', 'pcm_s16le', wav])
      return readSound(wav)
    } finally { rmSync(folder, { recursive: true }) }
  }
  const b = readFileSync(file)
  let channels, rate
  for (let at = 12; at + 8 <= b.length; at += 8 + b.readUInt32LE(at + 4) + (b.readUInt32LE(at + 4) & 1)) {
    const id = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4)
    if (id === 'fmt ') {
      if (b.readUInt16LE(at + 22) !== 16) throw Error(`${file}: only 16-bit WAV`)
      channels = b.readUInt16LE(at + 10); rate = b.readUInt32LE(at + 12)
    }
    if (id === 'data') {
      const frames = Math.floor(Math.min(size, b.length - at - 8) / channels / 2)
      return { rate, sides: Array.from({ length: Math.min(channels, 2) }, (_, c) => Float32Array.from({ length: frames }, (_, i) => b.readInt16LE(at + 8 + (i * channels + c) * 2) / 32768)) }
    }
  }
  throw Error(`${file}: no sound data`)
}

const db = (x) => 10 * Math.log10(Math.max(x, 1e-12))
const round = (x, n = 1) => Number(x.toFixed(n))

/** The K filter of ITU-R BS.1770 at 48 kHz. */
function weigh(x) {
  const biquad = (xs, [b0, b1, b2, a1, a2]) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    return xs.map((v) => { const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y })
  }
  const shelf = biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585])
  return biquad(shelf, [1, -2, 1, -1.99004745483398, 0.99007225036621])
}

/** Loudness (`lufs`: gated total, `loudest`: the loudest 400 ms), peaks in dBFS, offset, and energy by band. */
export function measure({ left, right }) {
  const n = left.length
  const kl = weigh(left), kr = weigh(right)
  const window = 0.4 * RATE, hop = 0.1 * RATE
  const powers = []
  const cover = Math.max(n, window)
  for (let at = 0; at + window <= cover; at += hop) {
    let p = 0
    for (let i = at; i < Math.min(at + window, n); i++) p += kl[i] ** 2 + kr[i] ** 2
    powers.push(p / window)
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(a.length, 1)
  const lufs = (p) => -0.691 + db(p)
  const loud = powers.filter((p) => lufs(p) > -70)
  const gate = lufs(mean(loud)) - 10
  let peak = 0, truePeak = 0, dc = 0, both = 0, ll = 0, rr = 0
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    dc += left[i] + right[i]
    both += left[i] * right[i]; ll += left[i] ** 2; rr += right[i] ** 2
  }
  for (const x of [left, right]) truePeak = Math.max(truePeak, between(x))
  const bands = spectrum(left, right)
  const total = bands.reduce((s, x) => s + x, 0) || 1
  const share = (lo, hi) => bands.reduce((s, x, i) => s + (i * RATE / 4096 >= lo && i * RATE / 4096 < hi ? x : 0), 0) / total * 100
  return {
    seconds: round(n / RATE, 2), lufs: round(lufs(mean(loud.filter((p) => lufs(p) > gate)))), loudest: round(lufs(Math.max(...powers))),
    peak: round(2 * db(peak)), truePeak: round(2 * db(truePeak)), dc: round(dc / n / 2, 5), stereo: round(both / Math.sqrt(ll * rr || 1), 2),
    low: round(share(0, 200), 0), mid: round(share(200, 2000), 0), high: round(share(2000, 8000), 0), air: round(share(8000, 24000), 0),
    centre: Math.round(bands.reduce((s, x, i) => s + x * i * RATE / 4096, 0) / total),
  }
}

/** What a small speaker plays: the part above 300 Hz, with a fall of 24 dB for each octave below it. */
function small(x) {
  const pass = (xs, q) => {
    const w = 2 * Math.PI * 300 / RATE, a = Math.sin(w) / (2 * q), c = Math.cos(w), b0 = (1 + c) / 2 / (1 + a), a1 = -2 * c / (1 + a), a2 = (1 - a) / (1 + a)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    return xs.map((v) => { const y = b0 * (v - 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y })
  }
  return pass(pass(x, 0.5412), 1.3066)
}

/** Sounds that a test place plays one after the other, one each `every` seconds from `from`: the loudest 0.4 s of each one, on a good speaker and on a phone, in LUFS. */
export function each({ left, right }, names, every, from) {
  return Object.fromEntries(names.map((name, i) => {
    const cut = (x) => x.slice(Math.round((from + i * every - 0.05) * RATE), Math.round((from + (i + 1) * every - 0.1) * RATE))
    const l = cut(left), r = cut(right), all = measure({ left: l, right: r })
    return [name, { loudest: all.loudest, phone: measure({ left: small(l), right: small(r) }).loudest, truePeak: all.truePeak }]
  }))
}

/** The highest value between the samples, at four times the rate. */
function between(x) {
  let top = 0
  const taps = 12
  const table = [0.25, 0.5, 0.75].map((f) => Array.from({ length: taps * 2 }, (_, k) => {
    const d = k - taps + 1 - f
    return Math.sin(Math.PI * d) / (Math.PI * d) * (0.5 + 0.5 * Math.cos(Math.PI * d / (taps + 1)))
  }))
  for (let i = taps; i < x.length - taps; i++) {
    if (Math.abs(x[i]) > top) top = Math.abs(x[i])
    if (Math.abs(x[i]) < top * 0.6) continue
    for (const h of table) {
      let y = 0
      for (let k = 0; k < h.length; k++) y += x[i + k - taps + 1] * h[k]
      if (Math.abs(y) > top) top = Math.abs(y)
    }
  }
  return top
}

function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let size = 2; size <= n; size *= 2) {
    const angle = -2 * Math.PI / size
    for (let k = 0; k < size / 2; k++) {
      const c = Math.cos(angle * k), s = Math.sin(angle * k)
      for (let i = k; i < n; i += size) {
        const j = i + size / 2
        const a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c
        re[j] = re[i] - a; im[j] = im[i] - b
        re[i] += a; im[i] += b
      }
    }
  }
}

function power(x, at, size) {
  const re = new Float64Array(size), im = new Float64Array(size)
  for (let i = 0; i < size; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / size))
  fft(re, im)
  return Float64Array.from({ length: size / 2 }, (_, i) => (re[i] ** 2 + im[i] ** 2) / (size * size / 16))
}

function spectrum(left, right) {
  const sum = new Float64Array(2048)
  for (let at = 0; at < left.length; at += 2048) {
    for (const x of [left, right]) power(x, at, 4096).forEach((p, i) => { sum[i] += p })
  }
  return sum
}

export async function writeWav(file, { left, right }) {
  const b = Buffer.alloc(44 + left.length * 4)
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(left.length * 4, 40)
  const put = (x, at) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x * 32767))), at)
  for (let i = 0; i < left.length; i++) { put(left[i], 44 + i * 4); put(right[i], 46 + i * 4) }
  await writeFile(file, b)
}

const HEAT = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]]
const colour = (v) => {
  const x = Math.max(0, Math.min(0.9999, v)) * (HEAT.length - 1), i = Math.floor(x)
  return HEAT[i].map((c, k) => c + (HEAT[i + 1][k] - c) * (x - i))
}

/** Top: the wave. Below: the spectrogram, 20 Hz to 20 kHz on a log scale, 90 dB. Lines: 100 Hz, 1 kHz, 10 kHz and each second.
 *  `size` is the window: a small one shows short sounds. `levels` adds the level of some parts of the sound below it, 60 dB each. */
export async function writeSpectrogram(file, { left, right }, width = 1200, { size = 4096, levels = [] } = {}) {
  const wave = 90, graph = 80, height = 480, n = left.length, all = wave + height + graph * levels.length
  const mono = left.map((x, i) => (x + right[i]) / 2)
  const px = Buffer.alloc((width * 3 + 1) * all)
  const set = (x, y, [r, g, b]) => { const p = y * (width * 3 + 1) + 1 + x * 3; px[p] = r; px[p + 1] = g; px[p + 2] = b }
  const seconds = n / RATE, mark = seconds > 12 ? 5 : 1
  for (let x = 0; x < width; x++) {
    const from = Math.floor(x * n / width), to = Math.max(from + 1, Math.floor((x + 1) * n / width))
    let lo = 0, hi = 0
    for (let i = from; i < to; i++) { lo = Math.min(lo, left[i], right[i]); hi = Math.max(hi, left[i], right[i]) }
    for (let y = Math.round((0.5 - hi / 2) * (wave - 1)); y <= Math.round((0.5 - lo / 2) * (wave - 1)); y++) set(x, y, [120, 200, 255])
    const p = power(mono, from - size / 2, size)
    const second = Math.floor(from / RATE / mark) !== Math.floor(to / RATE / mark)
    for (let y = 0; y < height; y++) {
      const f = 20 * 1000 ** (1 - y / height), g = 20 * 1000 ** (1 - (y + 1) / height)
      let top = 0
      for (let i = Math.floor(g * size / RATE); i <= Math.ceil(f * size / RATE); i++) top = Math.max(top, p[i] ?? 0)
      const line = second || [100, 1000, 10000].some((h) => f >= h && g < h)
      const c = colour((db(top) + 100) / 90)
      set(x, wave + y, line ? c.map((v) => v * 0.7 + 60) : c)
    }
    levels.forEach((part, k) => {
      let sum = 0
      for (let i = from; i < to; i++) sum += part[i] ** 2
      const up = Math.max(0, Math.min(1, (db(sum / (to - from)) + 70) / 60)) * (graph - 6)
      for (let y = 0; y < up; y++) set(x, wave + height + graph * (k + 1) - 1 - y, [[255, 140, 90], [150, 220, 120], [120, 200, 255]][k % 3])
    })
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0); head.writeUInt32BE(all, 4); head.set([8, 2, 0, 0, 0], 8)
  await writeFile(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]))
}
