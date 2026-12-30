// What a Mac and Linux do in different ways, for JavaScript. `os.sh` decides most of it, and this file asks it.
import { execFileSync, spawnSync } from 'node:child_process'
import { globSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

export const mac = process.platform === 'darwin'
const found = execFileSync('sh', ['-c', '. "$1/os.sh"; echo "$(clang_path)"; echo "$(chrome_path)"', 'sh', import.meta.dirname], { encoding: 'utf8' }).split('\n')
/** The clang for WebAssembly, or an empty text if there is none. */
export const clang = found[0]
/** Another program of the same LLVM, such as `llvm-strip`. */
export const ofLLVM = (name) => join(dirname(realpathSync(clang)), name)
/** The environment for `blood`. */
export const bloodEnv = (more) => ({ ...process.env, PATH: `${homedir()}/.blood/bin:${process.env.PATH}`, ...clang && !process.env.BLOOD_CC && { BLOOD_CC: clang }, ...more })
/** The program of Chrome, or an empty text if there is none. */
export const chrome = found[1]
/** Chrome for Playwright. */
export const CHROME = mac || !chrome ? { channel: 'chrome' } : { executablePath: chrome }
/** A Linux computer without a graphics card: Chrome draws with the processor. The pictures are correct, but a page in real time is much too slow. */
export const software = !mac && !globSync('/dev/dri/renderD*').length
/** The flags that give a page the real GPU, if there is one. */
export const GPU_FLAGS = ['--enable-gpu', '--ignore-gpu-blocklist', ...mac ? ['--use-angle=metal'] : ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--disable-vulkan-surface',
  ...software ? ['--use-vulkan=swiftshader', '--use-angle=swiftshader', '--use-webgpu-adapter=swiftshader'] : ['--use-angle=vulkan']]]
/** The program that opens an address in the browser of the person. */
export const OPEN = mac ? 'open' : 'xdg-open'
/** `lock_path` of `os.sh`. */
export const lockPath = (name) => execFileSync('sh', ['-c', '. ./os.sh; lock_path "$1"', 'sh', name], { cwd: import.meta.dirname, encoding: 'utf8' }).trim()
/** The lock of the graphics card. `tools/gpu` holds it. */
export const gpuLock = () => process.env.GPU_LOCK || lockPath('gpu.lock')
const stop = (text) => { console.error(text); process.exit(2) }
/** Stops a tool that needs macOS. */
export function needMac(what) { if (!mac) stop(`${what} works only on a Mac.`) }
/** Programs that some tools use and `tools/setup` does not install: the package in Homebrew, and its names on Linux. */
const PACKAGES = { ffmpeg: ['ffmpeg', 'ffmpeg'], cwebp: ['webp', 'webp, libwebp-tools or libwebp-utils'], resvg: ['resvg', 'resvg'] }
/** Stops the tool with one line if a program is not on this computer. Ask before the long work: a program that does not start gives no error by itself. */
export function need(...programs) {
  for (const name of programs) {
    if (!spawnSync('sh', ['-c', 'command -v "$1"', 'sh', name]).status) continue
    const [brew, linux] = PACKAGES[name]
    stop(`tools/${basename(process.argv[1])} needs ${name}, and this computer does not have it. Install it: ${mac ? `brew install ${brew}` : `the package ${linux} of your Linux`}.`)
  }
}
/** The font family for the words in a picture of `resvg`, which does not look for another one. */
export const sans = () => mac ? 'Helvetica' : spawnSync('fc-match', ['-f', '%{family[0]}', 'sans-serif'], { encoding: 'utf8' }).stdout || 'DejaVu Sans'
