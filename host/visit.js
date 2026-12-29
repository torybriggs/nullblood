// The inputs of a visit in small records, so that `tools/phone --replay` can play the same visit again on our Mac.
// Only a page of our own address sends them: `tools/pack` takes the address away.

/** Most events of one record. A beacon has room for 64 KB, and an event has 40 characters at most. */
const PART = 1000

/** A finger that only moves is `[tick, id, x, y]`: its size of the page is the one of the event before it. All other events stay as they are. */
export function pack(events) {
  const last = new Map()
  return events.map((e) => {
    if (e.length !== 7) return e
    const [tick, id, x, y, width, height, down] = e, size = [width, height, down].join()
    if (last.get(id) === size) return [tick, id, x, y]
    last.set(id, size)
    return e
  })
}

/** The events of one `pack`. */
export function unpack(events) {
  const last = new Map()
  return events.map((e) => {
    if (e.length === 7) last.set(e[1], e.slice(4))
    return e.length === 4 ? [...e, ...last.get(e[1])] : e
  })
}

/** The records for the events after the first `known`. The first value is `controls.log()`. `start` is what the game got at its start: only the first part has it. */
export function* records({ seed, events: all }, known, { start, ...begin }) {
  for (let from = known; from < all.length; from += PART) {
    const events = all.slice(from, from + PART)
    yield { source: 'inputs', ...begin, seed, ...(from ? {} : { start }), from, to: from + events.length, events: pack(events) }
  }
}
