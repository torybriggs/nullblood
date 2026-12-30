// The motions of a game as numbers, for tools/motion: it builds a small WebAssembly file around `<game>.motion` and runs it in Node.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { stores } from './blood.mjs'
import { root } from './files.mjs'
import { bloodEnv } from './os.mjs'
import { newest } from './packages.mjs'
import { smallGame } from './sheet.mjs'

/** The games with `pub fn motions() -> Vec<nullblood.act.Take>`. */
export function filmGames() {
  return readdirSync(join(root, 'games')).filter(game => {
    const file = join(root, 'games', game, 'motions.blood')
    return existsSync(file) && /^pub fn motions\(\) -> Vec<nullblood\.act\.Take>/m.test(readFileSync(file, 'utf8'))
  })
}

const wasm = game => join(root, '.build/motion', `${game}.wasm`)

/** Builds the film of a game, and with `real` also its picture. The package is in `web/` only while the build runs, because `tools/check` must not see it. */
export function build(game, real) {
  buildFilm(game)
  if (real) buildReal(game)
}

function buildFilm(game) {
  const name = `motion${game}`, web = join(root, 'web', name)
  const db = join(stores(), name)
  for (const d of [web, db, join(root, '.build/motion')]) mkdirSync(d, { recursive: true })
  try {
    writeFileSync(join(web, 'package.blood'), `Package {
    name: "${name}"
    deps: [
        Dep { name: "nullblood" }
        Dep { name: "${game}" }
        Dep { name: "math", source: .Blood, caps: [] }
    ]
    ffi: Ffi { symbols: ["film_*"] }
}
`)
    writeFileSync(join(web, 'film.blood'), `namespace ${name}

struct Reel { film: nullblood.act.Film, words: str }

@export("film_open")
pub fn open(n: u32) -> u64 {
    let film = nullblood.act.Film {}
    let words = ""
    let i: u32 = 0
    for take in ${game}.motions() {
        words.push("take \${take.from} \${take.ticks} \${take.cycle} \${take.name}\\n")
        if i == n { ${game}.motion(take.name, mut film) }
        i += 1
    }
    words.push(film.parts())
    std.hot.box_new<Reel>(Reel { film, words })
}
/// \`kind\` 0: the letters of the words. 1: the numbers. 2: the frames.
@export("film_long")
pub fn long(handle: u64, kind: u32) -> u32 {
    let r = std.hot.box_take<Reel>(handle)
    let n = match kind { 0 => r.words.len, 1 => r.film.numbers().len, _ => r.film.frames.to_u64() }
    std.hot.box_put<Reel>(handle, move r)
    n.to_u32()
}
@export("film_letter")
pub fn letter(handle: u64, i: u32) -> u32 {
    let r = std.hot.box_take<Reel>(handle)
    let c = r.words.byte(i.to_u64()).to_u32()
    std.hot.box_put<Reel>(handle, move r)
    c
}
@export("film_number")
pub fn number(handle: u64, i: u32) -> f32 {
    let r = std.hot.box_take<Reel>(handle)
    let v = r.film.numbers()[i.to_u64()]
    std.hot.box_put<Reel>(handle, move r)
    v
}
`)
    const r = spawnSync(join(root, 'tools/cpu'), ['blood', 'build', name, '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', wasm(game)], {
      cwd: root, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
      env: bloodEnv({ BLOOD_DB: db }),
    })
    if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1) }
  } finally { rmSync(web, { recursive: true, force: true }) }
}

/** The newest source that is not in the last build, with the time of that build. `null`: the build has all. */
export function stale(game, real) {
  const old = [wasm(game), ...real ? [join(root, 'dist', `motionreal${game}`, 'game.wasm')] : []].filter(f => existsSync(f)).map(f => statSync(f).mtime).sort((a, b) => a - b)[0]
  const [file, time] = newest(game)
  return old && time > old ? [file, old] : null
}

const made = {}
function open(game, n) {
  const code = made[game] ??= new WebAssembly.Module(readFileSync(wasm(game)))
  const env = new Proxy({}, { get: (_, name) => () => { throw Error('import ' + String(name)) } })
  const x = new WebAssembly.Instance(code, Object.fromEntries(WebAssembly.Module.imports(code).map(i => [i.module, env]))).exports
  const h = x.film_open(n)
  const all = (kind, get) => Array.from({ length: x.film_long(h, kind) }, (_, i) => get(h, i))
  const words = Buffer.from(all(0, x.film_letter)).toString().trim().split('\n').map(l => l.split(' '))
  const takes = words.filter(w => w[0] === 'take').map(w => ({ from: +w[1], ticks: +w[2], cycle: w[3] === 'true', name: w[4] }))
  return { takes, words: words.filter(w => w[0] !== 'take'), numbers: () => all(1, x.film_number), frames: x.film_long(h, 2) }
}

export const takesOf = game => open(game, 0xffffffff).takes

/** One motion: `{ name, cycle, marks: [[tick, word]], frames: [{ at, front, bones: { name: [a, b, wide, end] }, feet: { name: [heel, toe] }, sheets }] }`. */
export function film(game, name) {
  const n = takesOf(game).findIndex(t => t.name === name)
  if (n < 0) return null
  const { takes, words, numbers, frames: count } = open(game, n)
  const take = takes[n], parts = words.filter(w => w[0] !== 'mark'), v = numbers().map(x => Math.round(x * 1e5) / 1e5)
  const size = 6 + parts.reduce((s, p) => s + ({ bone: 8, foot: 6, sheet: p[3] * 3 })[p[0]], 0)
  if (size * count !== v.length) throw Error(`${game}.${name}: each frame must have the same parts in the same order (${v.length} numbers, ${count} frames of ${size})`)
  const frames = []
  for (let f = take.from; f < Math.min(count, take.from + take.ticks); f++) {
    let i = f * size
    const point = () => [v[i++], v[i++], v[i++]]
    const frame = { at: point(), front: point(), bones: {}, feet: {}, sheets: {} }
    for (const p of parts) {
      if (p[0] === 'bone') frame.bones[p[1]] = [point(), point(), v[i++], v[i++]]
      else if (p[0] === 'foot') frame.feet[p[1]] = [point(), point()]
      else frame.sheets[p[1]] = { across: +p[2], points: Array.from({ length: +p[3] }, point) }
    }
    frames.push(frame)
  }
  return { name: `${game}.${name}`, cycle: take.cycle, marks: words.filter(w => w[0] === 'mark').map(w => [w[1] - take.from, w.slice(2).join(' ')]).filter(m => m[0] >= 0 && m[0] < frames.length), frames }
}

/** The games whose real figure can stand on the stage: `pub struct Real` in `motions.blood`. */
export const hasReal = game => /^pub struct Real\b/m.test(readFileSync(join(root, 'games', game, 'motions.blood'), 'utf8'))

/** The seed of the page of `buildReal`: the view, then the height in centimetres (four digits), then the number of the motion. That is last, because it has no limit. */
const realSeed = (n, view, high) => view + Math.min(Math.round(high * 100), 9999) * 10 + n * 100000

/** Builds `dist/motionreal<game>`. Its seed is a `realSeed`. */
function buildReal(game) {
  smallGame(`motionreal${game}`, [game], `pub struct World { seed: u32, t: u32 = 0 }
impl nullblood.Sim for World {
    fn open(seed: u32) -> World { World { seed } }
    fn tick(mut w: World, _input: nullblood.Input) { w.t += 1 }
    fn state(w: World) -> str { "{\\"t\\":\${w.t}}" }
}
pub struct Picture { stage: nullblood.act.Stage, real: ${game}.Real }
impl nullblood.View<World> for Picture {
    fn open(w: World, mut gpu: nullblood.gfx.Gpu) -> Picture {
        let all = ${game}.motions()
        let take = all[(w.seed / 100000).to_u64()]
        let film = nullblood.act.Film {}
        ${game}.motion(take.name, mut film)
        let stage = nullblood.act.Stage.open(mut gpu, film, take.from, w.seed % 10, (w.seed / 10 % 10000).to_f32() * 0.01, ${LOW})
        let real = ${game}.Real.open(mut stage.s, take.name)
        Picture { stage: move stage, real: move real }
    }
    fn resize(mut p: Picture, mut gpu: nullblood.gfx.Gpu) { p.stage.resize(mut gpu) }
    fn draw(mut p: Picture, w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) {
        p.real.show(mut p.stage.s, w.t)
        p.stage.draw(mut gpu, w.t)
    }
}
`)
}

/** So much of the ground below the floor is in each picture, in metres. */
export const LOW = 0.22

/** The real pictures of a motion at the ticks `at`, as data. `view` 0: side, 1: front. `high`: metres above the floor. */
export async function realPictures(game, name, at, view, high, size) {
  const { openGame } = await import('./browser.mjs')
  const takes = takesOf(game), n = takes.findIndex(t => t.name === name), { from } = takes[n]
  const { browser, page, errors } = await openGame(`motionreal${game}`, { size, scale: 1.5, query: `paused&seed=${realSeed(n, view, high)}&quality=2` })
  try {
    // Cloth and smooth edges need the pictures before.
    const lead = Math.min(from, 40)
    if (from > lead) await page.evaluate(k => nullblood.step(k), from - lead)
    const all = await page.evaluate(async ({ lead, at }) => {
      const out = {}
      for (let t = -lead; t <= Math.max(...at); t++) { nullblood.draw(); if (at.includes(t)) out[t] = await nullblood.capture(); nullblood.step(1) }
      return at.map(t => out[t])
    }, { lead, at })
    if (new Set([...errors, ...await page.evaluate(() => nullblood.errors)]).size) process.exitCode = 1
    return all
  } finally { await browser.close() }
}
