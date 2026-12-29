// The hash test of one game in its own thread. When the thread ends, the browser frees the memory of the game at once.
import { truth } from './truth.js'

onmessage = async ({ data: { game, bytes, options } }) => {
  try {
    const { loadGame } = await import(`/${game}/wasm.js`)
    postMessage({ run: await truth(loadGame, bytes, options) })
  } catch (e) { postMessage({ error: e.message }) }
}
