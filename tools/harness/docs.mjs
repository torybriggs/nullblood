// Test the documents for agents: node tools/harness/docs.mjs [--text | --debug]
// `--text` (in tools/check) needs no compiler: each path, link and `nullblood.` name exists, each page of the skill is in the table of AGENTS.md,
// and SKILL.md has the form of agentskills.io. Without it (in tools/native-tests) it also compiles and runs the starters and each Blood block.
// The word after ```blood says where a block belongs: `items` (in a file), `tick`, `draw`, `hear` (in that function), `open` (in View.open, with
// a scene `s`), `sim` (in the impl of nullblood.Sim).
// The page docs/first-game.md changes the 2D starter with ```diff blocks. The test does the same, and the bot of the game must win at the end.
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { testMode, version, workspace } from '../lib/blood.mjs'
import { root } from '../lib/files.mjs'
import { copyStarter } from '../lib/starter.mjs'

process.chdir(root)
const skill = 'skills/nullblood'
const first = 'docs/first-game.md'
const pages = globSync(skill + '/references/*.md').sort()
const read = file => readFileSync(file, 'utf8')
const faults = [], pageOf = new Map()
const fault = (file, text) => faults.push(`${file}: ${text}`)

const engine = globSync('engine/**/*.blood').map(read).join('\n')
/** `hop` and `pulse` are the games in the examples. Generated folders are absent in a new checkout. */
const example = path => /[<>*$]|\b(hop|pulse)\b|^(games\/<|web\/|dist\/|\.build)/.test(path)

function text(file) {
  const body = read(file)
  const found = path => existsSync(path) || existsSync(join(dirname(file), path))
  for (const [, link] of body.matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) if (!found(link)) fault(file, `no file for the link ${link}`)
  for (const [, code] of body.matchAll(/`([^`\n]+)`/g)) {
    const path = /^(?:tools|docs|engine|games|skills|bench|host|site|references)\/[^\s:]*/.exec(code)?.[0] ?? /^[\w-]+\.md$/.exec(code)?.[0]
    if (path && !example(path) && !found(path)) fault(file, `no file ${path}`)
  }
  for (const [name] of body.matchAll(/\bnullblood(?:\.[a-z]\w*)*\.[A-Z_]\w*|\bnullblood(?:\.[a-z]\w*)+(?=\()/g)) {
    if (!new RegExp(`\\b${name.split('.').pop()}\\b`).test(engine) && !/nullblood\.(log|perf|capture|settled|state|tune|reset|past)$/.test(name)) fault(file, `the engine has no ${name}`)
  }
}

for (const file of ['AGENTS.md', 'README.md', first, 'docs/own-game.md', skill + '/SKILL.md', ...globSync('skills/second-nature/{SKILL,mechanics}.md'), ...pages, ...globSync('docs/{r3d,feel,devices,architecture,blood-cookbook,publish}.md')]) text(file)
const head = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(read(skill + '/SKILL.md'))
if (!head || head[1] !== basename(skill) || head[2].length > 1024) fault(skill, 'SKILL.md needs the name of its folder and a description of 1024 characters or less')
if (read(skill + '/SKILL.md').split('\n').length > 500) fault(skill, 'SKILL.md has more than 500 lines')
for (const page of pages) if (!read('AGENTS.md').includes(page)) fault('AGENTS.md', `the table does not have ${page}`)
for (const link of ['.claude/skills/nullblood', '.agents/skills/nullblood']) if (!existsSync(link + '/SKILL.md')) fault(link, 'the link to the skill is broken')

// The site, the README and the first page of the documentation give the same start.
const { agent, terminal } = JSON.parse(read('site/start.json'))
for (const block of [agent, terminal.join('\n')]) for (const file of block === agent ? ['README.md'] : ['README.md', first]) if (!read(file).includes(`\n${block}\n\`\`\``)) fault(file, `the start is not the one of site/start.json: ${block}`)

const WORLD = `@derive(std.Json)
pub struct World {
    seed: u32, t: u32 = 0, score: u32 = 0, ended: u32 = 0, best: u32 = 0, record: bool = false, kept: u32 = 0, x: f32 = 0.0, y: f32 = 0.0, yaw: f32 = 0.0, speed: f32 = 0.0, paused: bool = false, glass: bool = false
}`
const TICK = `    fn tick(mut w: World, input: nullblood.Input) { w.t += 1; w.x += 3.0 * nullblood.DT * input.axis("move", .ArrowLeft, .ArrowRight, 0.0) }`
const OPEN = `    fn open(seed: u32) -> World { World { seed } }\n    fn state(w: World) -> str { std.json.encode(w) }`
const FRAME = { tick: 'mut w: World, input: nullblood.Input', draw: 'mut p: Picture, w: World, mut g: nullblood.gfx.Gpu, alpha: f32', open: 'w: World, mut g: nullblood.gfx.Gpu, mut s: nullblood.r3d.Scene', hear: 'mut p: Picture, w: World, mut audio: nullblood.audio.Audio' }
const CALL = { tick: 'let i = nullblood.Input.new()\n    f(mut w, i)', draw: 'f(mut p, w, mut g, 0.5)', open: 'f(w, mut g, mut p.s)', hear: 'let a = nullblood.audio.Audio.new()\n    f(mut p, w, mut a)' }

/** One small game for each block, so two blocks can use the same name. */
function blocks(games) {
  let count = 0
  for (const page of [skill + '/SKILL.md', ...pages]) {
    const before = [] // The `items` of this page. A later block can use their names.
    for (const [, kind, body] of read(page).matchAll(/^```blood ?(\w*)\n([\s\S]*?)\n```/gm)) {
      const name = basename(page, '.md').replace(/\W/g, '') + ++count
      if (kind !== 'items' && kind !== 'sim' && !FRAME[kind]) { fault(page, `block ${count} does not say where it belongs: ${body.slice(0, 40)}`); continue }
      const parts = [`namespace ${name}\n\n// ${page}\n${WORLD}\nimpl nullblood.Sim for World {\n${OPEN}\n${TICK}\n${kind === 'sim' ? body : ''}\n}`]
      const names = [...body.replace(/r"[^"]*"/g, '""').matchAll(/^(?:pub |priv )?(?:fn|const) (\w+)/gm)].map(m => m[1])
      parts.push(...before.filter(b => b.names.some(n => body.includes(n) && !names.includes(n))).map(b => b.body))
      if (kind === 'items') { parts.push(body); before.push({ names, body }) }
      if (FRAME[kind]) parts.push(`pub struct Picture { c: nullblood.r2d.Canvas, s: nullblood.r3d.Scene }\nfn f(${FRAME[kind]}) {\n${body}\n}
test "${page}, block ${count}" {
    let w = World.open(1)
    let g = nullblood.gfx.Gpu.new(764, 1160, 1)
    let p = Picture { c: nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64)), s: nullblood.r3d.Scene.open(mut g) }
    ${CALL[kind]}
}`)
      if (kind === 'sim' && body.includes('fn saves')) parts.push(`test "${page}, block ${count}" {\n    let w = World.open(1)\n    w.best = 7\n    let next = World.open(1)\n    nullblood.restore(mut next, nullblood.saved(mut w))\n    assert next.best == 7\n}`)
      pageOf.set(name, page)
      mkdirSync(join(games, name))
      writeFileSync(join(games, name, 'game.blood'), parts.join('\n\n') + '\n')
      writeFileSync(join(games, name, 'package.blood'), read(skill + '/assets/game2d/package.blood').replace('starter', name))
    }
  }
  return count
}

/** The game of the first page: `pulse`, with its tests. And `pulse1` has the new rules with the old picture, because a reader saves that too. */
function lesson(games) {
  const blocks = [...read(first).matchAll(/^```(?:diff games\/(\w+)\/(\S+)|blood)\n([\s\S]*?)\n```/gm)], game = blocks.find((b) => b[1])[1], to = join(games, game)
  copyStarter('2d', to)
  pageOf.set(game, first)
  let last
  for (const [, , file = 'view.blood', body] of blocks) {
    if (last === 'world.blood' && file !== last) {
      cpSync(to, to + 1, { recursive: true })
      for (const name of globSync(to + 1 + '/*.blood')) writeFileSync(name, read(name).replaceAll(game, game + 1))
      rmSync(join(to + 1, 'world_tests.blood')) // The bot of the starter does not win with the new rules, as the page says.
      pageOf.set(game + 1, first)
    }
    last = file
    const change = /^[-+]/m.test(body), side = (out) => change ? body.split('\n').filter((l) => l[0] !== out).map((l) => l.slice(1)).join('\n') + '\n' : body
    const parts = read(join(to, file)).split(side('+'))
    if (parts.length !== 2) fault(first, `${parts.length - 1} places in ${file} for:\n${side('+')}`)
    else writeFileSync(join(to, file), parts.join(side('-')))
  }
}

if (!process.argv.includes('--text')) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-docs-')), clear = () => rmSync(dir, { recursive: true, force: true })
  // Blood refuses the store for a new folder while the old one is there, so a stopped run removes its folder too.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => { clear(); process.exit(1) })
  try {
    for (const from of ['engine', 'package.lock']) cpSync(from, join(dir, from), { recursive: true })
    writeFileSync(join(dir, 'workspace.blood'), workspace('engine', 'games/*'))
    mkdirSync(join(dir, 'games'))
    const count = blocks(join(dir, 'games'))
    lesson(join(dir, 'games'))
    for (const kind of ['game2d', 'game3d']) {
      const to = join(dir, 'games', kind)
      copyStarter(kind.slice(4), to)
      const world = '    let app = nullblood.App.open<World, Picture>(1, nullblood.gfx.Gpu.new(764, 1160, 1))\n    for _ in 0..90 { app.input.key(.Space, app.ticks % 10 < 3); app.step(1); app.draw(0.5) }\n    assert app.sim.seed > 1'
      writeFileSync(join(to, 'docs_tests.blood'), `namespace ${kind}\n\ntest "the starter ${kind} plays, draws and starts again" {\n${world}\n}\n`)
    }
    // The check reads each definition, the tests run what they reach. Each has its own store, so they run at the same time.
    const blood = (store, ...args) => promisify(execFile)('blood', args, { cwd: dir, maxBuffer: 64 << 20, env: { ...process.env, BLOOD_DB: `${process.env.BLOOD_DB ?? `${homedir()}/.cache/ichor/docs/${version}`}/${store}` } })
    if (!faults.length) {
      const [, { stdout }] = await Promise.all([blood('check', 'check', '.'), blood('test', 'test', '--engine', 'native', ...testMode(process.argv.includes('--debug')), 'games')])
      console.log(stdout.trim().split('\n').pop(), `${count} blocks, 2 starters and the first page of the documents`)
    }
  } catch (e) {
    const out = (e.stdout ?? '') + (e.stderr ?? e.stack)
    // The name of the page comes first, so that the owner sees it and tools/merge finds the branch.
    for (const page of new Set([...out.matchAll(/\bgames\/(\w+)\//g)].flatMap(([, name]) => pageOf.get(name) ?? []))) faults.push(`FAIL ${page}: a Blood block`)
    fault('Blood blocks', `${e.signal ?? e.code}: ` + out)
  } finally { clear() }
}
if (faults.length) { console.error(faults.join('\n')); process.exit(1) }
