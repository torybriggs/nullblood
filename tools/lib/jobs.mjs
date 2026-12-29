// The jobs of a shared queue: `tools/cpu --list` and `tools/gpu --list` print them. It changes nothing.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const names = (folder) => { try { return readdirSync(folder) } catch { return [] } }
const text = (file) => { try { return readFileSync(file, 'utf8').trim() } catch { return '' } }
const since = (file) => { try { return statSync(file).mtimeMs } catch { return Date.now() } }
const job = (state, pid, from, tree = '') => ({ state, pid: Number(pid), seconds: Math.round((Date.now() - from) / 1000), tree })
const pidOf = (ticket) => ticket.split('-').at(-1)

/** `slots` is the folder with one folder for each job that runs. The jobs that wait have a file in `<slots>.queue`, in their order. */
export const processorJobs = (slots) => [
  ...names(slots).filter((n) => /^\d$/.test(n)).map((n) => job('runs', text(join(slots, n, 'pid')), since(join(slots, n, 'pid')), text(join(slots, n, 'home')))),
  ...names(`${slots}.queue`).filter((n) => !n.startsWith('.')).sort().map((n) => job('waits', pidOf(n), Number(n.split('-').at(-2)), text(join(`${slots}.queue`, n)))),
]
/** `lock` is the folder of the job, or of the group of captures, that has the GPU. */
export function gpuJobs(lock, queue = `${lock}.queue`) {
  const group = names(join(lock, 'share')), alone = text(join(lock, 'pid'))
  return [
    ...(group.length || !alone ? group : [alone]).map((pid) => job(group.length ? 'runs, capture' : 'runs, alone', pid, since(group.length ? join(lock, 'share', pid) : join(lock, 'pid')))),
    ...names(queue).filter((n) => !n.startsWith('.')).sort().map((n) => {
      const [kind, tree] = text(join(queue, n)).split('\n')
      return job(kind === 'share' ? 'waits, capture' : 'waits, alone', pidOf(n), since(join(queue, n)), tree)
    }),
  ]
}
/** Adds the command and, where the queue does not have it, the folder. A process that ended is not a job. */
function known({ tree, ...rest }) {
  const ask = (...list) => { try { return execFileSync(...list, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' } }
  const command = rest.pid ? ask('ps', ['-ww', '-o', 'command=', '-p', `${rest.pid}`]) : ''
  return command && { ...rest, tree: tree || ask('lsof', ['-a', '-p', `${rest.pid}`, '-d', 'cwd', '-Fn']).split('\nn')[1] || '?', command: command.replace(/^\/bin\/sh (.*?\/)?tools\/(cpu|gpu) (--share )?/, '') }
}

if (process.argv[1] === import.meta.filename) {
  const [kind, ...folders] = process.argv.slice(2)
  const jobs = folders.flatMap((f) => (kind === 'gpu' ? gpuJobs(f) : processorJobs(f))).map(known).filter(Boolean)
  for (const { state, pid, seconds, tree, command } of jobs) console.log(`${state.padEnd(14)} ${`${seconds} s`.padStart(7)}  ${`${pid}`.padStart(6)}  ${tree}\n${' '.repeat(33)}${command.slice(0, 160)}`)
  if (!jobs.length) console.log('No job runs or waits.')
}
