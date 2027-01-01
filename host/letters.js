// Letters that the font of the engine does not have. It draws a letter or a word with a font of the device or a font file of the
// game, and makes the distance to the edge of the ink. `engine/r2d/script.blood` keeps the answer on its sheet.
// The page loads this file when a game shows the first of these letters.

/** The best fonts beside the round letters of the engine. The device takes the first one that it has. */
const ROUND = 'ui-rounded, "SF Pro Rounded", system-ui, "Noto Sans", sans-serif'
const FONTS = {
  ja: '"Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic"',
  zh: '"PingFang SC", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei"',
  ko: '"Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic"',
}
const FINE = 2 // Pixels of the picture for each texel, in each direction. With 1, the edges have small waves.
const PAD = 2 // Clear pixels around the ink.
const MOST = 1024 // Columns of the sheet.
const TURN = 3 // Milliseconds of work before the next picture gets its turn.
const FAR = 1e20

/** The font files of the game, by name. */
const faces = new Map()

/** Loads a file of the game as a font, one time. A bad file gives the fonts of the device. */
function face(file, fail, folder) {
  if (!faces.has(file)) {
    const name = `nullblood-${faces.size}`
    const font = new FontFace(name, `url("${folder}/${file}")`)
    faces.set(file, font.load().then(() => { document.fonts.add(font); return `"${name}", ` }, (e) => { fail(`assets/${file}: ${e.message}`); return '' }))
  }
  return faces.get(file)
}

const pause = () => new Promise((done) => setTimeout(done))
let queue = Promise.resolve(), from = 0

/**
 * `what` is the code of the language, a font file or nothing, `A` for capitals or nothing, and the text, with a tab between them. `size` is in texels for each em.
 * It gives an ArrayBuffer: width | height << 16 of the box in texels (the width is even), then as floats in texels the advance, and
 * the left and the top of the box from the pen (up is positive), then the distance to the edge for each texel, negative in the ink.
 * A text with no ink has the size 0. The letters come one after the other, with pauses, so a full page does not stop the game.
 */
export async function drawLetters(what, size, margin, fail, folder = 'assets') {
  const [language, file, capitals, text] = what.split('\t')
  const content = capitals ? text.toLocaleUpperCase(language) : text
  // A slow font file does not stop the letters of the device.
  const names = `${file ? await face(file, fail, folder) : ''}${FONTS[language] ? FONTS[language] + ', ' : ''}${ROUND}`
  const work = queue.then(async () => {
    if (performance.now() - from > TURN) { await pause(); from = performance.now() }
    return measured(content, language, names, size, margin)
  })
  queue = work.catch(() => {})
  return work
}

let pen = null

function measured(content, language, names, size, margin) {
  pen ??= new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true })
  const prepare = () => {
    pen.font = `400 ${size * FINE}px ${names}`
    if ('lang' in pen) pen.lang = language
    pen.direction = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(content) ? 'rtl' : 'ltr'
    pen.textAlign = 'left'
  }
  prepare()
  const m = pen.measureText(content)
  const left = Math.floor(-m.actualBoundingBoxLeft) - PAD, top = Math.ceil(m.actualBoundingBoxAscent) + PAD
  const most = (MOST - margin * 2) * FINE
  const width = Math.min(Math.ceil(m.actualBoundingBoxRight) + PAD - left, most)
  const height = Math.min(Math.ceil(m.actualBoundingBoxDescent) + PAD + top, most)
  const empty = !(m.actualBoundingBoxRight + m.actualBoundingBoxLeft > 0)
  const across = empty ? 0 : Math.ceil(width / FINE / 2) * 2 + margin * 2, high = empty ? 0 : Math.ceil(height / FINE) + margin * 2
  const answer = new ArrayBuffer(16 + across * high * 4)
  new Uint32Array(answer, 0, 1)[0] = across | (high << 16)
  // A texel has the distance at the center of its first pixel.
  const shift = margin + 0.5 - 0.5 / FINE
  new Float32Array(answer, 4, 3).set([m.width / FINE, left / FINE - shift, top / FINE + shift])
  if (empty) return answer
  if (pen.canvas.width < width || pen.canvas.height < height) {
    pen.canvas.width = Math.max(pen.canvas.width, width)
    pen.canvas.height = Math.max(pen.canvas.height, height)
    prepare() // A new size forgets the font.
  }
  pen.clearRect(0, 0, width, height)
  pen.fillText(content, -left, top)
  distance(pen.getImageData(0, 0, width, height).data, width, height, across, high, margin, new Float32Array(answer, 16))
  return answer
}

/**
 * The distance in texels. The ink of an edge pixel says where in the pixel the edge is.
 * (Felzenszwalb and Huttenlocher, 2012, with the edge of TinySDF.)
 */
function distance(pixels, w, h, across, high, margin, out) {
  const n = Math.max(w, h)
  const line = new Float64Array(n), hull = new Uint16Array(n), cut = new Float64Array(n), columns = new Float64Array(w * high)
  /** Squared distances of `count` pixels in `line`, for the texels `first` to `last` of one row or column of `to`. */
  const lower = (count, first, last, to, at, stride) => {
    let k = 0
    for (let q = 0; q < count; q++) {
      const v = line[q]
      if (v >= FAR) continue
      let s = -FAR
      while (k > 0) {
        const r = hull[k - 1]
        s = (v - line[r] + q * q - r * r) / (q - r) / 2
        if (s > cut[k - 1]) break
        k--
        s = -FAR
      }
      hull[k] = q
      cut[k++] = s
    }
    let j = 0
    for (let i = first; i < last; i++) {
      const x = (i - margin) * FINE
      while (j + 1 < k && cut[j + 1] < x) j++
      to[at + i * stride] = k ? line[hull[j]] + (x - hull[j]) ** 2 : FAR
    }
  }
  /** `side` 1: from each texel to the ink. -1: from the texels at the ink to the clear pixels. */
  const pass = (side, right, first, low) => {
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const a = pixels[(y * w + x) * 4 + 3] / 255, ink = side > 0 ? a : 1 - a
        line[y] = ink === 0 ? FAR : Math.max(0.5 - ink, 0) ** 2
      }
      lower(h, first, low, columns, x, w)
    }
    const row = new Float64Array(across)
    for (let y = first; y < low; y++) {
      for (let x = 0; x < w; x++) line[x] = columns[y * w + x]
      lower(w, first, right, row, 0, 1)
      for (let x = first; x < right; x++) out[y * across + x] += side * Math.sqrt(row[x]) / FINE
    }
  }
  pass(1, across, 0, high)
  pass(-1, margin + Math.ceil(w / FINE), margin, margin + Math.ceil(h / FINE))
}
