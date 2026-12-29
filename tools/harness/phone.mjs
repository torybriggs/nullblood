// The local server saves live summaries in device.jsonl. A benchmark has its own events.jsonl.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { newRecord } from '../lib/old.mjs'

export function samples(roots) {
  const found = new Set(), rows = []
  for (const root of new Set(roots)) {
    if (!existsSync(root)) continue
    for (const name of readdirSync(root, { recursive: true }).filter(f => /(?:device|events)\.jsonl$/.test(f))) {
      // The server can still be writing the last line.
      const body = readFileSync(join(root, name), 'utf8')
      for (const line of body.split('\n').slice(0, -1)) {
        if (!line || found.has(line)) continue
        found.add(line)
        const row = newRecord(JSON.parse(line))
        if (row.bench || row.status === 'part') continue
        if (/iPhone|iPad/i.test(row.agent ?? row.env?.browser ?? '')) rows.push(row)
      }
    }
  }
  return rows.sort((a, b) => a.time.localeCompare(b.time))
}

// Keep the phone workload separate. Use the latest main sample and repeats at the same revision.
export function reference(rows) {
  const plans = Object.groupBy(rows.filter(r => r.plan === 'main' && r.run), r => r.run)
  const mixed = new Set(Object.keys(plans).filter(id => {
    const run = plans[id]
    return run.some(r => r.commit !== run[0].commit || r.node?.error === 'the build changed during the run')
  }))
  const incomplete = new Set(Object.keys(plans).filter(id => {
    const plan = plans[id], total = plan.at(-1).of
    return total && new Set(plan.filter(r => r.status !== 'part').map(r => r.seq)).size < total
  }))
  const stable = rows.filter(r => r.plan === 'main' && !mixed.has(r.run) && !incomplete.has(r.run) && r.status !== 'part')
  const latest = stable.findLast(r => r.step === 'play' && r.status === 'ok' && r.quality === 'medium')
  if (!latest) return { label: 'No stable phone benchmark with medium quality' }
  const same = stable.filter(r => r.commit === latest.commit &&
    r.dirty === latest.dirty && r.agent === latest.agent && String(r.viewport) === String(latest.viewport))
  // Each game has its own play and tick range. Only combine repeats of that same range.
  const medium = same.filter(r => r.step === 'play' && r.quality === latest.quality && r.status === 'ok' &&
    r.data?.width === latest.data.width && r.data?.height === latest.data.height)
  const variants = new Map(medium.filter(r => r.run === latest.run).map(r => [r.target, r.variant]))
  const plays = medium.filter(r => variants.has(r.target) && r.variant === variants.get(r.target))
  const runs = new Set(plays.map(r => r.run))
  const hashes = same.filter(r => runs.has(r.run) && r.step === 'hash')
  const label = 'Phone · ' + latest.commit + (latest.dirty ? '+' : '') + ' · ' + latest.quality +
    (latest.variant ? ' · stored input plan · ' : ' · title screens only · ') +
    latest.data.width + '×' + latest.data.height + ' · ' + runs.size + (runs.size === 1 ? ' run · ' : ' runs · ') +
    (hashes.length ? hashes.filter(r => r.node?.same).length + '/' + hashes.length + ' hashes match Node' : 'no hash check') +
    (mixed.size ? ' · mixed builds omitted ' + mixed.size : '') +
    (incomplete.size ? ' · incomplete runs omitted ' + incomplete.size : '')
  const games = new Map()
  for (const r of plays) {
    const h = hashes.find(h => h.run === r.run && h.target === r.target)
    const group = games.get(r.target) ?? []
    group.push({ status: 'ok', ...r.data, stepsPerSecond: h?.data?.stepsPerSecond })
    games.set(r.target, group)
  }
  return { games, label }
}
