import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../..', import.meta.url))
/** Is this the checkout to which `tools/merge` brings the branches? It must stay clean, so nobody edits there. A plain clone is not one. */
export const takesMerges = (dir) => existsSync(join(dir, '.git/ichor-merge.log'))
export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.wav': 'audio/wav',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4',
}

// CSS sizes from docs/devices.md.
export const DEVICES = {
  phone: [382, 580, 3], 'phone-land': [594, 368, 3],
  'phone-large': [669, 743, 3], 'phone-large-land': [951, 537, 3],
  laptop: [1280, 720, 1], desktop: [1920, 1080, 1], 'desktop-hi': [2560, 1440, 1],
}

/** The games that a gallery page lists: each list of its data whose rows have an `id`. */
export const gamesOf = (gallery) => Object.values(JSON.parse(/data = (.*)<\/script>/.exec(gallery)[1])).filter(Array.isArray).flat().filter((row) => row.id)
