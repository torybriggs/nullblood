// What each part of the AFTERGLOW picture costs on this device, in the ride and after the finish. The game plays its stored ride.
// Each case changes the text of the shaders before the game starts, so one part of the picture goes away.
import { createCalibration } from './calibration.js'
import { openGame, percentiles } from './game.js'
import { momentOf, replay } from './replay.js'

const PLACES = [1590, 1675, 1700, 1760, 1830] // Ticks. The finish is at 1633, and the result screen comes after it.
const ROUNDS = 10, PICTURES = 4 // The GPU never rests in a round, so its clock stays up.

// The code stays in the shader, but no pixel runs it.
const NEVER = 'frame.time.x < -1.0'
const idle = (from) => [from, `if (!(${NEVER})) { return vec4f(0.1, 0.1, 0.1, 1); } ${from}`]

/** Each case: the changes [from, to] of the shaders, more page query, or a quality. */
export const PARTS = {
  all: {},
  'no-lamps': { code: [['min(u32(frame.time.z), 64)', '0u']] },
  '4-lamps': { code: [['min(u32(frame.time.z), 64)', 'min(u32(frame.time.z), 4u)']] },
  'no-particles': { code: [['let air = glow_of(look_of(i), in);', 'let air = vec4f(0);']] },
  'no-lamps-no-particles': { code: [['min(u32(frame.time.z), 64)', '0u'], ['let air = glow_of(look_of(i), in);', 'let air = vec4f(0);']] },
  'idle-glow': { code: [['let air = glow_of(look_of(i), in);', `var air = vec4f(0); if (${NEVER}) { air = glow_of(look_of(i), in); }`]] },
  'idle-sky': { code: [idle('let v = -in.view;\n  let p = v.xy / max(-v.z, 0.1);')] },
  'idle-land': { code: [idle('let ink = far_ink(in.data.x);\n  let code = i32(in.uv.y + 0.5);')] },
  'idle-surface': { code: [['surface_of(look_of(i), in, &s);', `if (${NEVER}) { surface_of(look_of(i), in, &s); }`]] },
  'plain-clouds': { code: [['fn painted(p: vec2f) -> f32 { return cloud_fbm(p, 4); }', 'fn painted(p: vec2f) -> f32 { return 0.0; }'], ['let draft = frame.params[3].x > 0.0;', 'let draft = true;']] },
  'no-shadow': { code: [['let last = i32(frame.sunlight.w);', 'let last = 0;']] },
  'no-detail': { code: [['surface_of(look_of(i), in, &s);', '']] },
  'no-sky-in-fog': { code: [['textureSampleLevel(sky_cube, sky_sampler, normalize(vec3f(d.x, max(d.y, 0.0) * 0.5 + 0.04, d.z)), 3).rgb', 'vec3f(1)']] },
  'no-light': { code: [['fn shade(v: Varying) -> Shaded {', 'fn shade(v: Varying) -> Shaded { if (v.clip.x > -1.0) { return Shaded(vec4f(0.1, 0.1, 0.1, 1), vec4f(0), 1); }']] },
  'fewer-pixels': { size: 0.67 },
  'almost-no-pixels': { query: 'scale=0.2' },
  low: { quality: 'low' },
}

/** Changes the shaders of a game that did not start yet. `found` counts the changes, because an old text changes nothing. */
function change(win, code, found) {
  const { prototype } = win.GPUDevice
  const make = prototype.createShaderModule
  prototype.createShaderModule = function (desc) {
    let text = desc.code
    for (const [i, [from, to]] of code.entries()) if (text.includes(from)) { found.add(i); text = text.replaceAll(from, to) }
    return make.call(this, { ...desc, code: text })
  }
}

export async function parts(name) {
  const { code = [], query = '', quality = 'medium', size } = PARTS[name]
  const found = new Set()
  const session = await openGame('afterglow', `seed=1&paused&readback=1&quality=${quality}&${query}`, (win) => change(win, code, found))
  try {
    const { nullblood } = session
    await nullblood.settled
    if (found.size !== code.length) throw Error(`${name}: ${code.length - found.size} changes do not fit the shaders of this build`)
    const player = replay(session, momentOf('afterglow'))
    const calibration = createCalibration(session.device)
    if (size) for (let i = 0; i < 600 && nullblood.pace(40) > size; i++);
    const places = {}
    for (const place of PLACES) {
      await player.draws(place)
      const wall = [], gpu = []
      if (calibration) calibration.times.length = 0
      let previous
      for (let i = 0; i < ROUNDS; i++) {
        const from = performance.now()
        for (let k = 0; k < PICTURES; k++) nullblood.draw()
        await nullblood.idle()
        if (i > 1) wall.push((performance.now() - from) / PICTURES)
        const { gpuMs } = nullblood.perf()
        if (gpuMs?.scene !== undefined && gpuMs !== previous) { previous = gpuMs; if (i > 1) gpu.push(gpuMs.scene) }
        if (i % 3 === 2) await calibration?.run()
      }
      places[place] = { pictureMs: percentiles(wall), sceneMs: percentiles(gpu), calibrationMs: calibration && percentiles(calibration.times), finished: nullblood.state().finished }
    }
    const { width, height } = session.win.document.querySelector('canvas')
    return { data: { places, renderScale: nullblood.perf().renderScale, width, height, messages: session.messages() }, errors: [...nullblood.errors] }
  } finally { await session.close() }
}
