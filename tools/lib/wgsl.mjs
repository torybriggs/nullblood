// A WGSL fault in the words of the person who wrote the shader: `openGame` gives it in place of the fault that comes after it.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './files.mjs'

/** The Blood files with this line of code, as `games/x/look.blood:12`. The engine joins the shaders, so the line of the compiler is not the line in the file. */
export function placesOf(line, folders) {
  const files = folders.flatMap((dir) => readdirSync(join(root, dir), { recursive: true }).filter((f) => f.endsWith('.blood')).map((f) => join(dir, f)))
  return files.flatMap((f) => readFileSync(join(root, f), 'utf8').split('\n').flatMap((text, i) => text.trim() === line ? [`${f}:${i + 1}`] : []))
}

/** An error with one clear text and no stack, if a shader did not compile. `errors` are the messages of the page: `shader "scene" 454:18 error: ...` and the line of code below it. */
export function shaderFault(errors, folders = ['games', 'engine']) {
  const faults = [...new Set(errors)].flatMap((text) => {
    const [, name, message, line] = /^shader "([^"]*)" \d+:\d+ error: (.*)\n\s*(.*)$/s.exec(text) ?? []
    if (!line) return []
    const at = placesOf(line, folders)
    return [`  ${at.length && at.length < 4 ? at.join(' or ') : `shader "${name}"`}: ${message.trim()}\n    ${line}`]
  })
  if (!faults.length) return undefined
  const e = Error(`A shader does not compile:\n${faults.join('\n')}`)
  e.stack = e.message
  return Object.assign(e, { shader: true })
}
