// Decodes the pictures that come during play, in a worker. WebKit decodes in the thread that asks: a picture of 4620 x 2600 stopped the page
// for 114 ms, and one of 1024 x 928 for 14 ms (Apple M3 Max). With a worker the page stops for less than 2 ms, and the texels are the same.
// A copy from a decoded picture costs WebKit time for the full picture, also if it takes some rows only. So the worker cuts the rows too.

const PLAIN = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }

/** Decodes a picture file at the size `width` x `height`. */
export async function decoded(file, { width, height }) {
  const whole = await createImageBitmap(file, PLAIN)
  if (whole.width === width && whole.height === height) return whole
  whole.close()
  return createImageBitmap(file, { ...PLAIN, resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
}

/** The side of the worker. It has one picture at a time. `send(message, transfer)` answers the page. */
export function createCutter(send) {
  let whole
  return async ({ file, size, y, rows, end }) => {
    try {
      if (file) {
        whole?.close()
        whole = undefined
        whole = await decoded(file, size)
        send({})
      } else if (end) {
        whole?.close()
        whole = undefined
      } else if (rows === whole.height) {
        const part = whole
        whole = undefined
        send({ part }, [part])
      } else {
        const part = await createImageBitmap(whole, 0, y, whole.width, rows, PLAIN)
        send({ part }, [part])
      }
    } catch (e) { send({ error: e.message }) }
  }
}

/** A decoded picture of the page itself. */
const here = (image) => ({ rows: async (y) => ({ source: image, y, close() {} }), close: () => image.close() })

/** One worker, with one question at a time. After its end, each question fails at once. */
function start(onError) {
  const worker = new Worker(new URL('./cutter.js', import.meta.url), { type: 'module' })
  let answer, ended
  const stop = (message) => { ended = Error(message); worker.terminate(); answer?.reject(ended) }
  worker.onmessage = ({ data }) => { if (data.error) answer.reject(Error(data.error)); else answer.resolve(data.part) }
  worker.onerror = () => {
    console.warn('The worker for pictures stopped (cutter.js). The page decodes them now, and the game can stop for a moment.')
    onError()
    stop('the worker for pictures stopped')
  }
  return {
    async ask(message) {
      if (ended) throw ended
      answer = Promise.withResolvers()
      worker.postMessage(message)
      return answer.promise
    },
    tell: (message) => worker.postMessage(message),
    stop,
  }
}

/**
 * The side of the page. `open(file, size)` gives a picture. `rows(y, count)` gives some of its rows: `source` has them from its row `y`. Close each
 * of them, and close the picture before you open the next one. The worker starts with the first picture, so a game with none pays nothing.
 */
export function createLate() {
  let worker, broken = !globalThis.Worker // Then the page decodes the pictures itself.
  return {
    async open(file, { width, height }) {
      const size = { width, height }, mine = broken ? undefined : worker ??= start(() => { broken = true })
      let own // The picture that the page decoded: there is no worker, or it stopped in the middle.
      const instead = async (e) => { if (!broken) throw e; own = here(await decoded(file, size)) }
      await (mine ? mine.ask({ file, size }).catch(instead) : instead())
      return {
        async rows(y, rows) {
          const part = own ? undefined : await mine.ask({ y, rows }).catch(instead)
          return part ? { source: part, y: 0, close: () => part.close() } : own.rows(y)
        },
        close: () => { if (own) own.close(); else mine.tell({ end: true }) },
      }
    },
    /** Stops the worker, also in the middle of a picture. The next picture starts a new one. */
    end: () => { worker?.stop('the game started again'); worker = undefined },
  }
}
