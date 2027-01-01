// The service worker of the public copy: tools/pack writes it as `sw.js` with the list of files. The gallery starts it.
// With a network, each request goes to the network, as without this file. So an old file never replaces a new one.
// Without a network, the last complete copy answers. A copy is complete only if each file has the hash of the list.
// A page that is open while a new copy comes still asks for its own files, so the copy before stays until no such page is open. There are never more than two.
/** The SHA-256 of each file. */
const FILES = {}
/** The bytes of all files. */
const SIZE = 0
const VERSION = ''

// A server can have more than one copy, each in its own folder. So the name has the folder.
const mine = `nullblood-${new URL(registration.scope).pathname}-`, name = mine + VERSION
const at = (path) => new URL(path, registration.scope).href
const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Only a copy that is not complete has this entry. */
const UNFINISHED = at('unfinished')
/** The names of the other complete copies, the newest last. */
async function earlier() {
  const names = (await caches.keys()).filter((key) => key.startsWith(mine) && key !== name)
  const whole = await Promise.all(names.map(async (key) => !await (await caches.open(key)).match(UNFINISHED)))
  return names.filter((_, i) => whole[i])
}
/** Deletes each other copy of this folder that `kept` does not have. */
const remove = async (kept) => { for (const key of await caches.keys()) if (key.startsWith(mine) && key !== name && !kept.includes(key)) await caches.delete(key) }

/** Gets the files one after the other, so a game that starts at the same time keeps most of the network. */
async function copy() {
  await remove((await earlier()).slice(-1))
  // Without room for a second copy, the one before stays as it is, and nothing downloads for no use.
  const { quota, usage } = await navigator.storage?.estimate?.() ?? {}
  if (quota - usage < SIZE) throw Error('there is no room for the copy')
  const cache = await caches.open(name)
  await cache.put(UNFINISHED, new Response(''))
  for (const [path, hash] of Object.entries(FILES)) {
    const old = await caches.match(at(path)) // A file that did not change comes from the copy before.
    if (old && await hex(await old.clone().arrayBuffer()) === hash) { await cache.put(at(path), old); continue }
    const answer = await fetch(at(path), { cache: 'no-cache' })
    const bytes = await answer.arrayBuffer()
    if (!answer.ok || await hex(bytes) !== hash) throw Error(`${path} is not the file of this version`)
    // A new Response: the browser refuses a saved one that came through a redirect.
    await cache.put(at(path), new Response(bytes, { headers: { 'content-type': answer.headers.get('content-type') ?? '' } }))
  }
  await cache.delete(UNFINISHED)
}

addEventListener('install', (e) => e.waitUntil(copy().then(skipWaiting, async (error) => { await caches.delete(name); throw error })))
// `ichor-` is the name of these copies from before 2026-12-29. The gallery in it says whose copy it is.
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('ichor-') && (await (await caches.open(key)).keys()).some((r) => r.url === registration.scope)) await caches.delete(key)
})()))

/** A page asks for one of these only when it starts. So its page is from this version. */
const START = /^(host\.\w+\/main|site\/gallery\.\w+)\.js$/
/** No event says that the last page of the version before went away. So each page that starts looks for others, and the copy before goes if there are none. */
async function tidy(id) {
  const pages = await clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (pages.every((page) => page.id === id || !page.url.startsWith(registration.scope))) await remove([])
}
addEventListener('fetch', (e) => {
  const url = e.request.url.replace(/[?#].*$/, '').replace(/\/index\.html$/, '/'), path = url.slice(registration.scope.length)
  if (e.request.method !== 'GET' || !url.startsWith(registration.scope) || path.endsWith('.mp4')) return
  if (START.test(path) && path in FILES) e.waitUntil(tidy(e.clientId))
  e.respondWith(fetch(e.request).catch(async (error) => {
    // Only a page of the version before asks for a name that is not in the list.
    const from = path in FILES ? name : (await earlier()).at(-1), saved = from && await (await caches.open(from)).match(url)
    if (saved) return saved
    throw error
  }))
})
