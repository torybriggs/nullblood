// One page per run. Use the same Chrome options and clock as tools/lib/browser.mjs.
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import { CHROME, GPU_FLAGS } from '../../tools/lib/os.mjs'

const here = import.meta.dirname
const local = join(here, 'node_modules')
const modules = resolve(process.env.MODULES || (existsSync(local) ? local : join(homedir(), '.cache/ichor/rivals/node_modules')))
const versions = JSON.parse(readFileSync(join(here, 'package.json'))).dependencies
const modes = { Mesh: 'separate', BatchedMesh: 'batched', InstancedMesh: 'instanced', Sprite: 'sprites', ParticleContainer: 'particles' }
const three = '/node_modules/three/build/three.webgpu.js'
const pixi = '/node_modules/pixi.js/dist/pixi.min.mjs'

export function checkModules() {
  for (const name of ['three', 'pixi.js', 'esbuild']) {
    const path = join(modules, name, 'package.json')
    if (!existsSync(path) || JSON.parse(readFileSync(path)).version !== versions[name])
      throw Error(`Expected ${name}@${versions[name]}. See bench/rivals/README.md.`)
  }
}

export function rivals({ scene, variant }) {
  if (variant === 'lab') return []
  if (scene === 'S1') return ['Sprite', 'ParticleContainer']
  if (scene === 'S3') return ['Mesh', 'BatchedMesh', 'InstancedMesh']
  if (scene === 'S4') return ['InstancedMesh']
  return []
}

let bundle
export async function openRival(name, n, flags, signal) {
  const entry = ['Sprite', 'ParticleContainer'].includes(name) ? '/pixi.html' : '/three.html'
  if (entry === '/three.html' && !bundle) {
    const { buildSync } = createRequire(join(modules, 'index.js'))('esbuild')
    bundle = buildSync({ entryPoints: [join(modules, three.slice(14))], bundle: true,
      write: false, minify: true, format: 'esm' }).outputFiles[0].text
  }
  // A page that has queued 100,000 separate draws can stall during close.
  // Keep a handle to this test's Chrome process so a timeout can stop it.
  const instance = await chromium.launchServer({ host: '127.0.0.1', ...CHROME, headless: true, timeout: 6000,
    args: ['--enable-unsafe-webgpu', '--disable-dawn-features=timestamp_quantization', ...GPU_FLAGS, '--disable-updater-scheduler', ...flags] })
  try {
    signal.addEventListener('abort', () => instance.kill(), { once: true })
    signal.throwIfAborted()
    const browser = await chromium.connect(instance.wsEndpoint())
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.route('**/*', async route => {
      const path = new URL(route.request().url()).pathname
      if (![entry, '/measure.js', three, pixi].includes(path)) return route.abort()
      const body = path === three ? bundle : await readFile(path === pixi ? join(modules, pixi.slice(14)) : join(here, 'pages', path))
      await route.fulfill({ body, contentType: path === entry ? 'text/html' : 'text/javascript',
        headers: { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } })
    })
    await page.goto(`http://localhost${entry}?paired&mode=${modes[name]}&n=${n}`, { timeout: 9500 })
    await page.waitForFunction(() => window.result !== undefined, null, { timeout: 8000 })
    await page.evaluate(() => window.result)
    return { browser, page, errors, close: () => instance.close() }
  } catch (e) { await instance.kill(); throw e }
}
