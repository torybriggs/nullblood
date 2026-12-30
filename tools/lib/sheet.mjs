// The look sheet of a model, for tools/model and tools/blender. It makes a small game around `nullblood.model.Sheet`.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { stores, workspace } from './blood.mjs'
import { root, TYPES } from './files.mjs'
import { ANGLES, anglesOf } from './likeness.mjs'
import { bloodEnv } from './os.mjs'
import { copyPackages } from './packages.mjs'

const GAME = 'modelsheet'
const DRAWS = 16 // The smooth edges of quality 2 need the pictures before.

/** All models in code: `slumberfell.models.lamp`. */
export function allModels() {
  return readdirSync(join(root, 'games')).flatMap(game => {
    const dir = join(root, 'games', game)
    if (!existsSync(join(dir, 'package.blood'))) return []
    return readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.blood')).flatMap(f => {
      const text = readFileSync(join(dir, f), 'utf8')
      const space = /^namespace ([\w.]+)/m.exec(text)?.[1]
      return [...text.matchAll(/^pub fn (\w+)\(\) -> nullblood\.model\.Model\b/gm)].map(m => `${space}.${m[1]}`)
    })
  })
}

/** Builds `dist/modelsheet` for functions such as `slumberfell.models.lantern`. The seed of the page selects one, and an odd seed is the night. */
export function buildSheet(models) {
  const games = [...new Set(models.map(m => m.split('.')[0]))]
  const pick = call => `match n { ${models.slice(1).map((m, i) => `${i + 1} => ${call(m)}`).join(', ')}${models.length > 1 ? ', ' : ''}_ => ${call(models[0])} }`
  writeGame(games, `fn model(n: u32) -> nullblood.model.Model { ${pick(m => m + '()')} }`, '${model(w.seed / 2).report()}', '${model(w.seed / 2).box()}', 'nullblood.model.Sheet.of(mut gpu, model(w.seed / 2), w.seed % 2 == 1)', `w.t / ${DRAWS}`)
}

/** The same for a .glb file with its report (`modelfile.mjs`). With a clip, the four pictures are four moments of it. */
export function buildFileSheet(file, r, clip) {
  const v = p => `math.Vec3.new(${p.map(x => Number(x).toFixed(6)).join(', ')})`
  const size = r.high.map((x, i) => (x - r.low[i]).toFixed(2)).join(' X ')
  const words = `${size} M   ${r.triangles} TRIANGLES   ${r.draws} DRAWS${r.bones ? `   ${r.bones} BONES` : ''}`
  const draw = clip ? `0, ${JSON.stringify(clip.name).replaceAll('$', '\\$')}, (w.t / ${DRAWS}).to_f32() * ${(clip.seconds / 4).toFixed(4)}` : `w.t / ${DRAWS}`
  writeGame([], '', words, JSON.stringify([r.low, r.high]), `nullblood.model.Sheet.of_file(mut gpu, "model.glb", ${v(r.low)}, ${v(r.high)}, "${words}", w.seed % 2 == 1)`, draw, file)
}

function writeGame(games, extra, report, box, open, draw, file) {
  smallGame(GAME, games, `pub struct World { seed: u32, t: u32 = 0, turns: bool = false, side: nullblood.model.Turn = nullblood.model.Turn {} }
${extra}
impl nullblood.Sim for World {
    fn open(seed: u32) -> World { World { seed } }
    fn tick(mut w: World, _input: nullblood.Input) { w.t += 1 }
    fn state(w: World) -> str { "{\\"seed\\":\${w.seed},\\"report\\":\\"${report}\\",\\"box\\":${box}}" }
    fn knobs(mut w: World, mut k: nullblood.feel.Knobs) {
        k.switch("turns", mut w.turns)
        k.number("angle", mut w.side.angle, 0.0, 360.0)
        k.number("middle", mut w.side.middle, -10000.0, 10000.0)
        k.number("half", mut w.side.half, 0.0001, 10000.0)
        k.switch("flat", mut w.side.flat)
    }
}
pub struct Picture { sheet: nullblood.model.Sheet }
impl nullblood.View<World> for Picture {
    fn open(w: World, mut gpu: nullblood.gfx.Gpu) -> Picture { Picture { sheet: ${open} } }
    fn resize(mut p: Picture, mut gpu: nullblood.gfx.Gpu) { p.sheet.resize(mut gpu) }
    fn draw(mut p: Picture, w: World, mut gpu: nullblood.gfx.Gpu, _alpha: f32) { if w.turns { p.sheet.turn(mut gpu, w.side) } else { p.sheet.draw(mut gpu, ${draw}) } }
}
`, file)
}

/**
 * Builds `dist/<name>`, a page around parts of `games`. `code` has a `World` and a `Picture`. Its package is in a workspace of its own with a copy
 * of the engine and the games: another command can read the packages of `web/` at the same time, and a half package there is a fault for it.
 */
export function smallGame(name, games, code, file) {
  const place = join(root, '.build/small', name), web = join(place, 'web', name)
  rmSync(place, { recursive: true, force: true })
  mkdirSync(web, { recursive: true })
  try {
    copyPackages(['host/web', ...games.map((game) => `games/${game}`)], place)
    writeFileSync(join(place, 'workspace.blood'), workspace('engine', 'games/*', 'host/web', 'web/*'))
    const template = part => readFileSync(join(root, 'host/web', part + '.blood.in'), 'utf8').replaceAll('@GAME@', name)
    writeFileSync(join(web, 'package.blood'), template('package')
      .replace(`Dep { name: "${name}" }`, `${games.map(g => `Dep { name: "${g}" }`).join('\n        ')}\n        Dep { name: "math", source: .Blood, caps: [] }`))
    writeFileSync(join(web, 'exports.blood'), template('exports').replaceAll(`${name}.World`, `${name}.web.World`).replaceAll(`${name}.Picture`, `${name}.web.Picture`))
    writeFileSync(join(web, 'sheet.blood'), `namespace ${name}.web\n\n${code}`)
    build(name, place, file)
  } finally { rmSync(place, { recursive: true, force: true }) }
}

function build(name, place, file) {
  const made = join(root, 'dist', '.' + name)
  const db = join(stores(), `small-${name}`) // A store belongs to one workspace.
  mkdirSync(db, { recursive: true })
  mkdirSync(made, { recursive: true })
  const env = bloodEnv({ BLOOD_DB: db })
  const r = spawnSync(join(root, 'tools/cpu'), ['blood', 'build', `${name}.web`, '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '--symbols', '-o', join(made, 'game.wasm')],
    { cwd: place, env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
  if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1) }
  const dist = join(root, 'dist', name)
  for (const f of readdirSync(join(root, 'host'))) if (f.endsWith('.js')) copyFileSync(join(root, 'host', f), join(made, f))
  writeFileSync(join(made, 'index.html'), readFileSync(join(root, 'host/index.html'), 'utf8').replace(/^.*id="still".*\n/m, ''))
  if (file) { mkdirSync(join(made, 'assets'), { recursive: true }); copyFileSync(file, join(made, 'assets/model.glb')) }
  rmSync(dist, { recursive: true, force: true })
  renameSync(made, dist)
}

/** Opens the sheet. A model with a shader that does not compile gives the place of the fault and nothing else. */
async function openSheet(options) {
  const { openGame } = await import('./browser.mjs')
  try { return await openGame(GAME, options) } catch (e) { if (!e.shader) throw e; console.error(e.message) }
}

/** Takes the four views and joins them. It gives the exit code. */
export async function takeSheet({ out, seed, quality, view }) {
  const opened = await openSheet({ size: view === undefined ? [800, 600] : [1400, 1050], query: `paused&seed=${seed}&quality=${quality}` })
  if (!opened) return 1
  const { browser, page, errors } = opened
  try {
    const from = view === undefined ? 0 : Number(view)
    if (from) await page.evaluate(n => nullblood.step(n), from * DRAWS)
    const views = []
    for (let i = from; i < (view === undefined ? 4 : from + 1); i++) {
      views.push(await page.evaluate(async (n) => {
        for (let k = 0; k < n; k++) { nullblood.draw(); if (k < n - 1) nullblood.step(1) }
        const picture = await nullblood.capture()
        nullblood.step(1)
        return picture
      }, DRAWS))
    }
    const joined = views.length === 1 ? views[0] : await page.evaluate(async (urls) => {
      const images = await Promise.all(urls.map(async (url) => { const i = new Image(); i.src = url; await i.decode(); return i }))
      const [w, h] = [images[0].width, images[0].height]
      const canvas = Object.assign(document.createElement('canvas'), { width: w * 2 + 4, height: h * 2 + 4 })
      const c = canvas.getContext('2d')
      images.forEach((image, i) => c.drawImage(image, (i % 2) * (w + 4), (i >> 1) * (h + 4)))
      return canvas.toDataURL('image/png')
    }, views)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, Buffer.from(joined.split(',')[1], 'base64'))
    console.log(`${out}\n${(await page.evaluate(() => nullblood.state())).report}`)
    return new Set([...errors, ...await page.evaluate(() => nullblood.errors)]).size ? 1 : 0
  } finally { await browser.close() }
}

/** The pictures of a concept in a folder (`90.png`, `0-45-90-135.png`) and its `marks.json`. */
export function readConcept(folder, out, part) {
  const between = part?.split('-').map(Number)
  if (part !== undefined && !(between.length === 2 && between[0] < between[1])) throw Error(`--part needs two heights in meters, such as 1.48-1.7`)
  if (!existsSync(folder)) throw Error(`There is no folder ${folder}`)
  if (realpathSync(folder) === resolve(out)) throw Error(`${folder} is the folder of the result. Put the concept in another one`)
  const files = readdirSync(folder).filter(f => anglesOf(f).length), angles = files.flatMap(anglesOf)
  if (!files.length) throw Error(`${folder} has no pictures with an angle as the name, such as 0.png and 90.png, or 0-45-90-135.png for four views in a row`)
  if (angles.some(a => !ANGLES.includes(a)) || new Set(angles).size !== angles.length) throw Error(`The angles are ${ANGLES.join(', ')}, each one time. ${folder} has ${angles.join(', ')}`)
  const file = join(folder, 'marks.json')
  return {
    refs: files.map(name => ({ name, url: `data:${TYPES[extname(name).toLowerCase().replace('jpeg', 'jpg')]};base64,${readFileSync(join(folder, name)).toString('base64')}` })),
    marks: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null, part: between,
  }
}

const likeness = () => readFileSync(new URL('./likeness.mjs', import.meta.url), 'utf8')
function savePictures(out, files) {
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (/^(all|\d+(-plain)?|[\d-]+-marks)\.png$/.test(f)) rmSync(join(out, f)) // Only our old pictures: a person can have a concept in here.
  for (const f of files) writeFileSync(join(out, f.name + '.png'), Buffer.from(f.url.split(',')[1], 'base64'))
}

/** A concept with no `marks.json`: its pictures with a ruler, and what to write. It needs no model and no GPU. */
export async function takeRulers(out, concept) {
  const { openChrome } = await import('./browser.mjs')
  const browser = await openChrome()
  try {
    const page = await browser.newPage()
    savePictures(out, await page.evaluate(async ({ code, refs }) => (await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))).rulers(refs), { code: likeness(), refs: concept.refs }))
  } finally { await browser.close() }
  console.log(`The concept has no marks.json. Its pictures with a ruler in pixels: ${out}/
Read the places of the landmarks there, and write marks.json beside the concept. The two heights are in meters:
  { "heights": { "crown": 1.75, "sole": 0 }, "0": { "nose": [201, 480] }, "90": { "nose": [790, 484] } }
The outline gives "crown" (its top) and "sole" (its foot). Pictures of a head need "chin" in place of "sole", with its pixel in each picture that shows it.`)
}

/** Takes the model from eight sides, beside its concept if there is one (`likeness.mjs`). `out` is a folder. It gives the exit code. */
export async function takeTurn({ out, seed, quality, concept }) {
  const opened = await openSheet({ size: [1200, 1200], query: `paused&seed=${seed}&quality=${quality}` })
  if (!opened) return 1
  const { browser, page, errors } = opened
  try {
    const { box, report } = await page.evaluate(() => nullblood.state())
    const r = await page.evaluate(async ({ code, concept, box, draws }) => {
      const { turn } = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
      const one = async (flat) => {
        nullblood.tune('flat', flat)
        for (let k = 0; k < draws; k++) { nullblood.step(1); nullblood.draw() }
        return nullblood.capture()
      }
      const shoot = async (angle, middle, half) => {
        for (const [name, value] of Object.entries({ turns: 1, angle, middle, half })) nullblood.tune(name, value)
        return [await one(0), await one(1)]
      }
      try { return await turn({ ...concept, box, shoot }) } catch (e) { return { fault: e.message } }
    }, { code: likeness(), concept: concept ?? { refs: [] }, box, draws: DRAWS })
    if (r.fault) { console.error(`The concept does not fit: ${r.fault}`); return 2 }
    savePictures(out, r.files)
    console.log([`${out}/all.png, and one large picture for each angle, such as ${out}/90.png`, report, ...r.lines].join('\n'))
    return new Set([...errors, ...await page.evaluate(() => nullblood.errors)]).size ? 1 : 0
  } finally { await browser.close() }
}
