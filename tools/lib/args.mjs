// Options for a tool. The comment at the top of the tool is its help text, so there is one text to keep.
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export function help(url) {
  const lines = readFileSync(fileURLToPath(url), 'utf8').split('\n').slice(1)
  return lines.slice(0, lines.findIndex(l => !l.startsWith('//'))).map(l => l.slice(3)).join('\n')
}

/** Names for the ticks of the pictures that a person can try. `--shots` is the one in all tools. */
const MOMENTS = ['shot', 'frames', 'at', 'ticks']

/** `parseArgs` for the tool at `url`. `--help` prints the help. An unknown option prints one line, the options and no stack. */
export function args(url, config) {
  const options = config.options ?? {}
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(help(url))
    process.exit(0)
  }
  try { return parseArgs(config) } catch (e) {
    const tool = relative(join(import.meta.dirname, '../..'), fileURLToPath(url)), old = /^Unknown option '--(\w+)'/.exec(e.message)?.[1]
    if (options.shots && MOMENTS.includes(old)) {
      console.error(`${tool}: there is no --${old}. The ticks of the pictures are --shots in each tool, for example --shots 60,120`)
      process.exit(2)
    }
    console.error(`${tool}: ${e.message.split('. To specify')[0]}. Options: ${Object.keys(options).map(o => '--' + o).join(' ')}. Try ${tool} --help`)
    process.exit(2)
  }
}
