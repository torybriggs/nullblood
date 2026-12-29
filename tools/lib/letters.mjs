// Finds each text of `nullblood.r2d` in a picture and measures it. A game does not know about it and does not pay for it: `WATCH` reads
// the instances that the canvas sends to the GPU (`Canvas.store` and `layer_uniform` in engine/r2d), so it sees all text, also in the world.
// If the form of an instance changes there, this file must follow. `tools/screen` tells when it finds no text at all.

/** Give this to `openGame` as `init`. */
export const WATCH = () => {
  const watch = window.letters = { layers: [], paint: 0 }
  const write = GPUQueue.prototype.writeBuffer
  let words = null
  GPUQueue.prototype.writeBuffer = function (buffer, offset, data, from, size) {
    if (buffer.label === 'r2d instances') {
      words = new Uint32Array(data.slice(from, from + size))
      if (watch.paint) { // All letters in one color, with no glow, outline or alpha: black, then white.
        const out = words.slice(), light = watch.paint === 2 ? 0x3c00 : 0
        for (let i = 0; i < out.length; i += 16) if ((out[i + 5] & 15) === 5) {
          out[i + 5] = out[i + 5] & 0xffff0000 | 5
          out[i + 6] = light | light << 16
          out[i + 7] = light | 0x3c000000
          out[i + 12] = out[i + 13] = 0
        }
        return write.call(this, buffer, offset, out)
      }
    } else if (buffer.label === 'r2d layers') { // It comes after the instances of its layer.
      if (words) watch.layers.push({ words, view: new Float32Array(data.slice(from, from + size)), layer: offset / 256 })
      words = null
    }
    return write.call(this, buffer, offset, data, from, size)
  }
}

/**
 * Runs in the page. The texts of this moment: { x, y, w, h: the box of the ink in CSS px, size: the em in CSS px, letters, contrast,
 * hud, cut }. A text that something hides, or that is almost gone, is not in the list. `image` is the picture as a data URL.
 */
export async function measure() {
  const half = (h) => { const e = h >> 10 & 31, m = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24) }
  const two = (w) => [half(w & 0xffff), half(w >>> 16)]
  const EM = 140, DENSITY = 0.44, REACH = 44 // engine/r2d/font.blood
  const light = [...Array(256)].map((_, i) => i / 255).map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
  async function shoot(paint) {
    letters.paint = paint
    letters.layers = []
    const url = await nullblood.capture()
    const image = new Image()
    image.src = url
    await image.decode()
    const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
    c.drawImage(image, 0, 0)
    const { data } = c.getImageData(0, 0, image.width, image.height)
    const lum = new Float32Array(data.length / 4)
    for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * light[data[i * 4]] + 0.7152 * light[data[i * 4 + 1]] + 0.0722 * light[data[i * 4 + 2]]
    return { url, lum, width: image.width, height: image.height, layers: letters.layers }
  }
  const seen = await shoot(0), black = await shoot(1), white = await shoot(2)
  letters.paint = 0
  const { width, height } = seen, dpr = width / document.querySelector('canvas').clientWidth

  /** The letters of one layer in canvas px, in groups that stand side by side. */
  const texts = []
  for (const { words, view, layer } of seen.layers) {
    const floats = new Float32Array(words.buffer)
    let last = null
    for (let i = 0; i < words.length; i += 16) {
      if ((words[i + 5] & 15) !== 5) { last = null; continue }
      if (half(words[i + 7] >>> 16) < 0.3) continue // It fades in or out.
      const [hw, hh] = two(words[i + 2]), a = two(words[i + 3]), b = two(words[i + 4])
      const unit = hw * 2 / ((words[i + 15] & 0xffff) / DENSITY)
      const em = unit * EM * view[6] * Math.hypot(...b) // The height. A condensed text is only less wide.
      const px = (x, y) => [(view[0] * x + view[2] * y + view[4] + 1) / 2 * width, (1 - view[1] * x - view[3] * y - view[5]) / 2 * height]
      const [cx, cy] = [floats[i], floats[i + 1]], [w, h] = [hw - REACH * unit, hh - REACH * unit].map((v) => Math.max(v, 0))
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([s, t]) => px(cx + a[0] * w * s + b[0] * h * t, cy + a[1] * w * s + b[1] * h * t))
      const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1])
      const glyph = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), em, turn: words[i + 3] }
      const near = last && Math.abs(last.em - em) < 0.01 * em && last.turn === glyph.turn
        && glyph.x0 - last.x1 < em && last.x0 - glyph.x1 < em && glyph.y0 - last.y1 < em * 0.4 && last.y0 - glyph.y1 < em * 0.4
      if (near) texts.at(-1).glyphs.push(glyph)
      else texts.push({ hud: view[7] < 0, layer, glyphs: [glyph] })
      last = glyph
    }
  }

  /** The ink against what is next to it, as in WCAG: its outline, or all around it if that is better. `null`: the letter does not show. */
  function contrast({ x0, x1, y0, y1, em }) {
    const pad = Math.max(2, em * 0.12), left = Math.max(0, Math.floor(x0 - pad - em * 0.1)), right = Math.min(width, Math.ceil(x1 + pad + em * 0.1))
    const top = Math.max(0, Math.floor(y0 - pad - em * 0.1)), bottom = Math.min(height, Math.ceil(y1 + pad + em * 0.1))
    let most = 0
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) most = Math.max(most, white.lum[y * width + x] - black.lum[y * width + x])
    if (most < 0.25) return null
    let ink = 0, n = 0
    const around = [], edge = [], near = Math.max(2, Math.round(em * 0.07))
    const full = (x, y) => x >= left && x < right && y >= top && y < bottom && white.lum[y * width + x] - black.lum[y * width + x] > 0.5 * most
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      const i = y * width + x, cover = (white.lum[i] - black.lum[i]) / most
      if (cover > 0.7) { ink += seen.lum[i]; n++ } else if (cover < 0.04) {
        around.push(seen.lum[i])
        if (full(x - near, y) || full(x + near, y) || full(x, y - near) || full(x, y + near)) edge.push(seen.lum[i])
      }
    }
    if (!n || !around.length) return null
    ink /= n
    return Math.max(...[around, edge].filter((list) => list.length).map((list) => {
      const back = list.sort((a, b) => a - b)[list.length >> 1]
      return (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05)
    }))
  }

  const list = [], once = new Set() // One picture can take more than one frame.
  for (const { hud, layer, glyphs } of texts) {
    const key = [layer, glyphs.length, glyphs[0].x0, glyphs[0].y0, glyphs[0].em].map((v) => Math.round(v)).join()
    if (once.has(key)) continue
    once.add(key)
    const ratios = glyphs.map(contrast).filter((r) => r !== null).sort((a, b) => a - b)
    if (ratios.length < glyphs.length / 2) continue
    const [x0, x1, y0, y1] = [Math.min(...glyphs.map((g) => g.x0)), Math.max(...glyphs.map((g) => g.x1)), Math.min(...glyphs.map((g) => g.y0)), Math.max(...glyphs.map((g) => g.y1))]
    list.push({
      hud, layer, letters: glyphs.length, size: glyphs[0].em / dpr, x: x0 / dpr, y: y0 / dpr, w: (x1 - x0) / dpr, h: (y1 - y0) / dpr,
      contrast: ratios[ratios.length >> 2], cut: hud && (x0 < -1 || y0 < -1 || x1 > width + 1 || y1 > height + 1),
    })
  }
  return { texts: list, image: seen.url }
}
