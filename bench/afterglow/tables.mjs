// The numbers of result.json as tables of Markdown, and the one place that makes a mean and a worst place from them.

export const STEPS = ['ultra', 'high', 'medium', 'low']
export const bytes = (files) => Object.values(files ?? {}).reduce((a, b) => a + b, 0)

/** `{ browser, size, quality, original, port }` for each case. A game has `mean(key)`, `worst(key)` and its rows. */
export function read(data) {
  const game = (one) => one?.rows && {
    ...one, mean: (key) => one.rows.reduce((a, r) => a + r[key], 0) / one.rows.length,
    worst: (key) => one.rows.reduce((a, r) => (r[key] > a[key] ? r : a)),
  }
  return Object.entries(data.cases).map(([name, one]) => {
    const [browser, size, quality] = name.split(' ')
    return { name, browser, size, quality, original: game(one.original), port: game(one.port) }
  })
}

export function printTables(data) {
  const line = (...cells) => console.log('| ' + cells.join(' | ') + ' |')
  const head = (...cells) => { line(...cells); line(...cells.map((_, i) => (i < 2 ? '---' : '---:'))) }
  head('Case', 'Game', 'Picture ms, mean', 'Picture ms, worst place', 'Ride ms, mean', 'Main thread ms', 'All processes ms', 'Draw calls', 'Triangles', 'GPU memory MB')
  for (const one of read(data)) for (const name of ['original', 'port']) {
    const g = one[name]
    if (!g) continue
    const worst = g.worst('pictureMs')
    line(one.name, name, g.mean('pictureMs').toFixed(2), `${worst.pictureMs.toFixed(2)} ${worst.place}`, g.mean('rideMs').toFixed(2), g.mean('cpuMs').toFixed(2),
      g.rows[0].processesMs ? g.mean('processesMs').toFixed(2) : '-', g.mean('calls').toFixed(0), g.mean('triangles').toFixed(0) + (g.rows.some((r) => r.indirect) ? ' + indirect' : ''), g.gpuMemoryMB)
  }
  console.log()
  for (const one of read(data)) if (one.port?.edges && one.original?.edges) console.log(`${one.name}: soft edges, original ${one.original.edges}, port ${one.port.edges}; 3D picture, original ${one.original.drawn.join('x')}, port ${one.port.drawn.join('x')}`)
  for (const [name, s] of Object.entries(data.start ?? {})) console.log(`${name}: first picture in its default look ${s.firstPictureMs} ms, on the second visit ${s.warmPictureMs ?? '-'} ms, download ${(bytes(s.files) / 1000).toFixed(1)} kB`)
}
