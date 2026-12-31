// The run in the storage of the browser. A step can end its page, and a phone can stop a page, so the next page reads the run here and goes on with it.
const KEY = 'nullblood-bench'
const MINUTE = 60_000

/** `seconds`: the longest time until the next save. A step can need minutes, and then its page ends. */
export function save(run, seconds = 0) {
  run.until = Date.now() + seconds * 1000 + MINUTE
  localStorage.setItem(KEY, JSON.stringify(run))
}
/** This tab has the run now. */
export const take = (run) => sessionStorage.setItem(KEY, run.id)
export function drop() { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY) }

/** The run that is not complete, if it is not too old. */
export function unfinished() {
  const run = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  return run && !run.done && Date.now() < run.until + 10 * MINUTE ? run : undefined
}
/**
 * True if the test, or a browser that stopped the page, opened this page. Then it goes on with no question. Safari says `navigate`
 * for a page that it stopped, so the tab and the time tell it. A person who opens the link later gets the choice.
 */
export const goesOn = (run, navigation) => navigation === 'reload' || sessionStorage.getItem(KEY) === run.id && Date.now() < run.until
