// The saves of the desktop host, `native/src/save.c`. This program uses only temporary folders:
// CFFIXED_USER_HOME gives the system another home, so it never sees the saves of a person.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { root } from '../../tools/lib/files.mjs'

const mac = join(homedir(), '.cache/ichor/native/mac'), sdl = join(mac, 'sdl'), skip = !existsSync(join(sdl, 'SDL3.framework')) && 'no SDL: see native/README.md'
const top = mkdtempSync(join(tmpdir(), 'nullblood-saves-')), program = join(top, 'program')
after(() => rmSync(top, { recursive: true, force: true }))
if (!skip) {
  writeFileSync(join(top, 'main.c'), `#include "save.h"
#include "host.h"
#include "surface.h"
#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
void host_fail(const char *format, ...) { va_list all; va_start(all, format); vprintf(format, all); va_end(all); }
bool surface_calm(void) { return false; }
int main(int count, char **words) {
    if (!strcmp(words[1], "reject")) save_reject(words[2]);
    if (!strcmp(words[1], "write")) { save_put(words[2], words[3]); save_flush(); }
    if (!strcmp(words[1], "full")) { // The folder refuses files until both games have a text. A game that starts again gets its own.
        for (int i = 2; i < 6; i += 2) { save_put(words[i], words[i + 1]); save_flush(); }
        for (int i = 2; i < 6; i += 2) printf("%s", save_read(words[i]));
        chmod(words[6], 0755);
        save_flush();
        return 0;
    }
    char *text = save_read(words[2]);
    printf("%s", text ? text : "none");
}\n`)
  execFileSync('clang', ['-std=gnu11', '-I', join(root, 'native/src'), '-I', join(mac, 'wgpu/include'), '-F', sdl, join(top, 'main.c'), join(root, 'native/src/save.c'), '-framework', 'SDL3', `-Wl,-rpath,${sdl}`, '-o', program])
}
let nth = 0
/** The home of a new player, and what the program does there. */
function home() {
  const at = join(top, `home${nth++}`), data = join(at, 'Library/Application Support'), saves = join(data, 'Nullblood')
  mkdirSync(data, { recursive: true })
  return {
    saves, run: (...words) => execFileSync(program, words, { env: { ...process.env, CFFIXED_USER_HOME: at }, encoding: 'utf8' }),
    all: () => Object.fromEntries(readdirSync(saves).sort().map((f) => [f, readFileSync(join(saves, f), 'utf8')])),
  }
}

test('a save comes back, and one that stops the game goes beside it', { skip }, () => {
  const { run, all } = home()
  assert.equal(run('read', 'kite'), 'none')
  assert.equal(run('write', 'kite', 'best=5\n'), 'best=5\n')
  assert.equal(run('read', 'kite'), 'best=5\n')
  assert.equal(run('reject', 'kite'), 'none')
  assert.deepEqual(all(), { 'kite.refused': 'best=5\n' })
})

test('a disk that is full keeps the save of each game, and no game gets the save of another', { skip }, () => {
  const { run, all, saves } = home()
  run('read', 'kite')
  chmodSync(saves, 0o555)
  assert.equal(run('full', 'kite', 'best=2\n', 'gilt', 'best=30\n', saves), 'best=2\nbest=30\n')
  assert.deepEqual(all(), { 'gilt.save': 'best=30\n', 'kite.save': 'best=2\n' })
})
