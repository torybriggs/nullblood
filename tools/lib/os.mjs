// What a Mac and Linux do in different ways, for JavaScript. `os.sh` decides most of it, and this file asks it.
import { execFileSync } from 'node:child_process'
import { globSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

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
/** Stops a tool that needs macOS. */
export function needMac(what) { if (!mac) throw Error(`${what} works only on a Mac.`) }
