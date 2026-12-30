/** The `submit` of `loadGame` for a tool without a GPU: it draws nothing. But a game that says why it stops (`Gpu.stop`, command 31) stops here too. */
export function noGpu(memory, at, count) {
  const u = new Uint32Array(memory, at, count)
  for (let i = 0; i < count && u[i] >>> 8; i += u[i] >>> 8) {
    if ((u[i] & 255) === 31) throw Object.assign(Error(new TextDecoder().decode(new Uint8Array(memory, at + i * 4 + 8, u[i + 1]))), { told: true })
  }
}
