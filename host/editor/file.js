// The file of a level on our own server, which reads and saves it (`tools/serve --edit`). With no such server: `local.js`.

const stampOf = (answer) => answer.ok && answer.headers.get('content-type')?.includes('json')

/** `undefined`: the server has no editor. */
export async function createFile(ed, { name }) {
  const address = `/level/${ed.name}/${name}`
  const read = async () => {
    try {
      const answer = await fetch(address)
      return stampOf(answer) ? await answer.json() : undefined
    } catch {} // No network, or a copy on another site.
  }
  let disk = await read()
  if (!disk) return
  let saved = disk.text

  let checking = false, again = false
  async function compare() {
    const old = disk.stamp
    const fresh = await read()
    // A hand that pulls a thing, or a name that is not complete, goes first.
    while (ed.busy() && ed.file === file) await new Promise((resolve) => setTimeout(resolve, 100))
    // The answer can be older than a save of this page, or a person opened another level in the meantime.
    if (!fresh || fresh.stamp === disk.stamp || old !== disk.stamp || ed.file !== file) return
    if (file.isNew()) { file.conflict = true; file.note = 'The file changed on the disk, and you changed the level here.' } else file.take(fresh)
    ed.touch()
  }

  const file = {
    text: saved,
    /** The path in the repository. */
    path: disk.file,
    note: '', // What a person must know: a conflict or a fault.
    conflict: false,
    isNew: () => ed.level && ed.level.text() !== saved,
    async save() {
      const now = ed.level.text()
      file.note = ''
      const answer = await fetch(address, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: now, stamp: disk.stamp }) })
        .catch(() => undefined)
      if (answer?.ok) { disk = { ...disk, ...await answer.json(), text: now }; saved = now } else {
        file.conflict = answer?.status === 409
        file.note = answer ? await answer.text() : 'The server does not answer. Your work is still here: copy the text.'
      }
      ed.touch()
      return !!answer?.ok
    },
    /** The file on the disk changed: an agent or a person wrote it. With no new work here, the editor takes it. */
    async check() {
      again = true
      if (checking) return // The loop below looks one more time.
      checking = true
      while (again) { again = false; await compare() }
      checking = false
    },
    async take(fresh) {
      const next = fresh ?? await read() ?? disk
      if (ed.file !== file) return
      disk = next
      saved = disk.text
      file.note = ''
      file.conflict = false
      ed.level.replace(saved)
      ed.touch()
    },
    async keep() {
      const next = await read() ?? disk
      if (ed.file !== file) return false
      disk = next
      file.conflict = false
      return file.save()
    },
  }
  return file
}
