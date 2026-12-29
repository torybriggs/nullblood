// The limits of `tools/budget`, its saved reference, and what a measurement means.
export const REFERENCE = '561d642d', LIMIT_MS = 3.2
export const LIMITS = { title: 1.2, valley: 2.4, run: 6.2, camp: 3.9 }
/** The shimmer of the reference, and the hash of the `tools/clear` that measured it. */
export const CLEAR = '25ba483d4a9a', SHIMMER = { title: 0.82, valley: 1.94, run: 4.73, camp: 2.21 }
/** ms of the reference in each view (WebKit, M3 Max, 1902x1074, 2026-12-29 01:59, in a quiet window). */
export const TIMES = { title: 2.80, start: 2.77, run: 2.55, camp: 2.54, hand: 2.48, lake: 2.42, night: 2.12 }
const SLOW = 1.1

/** Is a view above the limit? One run can say so by chance. */
export const again = (run) => Object.values(run).some(({ now }) => now > LIMIT_MS)

/**
 * `runs` are one or two runs, one after the other: `{ view: { now, reference } }`. Gives `{ slow, above }`.
 * `slow` has the views where the reference took more than 10 % above its saved time: the Mac was slow, and the run says nothing.
 * `above` has the views above the limit in each run.
 */
export function judge(runs, saved = TIMES) {
  const views = Object.keys(runs[0])
  const slow = views.filter((v) => runs.some((run) => run[v].reference > saved[v] * SLOW))
  const above = slow.length ? [] : views.filter((v) => runs.every((run) => run[v].now > LIMIT_MS))
  return { slow, above }
}
