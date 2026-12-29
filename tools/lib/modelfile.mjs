// Models and .glb files, by a native program of the engine: `report(file)` reads a file as a game does, and `toGlb(model, file)` writes a model in code.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { stores, version } from './blood.mjs'
import { root } from './files.mjs'

/** A number for the version of Blood and all code that the program can have in it. */
function sources(body, game) {
  const h = createHash('sha1').update(version).update(body)
  for (const dir of ['engine', ...(game ? ['games'] : [])]) {
    for (const f of readdirSync(join(root, dir), { recursive: true }).filter(f => f.endsWith('.blood')).sort()) h.update(f).update(readFileSync(join(root, dir, f)))
  }
  return h.digest('hex')
}

/** Runs a program with this body for `main` and with `files` as its arguments. It builds it if the code changed. `game` is a package that it uses. */
function run(name, body, files, game) {
  const made = join(root, '.build/bin', name), mark = made + '.sources', now = sources(body, game)
  if (!existsSync(made) || !existsSync(mark) || readFileSync(mark, 'utf8') !== now) {
    build(name, body, made, game)
    writeFileSync(mark, now)
  }
  const r = spawnSync(made, files.map(f => resolve(f)), { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${name} stopped: ${r.stdout}${r.stderr}`)
  return r.stdout
}

function build(name, body, made, game) {
  const web = join(root, 'web', name), store = join(stores(), name)
  for (const dir of [web, dirname(made), store]) mkdirSync(dir, { recursive: true })
  const env = { ...process.env, PATH: `${homedir()}/.blood/bin:${process.env.PATH}`, BLOOD_DB: store }
  try {
    writeFileSync(join(web, 'package.blood'), `Package {
    name: "${name}"
    entry: "${name}.main"
    caps: [.Fs, .Env, .Stdio]
    deps: [Dep { name: "nullblood" }${game ? `, Dep { name: "${game}" }` : ''}]
}
`)
    writeFileSync(join(web, 'main.blood'), `namespace ${name}

pub fn main() needs { std.sys.Fs, std.sys.Env, std.sys.Stdio } fails { std.sys.IoError } {
    let args = std.os.args()
    ${body}
}
`)
    const r = spawnSync(join(root, 'tools/cpu'), ['blood', 'build', name, '--release', '-o', made], { cwd: root, env, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stdout + r.stderr)
  } finally { rmSync(web, { recursive: true, force: true }) } // tools/check must not see it.
}

/** Extensions that change the picture, in words. The engine does not read them. */
const LOST = {
  KHR_texture_transform: 'the move or scale of a picture (the Mapping node: put it into the UV map)',
  KHR_materials_transmission: 'glass (Transmission)', KHR_materials_clearcoat: 'the clear coat (Coat)', KHR_materials_sheen: 'the soft edge of cloth (Sheen)',
  KHR_materials_specular: 'the strength of the reflection (Specular)', KHR_materials_ior: 'the refraction (IOR)', KHR_materials_volume: 'the volume of glass',
  KHR_materials_anisotropy: 'brushed metal (Anisotropic)', KHR_materials_iridescence: 'the thin film (Thin Film)', KHR_materials_unlit: 'a color with no light',
}

/** What the engine finds in the file: see `nullblood.model.report`. */
export function report(file) {
  if (!existsSync(file)) return { error: `There is no file ${file}.` }
  const r = JSON.parse(run('glbreport', 'std.sys.Stdio.write_out(nullblood.model.report(std.sys.Fs.read(args[args.len() - 1])?))?', [file]))
  if (r.error) return r
  const bytes = readFileSync(file) // The first part of a .glb is JSON: 12 bytes for the file, then its length and its kind.
  const used = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12))).extensionsUsed ?? []
  r.left_out.push(...used.filter(x => x !== 'KHR_materials_emissive_strength').map(x => LOST[x] ?? x))
  return r
}

/** Writes a model such as `slumberfell.models.lamp` to a .glb file. */
export function toGlb(model, file) {
  mkdirSync(dirname(resolve(file)), { recursive: true })
  run('glbwrite', `std.sys.Fs.write(args[args.len() - 1], ${model}().glb())?`, [file], model.split('.')[0])
}
