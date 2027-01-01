// A test waits for an event: `until`. On a full computer each step takes many times longer, so a fixed time gives a false fault.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
/** A PATH where the first `rm` of a lock stops after its files and before its folder, until another job has the lock. That job must hold it until `met()`: a look each 0.05 s can miss a short one. */
export function halfway(t, lock) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-halfway-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'rm'), `#!/bin/sh
PATH=\${PATH#*:} bad=0
for f; do
  case $f in -*) continue ;; esac
  if [ -f "$f/pid" ] && mkdir '${dir}/once' 2>/dev/null; then
    find "$f" -mindepth 1 -delete
    i=0; until [ -e '${lock}/pid' ] || [ $i -ge 1200 ]; do sleep 0.05; i=$((i + 1)); done
    : > '${dir}/met'
    rmdir "$f" || bad=1
  else rm -rf "$f" || bad=1; fi
done
exit $bad
`, { mode: 0o755 })
  return { path: `${dir}:${process.env.PATH}`, met: () => until(() => existsSync(join(dir, 'met'))) }
}
/** A PATH where a job stops at its first `mkdir` of this folder, until the test calls `go`. */
export function before(t, folder) {
  const dir = mkdtempSync(join(tmpdir(), 'nullblood-before-')), go = join(dir, 'go'), there = join(dir, 'there')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'mkdir'), `#!/bin/sh
PATH=\${PATH#*:}
if [ "$1" = '${folder}' ]; then
  : > '${there}'
  i=0; until [ -e '${go}' ] || [ $i -ge 1200 ]; do sleep 0.05; i=$((i + 1)); done
fi
exec mkdir "$@"
`, { mode: 0o755 })
  return { path: `${dir}:${process.env.PATH}`, there: () => until(() => existsSync(there)), go: () => writeFileSync(go, '') }
}
/** Use it only to show that something does NOT come: then a slow computer makes the test weaker, and never red. */
export const pause = (ms) => new Promise((go) => setTimeout(go, ms))
