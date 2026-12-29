// One run at a time in this checkout for work that shares files: `hold('models')`. It waits for the other run, and ends with this process.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './files.mjs'

const lives = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

/** It gives a function that ends the hold early. */
export function hold(name) {
  const lock = join(root, '.build/locks', name), own = `${lock}.${process.pid}`
  mkdirSync(own, { recursive: true })
  writeFileSync(join(own, 'pid'), String(process.pid))
  // The lock comes with its owner in it, in one rename. A rename to a folder that is not empty fails.
  for (let told = false; ;) {
    try { renameSync(own, lock); break } catch (e) { if (!['ENOTEMPTY', 'EEXIST'].includes(e.code)) throw e }
    let pid
    try { pid = Number(readFileSync(join(lock, 'pid'))) } catch { continue } // It ended now.
    if (!lives(pid)) {
      const old = `${lock}.old-${process.pid}`
      try { renameSync(lock, old); rmSync(old, { recursive: true, force: true }) } catch {}
      continue
    }
    if (!told) console.error(`waiting for the run ${pid} in this checkout`)
    told = true
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
  }
  let holds = true
  const end = () => { if (holds) { holds = false; rmSync(lock, { recursive: true, force: true }) } }
  process.on('exit', end)
  return end
}
