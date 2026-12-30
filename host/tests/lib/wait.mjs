// A test waits for an event: `until`. On a full computer each step takes many times longer, so a fixed time gives a false fault.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** The limit is only for a test that would never end. `tools/check` gives a file more time than this. */
export async function until(ok) {
  for (let i = 0; !ok(); i++) {
    assert.ok(i < 3000, `nothing came in 60 s: ${ok}`)
    await pause(20)
  }
}
/** A PATH where `head` needs 2 s, as on a full computer, for a test of a program that waits its turn. */
export function slow(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-slow-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'head'), '#!/bin/sh\nsleep 2.1\nPATH=${PATH#*:}; exec head "$@"\n', { mode: 0o755 })
  return `${dir}:${process.env.PATH}`
}
/** Use it only to show that something does NOT come: then a slow computer makes the test weaker, and never red. */
export const pause = (ms) => new Promise((go) => setTimeout(go, ms))
