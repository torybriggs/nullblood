// The large pictures of `nullblood.gfx.Paintings`: each level has the colors of the file, packed and as rgba8, and a load leaves nothing in memory.
// Use the build of labpaint: tools/harness/paintings-test.mjs [DIST]. With a build of the desktop host (native/build labpaint) it also runs there.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { libraries, out, runNative, system } from '../../native/lib.mjs'
import { openGame } from '../lib/browser.mjs'
import { root } from '../lib/files.mjs'
import { underGPU } from './run.mjs'

await underGPU(process.argv.slice(2), true)
const [dist = join(root, 'dist')] = process.argv.slice(2)

/** Runs in the page before the game: it keeps the device, and each texture and buffer that is not destroyed. */
function watch() {
  const paint = window.paint = { textures: new Set(), buffers: new Set(), said: [] }
  const log = console.log
  console.log = (...words) => { paint.said.push(words.join(' ')); log(...words) }
  for (const [name, list] of [['createTexture', paint.textures], ['createBuffer', paint.buffers]]) {
    const make = GPUDevice.prototype[name]
    GPUDevice.prototype[name] = function (desc) {
      paint.device = this
      const it = make.call(this, desc), destroy = it.destroy
      list.add(it)
      it.destroy = () => { list.delete(it); destroy.call(it) }
      return it
    }
  }
}

/** Runs in the page. For each level of the painting: the error against the file, whose smaller levels JavaScript makes in linear light. */
async function compare(file) {
  const { device, textures } = window.paint
  const texture = [...textures].find((t) => t.label === `painting ${file}`)
  const { width, height, mipLevelCount } = texture
  const image = await createImageBitmap(await (await fetch(`assets/${file}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const source = device.createTexture({ size: [width, height], format: 'rgba8unorm', usage: 0x17 })
  device.queue.copyExternalImageToTexture({ source: image }, { texture: source }, [width, height])
  // A texture of blocks has no copy to a buffer that JavaScript can read, so a shader reads the texels, as a game does.
  const module = device.createShaderModule({ code: `
    @group(0) @binding(0) var image: texture_2d<f32>;
    @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(vec2f(f32((i << 1) & 2), f32(i & 2)) * 2 - 1, 0, 1); }
    @fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { return textureLoad(image, vec2u(at.xy), 0); }` })
  async function texels(of, level, format) {
    const w = width >> level, h = height >> level, row = Math.ceil(w * 4 / 256) * 256
    const to = device.createTexture({ size: [w, h], format, usage: 0x11 }), buffer = device.createBuffer({ size: row * h, usage: 9 })
    const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } })
    const encoder = device.createCommandEncoder(), pass = encoder.beginRenderPass({ colorAttachments: [{ view: to.createView(), loadOp: 'clear', storeOp: 'store' }] })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: of.createView({ baseMipLevel: level, mipLevelCount: 1 }) }] }))
    pass.draw(3)
    pass.end()
    encoder.copyTextureToBuffer({ texture: to }, { buffer, bytesPerRow: row }, [w, h])
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(1)
    const all = new Uint8Array(buffer.getMappedRange()), out = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) out.set(all.subarray(y * row, y * row + w * 4), y * w * 4)
    to.destroy(); buffer.destroy()
    return out
  }
  const linear = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, coded = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
  // The true picture as light times alpha, in floats.
  let [w, h] = [width, height], true4 = new Float32Array(await texels(source, 0, 'rgba8unorm'))
  source.destroy()
  for (let i = 0; i < true4.length; i += 4) { const a = true4[i + 3] / 255; for (let c = 0; c < 3; c++) true4[i + c] = linear(true4[i + c] / 255) * a; true4[i + 3] = a }
  const levels = []
  for (let level = 0; level < mipLevelCount; level++) {
    if (level) {
      const [W, H, half] = [w >> 1, h >> 1, new Float32Array((w >> 1) * (h >> 1) * 4)]
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
        const i = (y * 2 * w + x * 2) * 4 + c
        half[(y * W + x) * 4 + c] = (true4[i] + true4[i + 4] + true4[i + w * 4] + true4[i + w * 4 + 4]) / 4
      }
      ;[w, h, true4] = [W, H, half]
    }
    const got = await texels(texture, level, 'rgba8unorm-srgb'), mean = [0, 0, 0, 0]
    let squares = 0, most = 0
    for (let i = 0; i < got.length; i += 4) {
      const a = true4[i + 3]
      for (let c = 0; c < 4; c++) { // On black: a clear texel has no color that a person sees.
        const d = c === 3 ? got[i + 3] - a * 255 : (got[i + c] / 255 * got[i + 3] - (a ? coded(true4[i + c] / a) : 0) * a * 255)
        squares += d * d; mean[c] += d / (w * h); most = Math.max(most, Math.abs(d))
      }
    }
    levels.push({ size: `${w}x${h}`, psnr: 10 * Math.log10(255 ** 2 / (squares / got.length)), shift: Math.max(...mean.map(Math.abs)), most })
  }
  return { format: texture.format, levels }
}

/** The names and bytes of what lives on the device beside the paintings themselves. */
const rest = () => [...window.paint.textures, ...window.paint.buffers].map((it) => it.label).filter((label) => /^painting (strip|blocks|sizes)$/.test(label))

/** Runs in the page before the game: the encoder compiles for 2 s, as on a slow phone, and the page notes the longest time without a tick. */
function slowEncoder() {
  const make = GPUDevice.prototype.createComputePipelineAsync
  GPUDevice.prototype.createComputePipelineAsync = async function (desc) {
    if (desc.label === 'painting') await new Promise((done) => setTimeout(done, 2000))
    return make.call(this, desc)
  }
  window.still = { ticks: 0, since: 0, longest: 0 }
  requestAnimationFrame(function look(now) {
    const { still } = window, ticks = window.nullblood?.perf?.()?.ticks ?? 0
    if (ticks && ticks === still.ticks) still.longest = Math.max(still.longest, now - still.since)
    else Object.assign(still, { ticks, since: now })
    requestAnimationFrame(look)
  })
}

{ // A cold start in play: the painting is there before its encoder, and the game goes on.
  const { browser, page, errors } = await openGame('labpaint', { dist, size: [640, 360], query: 'seed=1&stats=0', init: slowEncoder })
  try {
    await page.waitForEvent('console', { predicate: (m) => m.text().includes('both paintings are there'), timeout: 20000 })
    const { longest, ticks } = await page.evaluate(() => window.still)
    console.error(`the longest time without a tick: ${longest.toFixed(0)} ms`)
    assert.ok(ticks > 60 && longest < 700, `the game stood still for ${longest.toFixed(0)} ms while the encoder compiled`)
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}

// The least PSNR of the full picture and of its smaller levels, and the largest error. In a small level a block of 4 x 4 texels has many colors.
for (const [seed, format, full, small, most] of [[1, 'bc7-rgba-unorm-srgb', 42.5, 28, 255], [2, 'rgba8unorm-srgb', 50, 50, 2.5]]) {
  const { browser, page, errors } = await openGame('labpaint', { dist, size: [640, 360], query: `paused&seed=${seed}&stats=0`, init: watch })
  try {
    await page.evaluate(() => nullblood.still())
    for (const file of ['wall.webp', 'creature.webp']) {
      const got = await page.evaluate(compare, file)
      if (format.startsWith('bc7') && got.format !== format) { console.log('this computer has no BC formats'); break }
      assert.equal(got.format, format)
      for (const [i, level] of got.levels.entries()) {
        if (process.env.SHOW) console.error(format, file, JSON.stringify(level))
        assert.ok(level.psnr >= (i ? small : full) && level.shift < 0.6 && level.most <= most, `${file} ${format} ${JSON.stringify(level)}`)
      }
    }
    assert.deepEqual(await page.evaluate(rest), [], 'a load leaves nothing beside the painting')
    // The wall gets new paintings in the same look. The game frees the old one, or one that is still on its way.
    // The last number has all objects of the host: also the views, the groups and the passes.
    const count = () => page.evaluate(() => [window.paint.textures.size, window.paint.buffers.size, nullblood.perf().gpuObjects])
    const start = await count()
    await page.evaluate(() => nullblood.tune('probe', 1))
    for (let round = 1; round <= 12; round++) {
      await page.evaluate(async (round) => {
        nullblood.tune('again', 1)
        nullblood.step(1)
        nullblood.draw()
        nullblood.tune('again', 0)
        for (let i = 0; i < round * 2; i++) { nullblood.draw(); await new Promise((done) => setTimeout(done, 16)) }
      }, round)
    }
    await page.evaluate(() => nullblood.still())
    assert.deepEqual(await page.evaluate(rest), [], 'a freed load leaves nothing')
    assert.deepEqual(await count(), start, 'the wall has one painting, as at the start')
    // `games/labpaint/probe.blood` reads each new painting in the frame of its load. The last ones come after a painting that the game freed.
    const clear = (await page.evaluate(() => window.paint.said)).filter((line) => line.endsWith('is clear before its picture comes')).map((line) => line.split(' is clear')[0])
    assert.deepEqual(clear, ['the wall', 'the creature', 'a bad painting', ...Array(12).fill('a new painting')], format)
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}

// The probe stops the game at a painting that is not clear, and `runNative` then fails.
if (existsSync(join(out, 'games', `labpaint.${libraries[system]}`))) {
  for (const seed of [1, 2]) {
    const frames = Array.from({ length: 30 }, () => [['step', 1], ['draw', 0]]).flat()
    await runNative('labpaint', [['open', seed, 2, 640, 360, 1, 0, 0, 0, 0], ['pace', -1], ...frames, ['event', ['probe', 1]], ['event', ['again', 10]], ...frames, ...frames], { gpu: true })
  }
} else console.log('the desktop host did not run: it needs native/build labpaint')
console.log('a painting is clear until it comes, the levels have the colors of the file, and a load leaves nothing')
