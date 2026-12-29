// This `sw.js` removes the copy that works without a network, and then itself: tools/pack --online writes it.
addEventListener('install', () => skipWaiting())
// `ichor-` is the name of these copies from before 2026-12-29. Another folder of this server can have its own copy, which stays.
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(`nullblood-${new URL(registration.scope).pathname}-`) || (key.startsWith('ichor-') && (await (await caches.open(key)).keys()).some((r) => r.url === registration.scope))) await caches.delete(key)
  }
  await registration.unregister()
})()))
