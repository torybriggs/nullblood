// The player leaves the page: a link, the back button, or a frame that its parent removes.
// Safari keeps the GPU memory and the audio thread of such a page, so the page gives them back.
// A return from the page cache starts the game again.

let left = false
const held = []

addEventListener('pagehide', () => {
  left = true
  for (const free of held.splice(0).reverse()) {
    try { free() } catch (e) { console.error(e) } // One failure must not keep the rest.
  }
})
addEventListener('pageshow', () => { if (left) location.reload() })

export const hasLeft = () => left

/** Runs `free` when the player leaves, last first. If the player left already, it runs now. */
export function onLeave(free) { if (left) free(); else held.push(free) }

/** Waits for a step of the start. After a leave it never ends, so the steps behind it do not run and report nothing. */
export async function here(step) {
  try {
    const value = await step
    if (!left) return value
  } catch (e) { if (!left) throw e }
  return new Promise(() => {})
}
