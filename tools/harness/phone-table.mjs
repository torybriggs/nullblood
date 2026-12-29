// `tools/phone --table`: the newest visit of each game on the phone as a Markdown table, from the rows of device.jsonl. A visit of the test page does not count.
import { execFileSync } from 'node:child_process'
import { root } from '../lib/files.mjs'
import { local } from '../lib/visits.mjs'

const SHORT = 0.3 // min. The test page opens a game for a shorter time, and its oldest rows do not say so.
const LOG = 40 // `late` in host/telemetry.js has the latest 40 late frames only.
const PAIR = 50 // ms. A late frame and the early one after it take two frames: Safari makes such a pair at a tap, also on an empty page.

const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1]
const spread = (list) => [...new Set([Math.min(...list), Math.max(...list)].map((x) => x.toFixed(2)))].join(' to ')

/** The numbers of one visit from its rows. */
export function visit(rows) {
  const all = rows.toSorted((a, b) => a.frames - b.frames), last = all.at(-1), { env } = last
  // Each row has the end of the list, so a frame can be in many rows. Its row can have no next frame yet, and a later row has it.
  const late = new Map(all.flatMap((r) => r.late ?? []).map((f) => [f.at, f]))
  const lost = all.some((r, i) => r.late?.length === LOG && !(all[i - 1]?.late ?? []).some((f) => f.at === r.late[0].at) && r.late[0].at > (all[i - 1]?.late?.at(-1)?.at ?? 0))
  const full = all.filter((r) => r.cpuMs?.n >= 300), cpu = (full.length ? full : [last]).map((r) => r.cpuMs)
  const load = last.loadMs?.frame && last.loadMs, sizes = all.map((r) => r.renderScale).filter(Boolean)
  return {
    game: env.game, session: last.session, time: all[0].time, build: last.build, minutes: last.playMinutes, frames: last.frames,
    known: all.some((r) => r.late), late: late.size, own: [...late.values()].filter((f) => f.ms + f.next >= PAIR).length, atLeast: lost,
    cpu: [middle(cpu.map((c) => c.p50)), Math.max(...cpu.map((c) => c.p99))],
    first: load ? load.frame - (load.hidden ?? 0) : undefined, wait: load?.pipelines - load?.open,
    screen: env.width * env.height > 2e6 ? 'large' : 'small', wide: env.width > env.height,
    flat: all.some((r) => r.gpuMs?.['2D HUD'] !== undefined) && !all.some((r) => r.gpuMs?.scene !== undefined), size: last.sceneWidth ? [last.sceneWidth, last.sceneHeight] : undefined, scale: sizes.length ? spread(sizes) : undefined,
  }
}

/** The newest visit of each game that was long enough. `rows` are the rows of the phone with no test page (`samples` in phone.mjs). */
export function newest(rows) {
  const visits = Object.values(Object.groupBy(rows.filter((r) => r.source === 'device' && r.env.game), (r) => r.session)).map(visit).filter((v) => v.minutes >= SHORT)
  return Object.values(Object.groupBy(visits, (v) => v.game)).map((list) => ({ ...list.toSorted((a, b) => a.time.localeCompare(b.time)).at(-1), visits: list.length, total: list.reduce((sum, v) => sum + v.minutes, 0) }))
}

/** `main` when the visit started. The build can be older. */
const commit = (time) => execFileSync('git', ['log', 'main', '--first-parent', '-1', '--format=%h', `--before=${time}`], { cwd: root, encoding: 'utf8' }).trim()
const part = (n, v) => !v.known ? '-' : `${v.atLeast ? '≥ ' : ''}${n} (${(100 * n / v.frames).toFixed(1)} %)`

export function table(rows) {
  const line = (v) => [
    v.game, local(v.time).slice(5), commit(v.time) + (v.build ? `, build ${v.build.slice(0, 8)}` : ''), `${v.minutes.toFixed(1)} (${v.visits}, ${v.total.toFixed(1)})`, part(v.late, v), part(v.own, v),
    v.flat ? '2D' : v.size ? `${v.size.join(' × ')}, ${v.scale}` : v.scale ?? '-', v.cpu.map((x) => x.toFixed(1)).join(' / '),
    v.first ? `${(v.first / 1000).toFixed(1)}${v.wait > 400 ? ' new' : ''}` : '-', `${v.screen}, ${v.wide ? 'landscape' : 'portrait'}`,
  ]
  const head = ['Game', 'Start', '`main` then', 'Minutes (visits, all)', 'Late', 'Late, no pair', '3D picture, scale', 'Processor p50 / p99, ms', 'First picture, s', 'Screen']
  const order = (v) => `${v.game.startsWith('lab')}${v.game}`
  return [head, head.map(() => '---'), ...newest(rows).sort((a, b) => order(a).localeCompare(order(b))).map(line)].map((cells) => `| ${cells.join(' | ')} |`).join('\n')
}
