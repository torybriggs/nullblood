// A phone lowers the clock of its GPU when the load is small. Then a GPU time in ms does not show the work.
// This is a fixed piece of GPU work. Its time shows the clock at that moment, so `gpu ms / calibration ms` shows the work.
import { round } from './game.js'

const SHADER = `@group(0) @binding(0) var<storage, read_write> out: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  var v = vec4f(f32(id.x), 1.0, 2.0, 3.0) * 0.001;
  for (var i = 0; i < 1024; i++) { v = fract(v * 1.37 + v.yzwx * 0.71 + 0.13); }
  out[id.x] = v;
}`
const GROUPS = 256

/** `run()` sends the work one time, after all earlier work. `times` gets the ms of each finished one. Undefined without `timestamp-query`. */
export function createCalibration(device) {
  if (!device.features.has('timestamp-query')) return undefined
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SHADER }) } })
  const storage = device.createBuffer({ size: GROUPS * 64 * 16, usage: GPUBufferUsage.STORAGE })
  const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: storage } }] })
  const querySet = device.createQuerySet({ type: 'timestamp', count: 2 })
  const resolved = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC })
  const readable = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
  const times = []
  let busy = false
  async function run() {
    if (busy) return
    busy = true
    await device.queue.onSubmittedWorkDone() // Alone on the GPU. Work at the same time would make it slower.
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass({ timestampWrites: { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.dispatchWorkgroups(GROUPS)
    pass.end()
    encoder.resolveQuerySet(querySet, 0, 2, resolved, 0)
    encoder.copyBufferToBuffer(resolved, 0, readable, 0, 16)
    device.queue.submit([encoder.finish()])
    try {
      await readable.mapAsync(GPUMapMode.READ)
      const [from, to] = new BigUint64Array(readable.getMappedRange())
      times.push(round(Number(to - from) / 1e6))
      readable.unmap()
      busy = false
    } catch { /* The device is gone. */ }
  }
  return { run, times }
}
