// A target picture above a capture, in one PNG, with the light and the main colors of both. `tools/shot --beside` uses it.
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

/** `picture.jpg`, or `picture.jpg@x,y,w,h` for one part of a sheet (pixels). */
export async function target(text) {
  const [, file, part] = /^(.+?)(?:@(\d+,\d+,\d+,\d+))?$/.exec(text)
  const type = extname(file) === '.png' ? 'png' : 'jpeg'
  return { url: `data:image/${type};base64,${(await readFile(file)).toString('base64')}`, part: part?.split(',').map(Number) }
}

/** Runs in the page. The target gets the size of the capture: it fills it, and its longer side loses its two ends. */
export async function pair({ url, part }, shot) {
  const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i }
  const [want, have] = [await load(url), await load(shot)]
  const [w, h] = [have.naturalWidth, have.naturalHeight]
  let [x, y, pw, ph] = part ?? [0, 0, want.naturalWidth, want.naturalHeight]
  if (pw * h > ph * w) { const cut = ph * w / h; x += (pw - cut) / 2; pw = cut } else { const cut = pw * h / w; y += (ph - cut) / 2; ph = cut }
  const canvas = new OffscreenCanvas(w, h * 2 + 8)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.fillRect(0, 0, w, h * 2 + 8)
  context.drawImage(want, x, y, pw, ph, 0, 0, w, h)
  context.drawImage(have, 0, h + 8, w, h)

  const numbers = (top, rows) => {
    const data = context.getImageData(0, top, w, rows).data
    const [lights, bins] = [[], new Map()]
    let [strong, n, step] = [0, 0, 0]
    for (let i = 0; i < data.length; i += 28) {
      const c = [data[i], data[i + 1], data[i + 2]]
      lights.push((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 2.55)
      const most = Math.max(...c)
      strong += most ? (most - Math.min(...c)) / most * 100 : 0
      const key = c.map((v) => v >> 5).join()
      const bin = bins.get(key) ?? [0, 0, 0, 0]
      c.forEach((v, k) => { bin[k] += v })
      bin[3]++
      bins.set(key, bin)
      // The difference to the pixel at the right: how much small detail there is.
      if (i + 6 < data.length) step += Math.abs(data[i + 1] - data[i + 5]) / 2.55
      n++
    }
    lights.sort((a, b) => a - b)
    const at = (part) => Math.round(lights[Math.floor(part * (n - 1))])
    const colors = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 5)
      .map((b) => `#${b.slice(0, 3).map((v) => Math.round(v / b[3]).toString(16).padStart(2, '0')).join('')} ${Math.round(b[3] / n * 100)}%`)
    return { dark: at(0.05), middle: at(0.5), bright: at(0.95), color: Math.round(strong / n), detail: +(step / n).toFixed(1), colors: colors.join('  ') }
  }
  const third = Math.floor(h / 3)
  const table = {}
  for (const [name, top, rows] of [['all', 0, h], ['top', 0, third], ['center', third, third], ['bottom', third * 2, third]]) {
    table[`${name}: target`] = numbers(top, rows)
    table[`${name}: game`] = numbers(top + h + 8, rows)
  }
  const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { table, image: btoa(text) }
}
