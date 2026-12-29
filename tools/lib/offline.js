// The service worker of the public copy: tools/pack writes it as `sw.js` with the list of files. The gallery starts it.
// With a network, each request goes to the network, as without this file. So an old file never replaces a new one.
// Without a network, the last complete copy answers. A copy is complete only if each file has the hash of the list.
/** The SHA-256 of each file. */
const FILES = {}
const VERSION = ''

// A server can have more than one copy, each in its own folder. So the name has the folder.
const mine = `nullblood-${new URL(registration.scope).pathname}-`, name = mine + VERSION
const at = (path) => new URL(path, registration.scope).href
const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Gets the files one after the other, so a game that starts at the same time keeps most of the network. */
async function copy() {
  const cache = await caches.open(name)
  for (const [path, hash] of Object.entries(FILES)) {
    const old = await caches.match(at(path)) // A file that did not change comes from the copy before.
    if (old && await hex(await old.clone().arrayBuffer()) === hash) { await cache.put(at(path), old); continue }
    const answer = await fetch(at(path), { cache: 'no-cache' })
    const bytes = await answer.arrayBuffer()
    if (!answer.ok || await hex(bytes) !== hash) throw Error(`${path} is not the file of this version`)
    // A new Response: the browser refuses a saved one that came through a redirect.
    await cache.put(at(path), new Response(bytes, { headers: { 'content-type': answer.headers.get('content-type') ?? '' } }))
  }
}

addEventListener('install', (e) => e.waitUntil(copy().then(skipWaiting, async (error) => { await caches.delete(name); throw error })))
// `ichor-` is the name of these copies from before 2026-12-29. The gallery in it says whose copy it is.
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(mine) ? key !== name : key.startsWith('ichor-') && (await (await caches.open(key)).keys()).some((r) => r.url === registration.scope)) await caches.delete(key)
  }
})()))
addEventListener('fetch', (e) => {
  const url = e.request.url.replace(/[?#].*$/, '').replace(/\/index\.html$/, '/')
  if (e.request.method !== 'GET' || !url.startsWith(registration.scope) || !(url.slice(registration.scope.length) in FILES)) return
  e.respondWith(fetch(e.request).catch(async (error) => {
    const saved = await (await caches.open(name)).match(url)
    if (saved) return saved
    throw error
  }))
})
