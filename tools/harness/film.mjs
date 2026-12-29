// Films live pages with their buttons and bars, which `tools/play --video` does not show. The page gets its frames from
// here, so a slow capture does not make the game slow. Several pages come side by side.
import { spawn } from 'node:child_process'
import { once } from 'node:events'

/** Give this to `openGame` as `init`: the page then waits for `frame`. */
export const INIT = () => {
  let due = [], now = performance.now()
  window.requestAnimationFrame = (f) => due.push(f)
  window.frame = (ms) => { now += ms; const list = due; due = []; for (const f of list) f(now) }
  // A soft ring shows where the finger is.
  const ring = document.createElement('div')
  ring.style.cssText = 'position:fixed;z-index:9;width:44px;height:44px;margin:-22px;border-radius:50%;background:#fff3;box-shadow:0 0 0 1.5px #fff8;opacity:0;pointer-events:none;transition:opacity .12s'
  addEventListener('DOMContentLoaded', () => document.body.append(ring))
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(type, (e) => {
    ring.style.left = `${e.clientX}px`
    ring.style.top = `${e.clientY}px`
    if (type !== 'pointermove') ring.style.opacity = type === 'pointerdown' ? 1 : 0
  }, true)
}

/**
 * `act(frame)` runs before each frame, at 60 for each second, and moves the fingers. Each second one is in the film.
 * `height` is the height of the film.
 */
export async function film(pages, { out, frames, act, height = 720 }) {
  const n = pages.length
  const args = ['-v', 'error', '-y', ...pages.flatMap((_, i) => ['-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', `pipe:${3 + i}`])]
  const fit = pages.map((_, i) => `[${i}:v]scale=-2:${height}:out_range=tv,format=yuv420p[v${i}]`).join(';')
  args.push('-filter_complex', n > 1 ? `${fit};${pages.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${n}[v]` : fit.replace('[v0]', '[v]'), '-map', '[v]',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', out)
  const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'inherit', ...pages.map(() => 'pipe')] })
  const done = once(ff, 'close')
  for (let f = 0; f < frames; f++) {
    await act(f)
    await Promise.all(pages.map((p) => p.evaluate(() => frame(1000 / 60))))
    if (f % 2) continue
    const shots = await Promise.all(pages.map((p) => p.screenshot({ type: 'jpeg', quality: 98, scale: 'css' })))
    // Do not wait for a pipe: ffmpeg reads the first film alone until it knows its format, so a wait for the second one never ends.
    for (const [i, shot] of shots.entries()) ff.stdio[3 + i].write(shot)
  }
  for (const pipe of ff.stdio.slice(3)) pipe.end()
  if ((await done)[0] !== 0) throw Error('ffmpeg failed')
}
