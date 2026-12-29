// The Worker of the public copy sends a part of a clip, because Safari needs that. A false file server takes the place of Cloudflare.
import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../../tools/cloudflare/clips.js'

const env = { ASSETS: { fetch: async (request) => new URL(request.url).pathname === '/a.mp4'
  ? new Response('0123456789', { headers: { 'content-type': 'video/mp4', etag: '"x"' } }) : new Response('no', { status: 404 }) } }
const ask = (range, path = 'a.mp4', more = {}) => worker.fetch(new Request(`https://x.example/${path}`, { headers: range ? { range, ...more } : {} }), env)

test('a clip comes in the part that the browser asks for', async () => {
  for (const [range, text, place] of [['bytes=0-1', '01', '0-1/10'], ['bytes=4-', '456789', '4-9/10'], ['bytes=-3', '789', '7-9/10'], ['bytes=8-99', '89', '8-9/10']]) {
    const answer = await ask(range)
    assert.equal(answer.status, 206)
    assert.equal(answer.headers.get('content-range'), `bytes ${place}`)
    assert.equal(answer.headers.get('content-type'), 'video/mp4')
    assert.equal(await answer.text(), text)
  }
})

test('without a correct range, the answer is the full file or the error of the server', async () => {
  for (const range of [undefined, 'bytes=-', 'bytes=0-1,4-5', 'lines=1-2']) assert.equal(await (await ask(range)).text(), '0123456789')
  assert.equal((await ask('bytes=10-')).status, 416)
  assert.equal((await ask('bytes=0-1', 'b.mp4')).status, 404)
})

test('a part of an older clip does not get a part of the new one', async () => {
  for (const [mark, status] of [['"x"', 206], ['"old"', 200], ['W/"x"', 200]]) assert.equal((await ask('bytes=5-', 'a.mp4', { 'if-range': mark })).status, status)
})
