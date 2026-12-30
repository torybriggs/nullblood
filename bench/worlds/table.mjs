#!/usr/bin/env node
// The middle of all runs in the file of bench/worlds/run.mjs, one row for each size: node bench/worlds/table.mjs FILE
import { readFileSync } from 'node:fs'

globalThis.addEventListener ??= () => {}  // The module is for a page
const { WORLDS } = await import('../../site/bench/worlds.js')

const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((line) => JSON.parse(line))
const middle = (list) => { const s = list.filter((x) => x !== undefined && x !== null).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : undefined }
const COLUMNS = {
  'start ms': [(r) => r.readyMs, 0], 'code ms': [(r) => r.openMs, 0], 'wasm MB': [(r) => r.wasmMb, 0], 'GPU MB': [(r) => r.gpuMb, 0], 'page MB': [(r) => r.process?.pageMb, 0],
  'tick ms': [(r) => r.tickMs, 3], 'no save': [(r) => r.tickNoSaveMs, 3], 'draw ms': [(r) => r.drawMs, 2], 'all: tick': [(r) => r.all?.tickMs, 2], 'all: draw': [(r) => r.all?.drawMs, 2],
  'frame p99': [(r) => r.crossing.frameMs.p99, 0], 'longest frame': [(r) => r.crossing.frameMs.max, 0], 'longest work': [(r) => r.crossing.cpuMs.max, 1], late: [(r) => r.crossing.droppedFrames, 0],
  'save letters': [(r) => r.crossing.save?.letters, 0], 'read ms': [(r) => r.crossing.save?.readMs, 1], refused: [(r) => r.crossing.save?.refused, 0],
}
const names = Object.keys(COLUMNS)
console.log(`| world | runs | ${names.join(' | ')} |\n| --- | ${'---: | '.repeat(names.length + 1)}`)
for (const [kind, { sizes, unit, shown = (n) => n }] of Object.entries(WORLDS)) {
  for (const size of [...new Set([...sizes, ...rows.filter((r) => r.kind === kind).map((r) => r.size)])].sort((a, b) => a - b)) {
    const all = rows.filter((r) => r.kind === kind && r.size === size)
    if (all.length) console.log(`| ${kind} ${shown(size)} ${unit} | ${all.length} | ${Object.values(COLUMNS).map(([get, digits]) => middle(all.map(get))?.toFixed(digits) ?? '').join(' | ')} |`)
  }
}
const wrong = rows.flatMap((r) => r.errors.map((e) => `${r.kind} ${r.size}: ${e}`))
if (wrong.length) console.log(`\n${wrong.length} errors:\n${[...new Set(wrong)].join('\n')}`)
