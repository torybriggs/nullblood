// C with WebAssembly SIMD, for the rivals. The clang of Apple has no WebAssembly target, so this needs the LLVM of Homebrew.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { clang } from '../../tools/lib/os.mjs'

export { clang }

/** `simd` false gives the same C for one integer at a time, if the source has that part. */
export function compile(source, out, simd = true) {
  mkdirSync(dirname(out), { recursive: true })
  execFileSync(clang, ['--target=wasm32-unknown-unknown', '-O3', ...(simd ? ['-msimd128'] : []), '-mbulk-memory', '-nostdlib', '-Wall',
    '-Wl,--no-entry,--strip-all', source, '-o', out], { stdio: ['ignore', 2, 2] })
  return out
}
