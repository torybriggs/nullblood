// Compose the sheet on a separate canvas. Only requested PNGs cross the page boundary.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { once } from 'node:events'
import { save } from './run.mjs'
import { uint } from './script.mjs'

/** `crop` is a part of the picture for the video: its left side, its top and its width, each from 0 to 1. `wide`: the pixels of the video from left to right. */
export function prepare({ count, video, sheet, crop = [0, 0, 1], wide = 960 }) {
  const canvas = document.querySelector('canvas')
  const aspect = canvas.height / canvas.width
  /** Draws the part `from` of a picture into the place `to` (left, top, width, height). After a turn of the phone it keeps its form, in the middle. */
  const put = (ctx, source, from, [x, y, w, h]) => {
    const same = Math.abs(canvas.height / canvas.width - aspect) < 1e-6, k = Math.min(w / from[2], h / from[3])
    const [wide, high] = same ? [w, h] : [from[2] * k, from[3] * k]
    if (!same) ctx.clearRect(x, y, w, h)
    ctx.drawImage(source, ...from, x + (w - wide) / 2, y + (h - high) / 2, wide, high)
  }
  function surface(width, height) {
    const s = document.createElement('canvas')
    s.width = width
    s.height = height
    return s.getContext('2d', { alpha: false, willReadFrequently: true })
  }
  const cols = Math.min(count, Math.ceil(Math.sqrt(count * aspect * 1.6)))
  const rows = Math.ceil(count / cols)
  const w = Math.min(480, Math.floor(6400 / cols), Math.floor((6400 / rows - 28) / aspect))
  const h = Math.round(w * aspect)
  if (sheet && w < 80) throw Error('too many shots for one sheet')
  const grid = sheet && surface(w * cols, (h + 28) * rows)
  const clip = video && surface(2 * Math.round(wide / 2), 2 * Math.round(wide * aspect / 2))
  const probe = surface(128, 128)
  const flatOf = (source) => {
    probe.drawImage(source, 0, 0, 128, 128)
    const pixels = new Uint32Array(probe.getImageData(0, 0, 128, 128).data.buffer)
    return pixels.every(p => p === pixels[0])
  }
  const copyOf = async () => { const image = new Image(); image.src = canvas.toDataURL('image/png'); await image.decode(); return image }
  let direct = true // Chrome with no graphics card draws a WebGPU canvas black into a 2D canvas, but its PNG is correct. A PNG is slow, so it is the second way.
  window.take = async ({ tick, index, frame, still }) => {
    await nullblood.still()
    const png = still && canvas.toDataURL('image/png') // Before each wait: after it the canvas can be empty.
    let source = direct ? canvas : await copyOf()
    let flat = (index >= 0 || frame) && flatOf(source)
    if (flat && direct) {
      source = await copyOf()
      flat = flatOf(source)
      direct = flat
    }
    if (grid && index >= 0) {
      const x = index % cols * w, y = Math.floor(index / cols) * (h + 28)
      grid.fillStyle = '#101722'
      grid.fillRect(x, y, w, 28)
      grid.fillStyle = '#8de3d1'
      grid.font = 'bold 15px monospace'
      grid.fillText('TICK ' + tick, x + 10, y + 19)
      put(grid, source, [0, 0, canvas.width, canvas.height], [x, y + 28, w, h])
    }
    if (frame) put(clip, source, [crop[0] * canvas.width, crop[1] * canvas.height, crop[2] * canvas.width, crop[2] * canvas.height], [0, 0, clip.canvas.width, clip.canvas.height])
    return {
      flat: index >= 0 && flat,
      jpg: frame && clip.canvas.toDataURL('image/jpeg', 0.94),
      png,
      sheet: grid && index === count - 1 && grid.canvas.toDataURL('image/png'),
    }
  }
}

const bytes = url => Buffer.from(url.split(',')[1], 'base64')

export async function media(page, shots, o) {
  await page.evaluate(prepare, { count: shots.length, sheet: !!o.sheet, video: !!o.video, wide: o['video-width'] && uint(o['video-width'], 'width of the video', 2, 3840), crop: o.crop?.split(',').map(Number) })
  let ff, done, error
  if (o.video) {
    mkdirSync(dirname(o.video), { recursive: true })
    ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg',
      '-i', '-', '-vf', 'scale=in_range=full:out_range=tv', '-color_range', 'tv', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', o.video],
      { stdio: ['pipe', 'ignore', 'inherit'] })
    ff.stdin.on('error', e => { error = e })
    done = once(ff, 'close').catch(e => { error = e })
  }
  return {
    async take(tick, frame) {
      const index = shots.indexOf(tick)
      const still = !!o.frames && index >= 0
      const data = await page.evaluate(args => window.take(args), { tick, frame, still, index })
      if (data.sheet) save(o.sheet, bytes(data.sheet))
      if (still) save(join(o.frames, tick + '.png'), bytes(data.png))
      if (frame) {
        if (error) throw error
        await new Promise((resolve, reject) => ff.stdin.write(bytes(data.jpg), e => e ? reject(e) : resolve()))
      }
      return data.flat
    },
    async finish() {
      if (!ff) return
      ff.stdin.end()
      const result = await done
      if (error) throw error
      if (result[0] !== 0) throw Error('ffmpeg failed')
    },
  }
}
