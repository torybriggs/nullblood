// The Worker of the public copy: docs/publish.md. It answers only for the clips. Cloudflare gives all other files without it.
// Cloudflare always sends a full file, and Safari plays a video only from a server that can send a part. So this sends the part.

export default {
  async fetch(request, env) {
    const full = await env.ASSETS.fetch(request)
    const [, from, to] = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/) ?? []
    // The browser has a part of an older clip. A part of the new one does not fit to it, so it gets the full file.
    const old = request.headers.get('if-range')
    if (old && (old.startsWith('W/') || ![full.headers.get('etag'), full.headers.get('last-modified')].includes(old))) return full
    if (full.status !== 200 || request.method !== 'GET' || !(from || to)) return full
    const bytes = await full.arrayBuffer(), size = bytes.byteLength // The largest clip has less than 5 MB.
    const start = from ? +from : Math.max(0, size - to), end = from && to ? Math.min(+to, size - 1) : size - 1
    const headers = new Headers(full.headers)
    headers.set('accept-ranges', 'bytes')
    headers.delete('content-length')
    if (start > end) {
      headers.set('content-range', `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }
    headers.set('content-range', `bytes ${start}-${end}/${size}`)
    return new Response(bytes.slice(start, end + 1), { status: 206, headers })
  },
}
