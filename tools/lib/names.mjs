// The names of the functions in a WebAssembly module, and a report of a fault that has only their numbers.

/** The name of each function, at its number. A module without names gives an empty list. */
export function functionNames(bytes) {
  const [section] = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), 'name')
  const names = []
  if (!section) return names
  const all = new Uint8Array(section), text = new TextDecoder()
  let at = 0
  const number = () => { let n = 0, shift = 0, byte; do { byte = all[at++]; n += (byte & 127) * 2 ** shift; shift += 7 } while (byte > 127); return n }
  while (at < all.length) {
    const kind = all[at++], size = number(), end = at + size
    if (kind === 1) for (let left = number(); left; left--) { const index = number(), long = number(); names[index] = text.decode(all.subarray(at, at += long)) }
    at = end
  }
  return names
}

/** `text` with a name for each `function 12` of the report, or `wasm-function[12]` of a browser. */
export const readable = (text, names) => text.replace(/wasm-function\[(\d+)\]|\bfunction (\d+)\b/g, (all, a, b) => names[a ?? b]?.replace(/^blood\$([\w.]+)\$[0-9a-f]{32}/, '$1') ?? all)
