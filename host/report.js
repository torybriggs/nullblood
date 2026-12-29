// The button "report this moment", only on our own test address: `tools/pack` takes the address away, so a public copy never
// loads this file. It loads after the first picture. A tap stops the game, keeps the picture, and asks for a note. The picture
// is at the bottom, where the keyboard of a phone comes. The report has all inputs from the start of the page, so
// `tools/reports play` runs the same game again, tick by tick.

const STYLE = `
  .flag { bottom: calc(var(--safe-bottom) + 4px); right: calc(var(--safe-right) + 52px) }
  .flag, .flag svg { display: grid; place-content: center }
  .flag { position: fixed; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: #C9C4D6; opacity: 0.6; touch-action: manipulation; transition: opacity 0.3s, visibility 0s }
  .flag svg { width: 20px; filter: drop-shadow(0 0 2px #0B0A10) drop-shadow(0 0 4px #0B0A10) }
  .flag:hover, .flag:focus-visible { opacity: 1 }
  body[data-busy] .flag, body[data-debug] .flag, body:not([data-state=play]) .flag { opacity: 0; visibility: hidden }
  .report { border: 0; padding: 16px; margin: calc(var(--safe-top) + 12px) auto auto; width: min(420px, 100vw - 32px); max-height: calc(100dvh - 32px); box-sizing: border-box; background: #17151F; color: #EDE9F5; font: 17px/1.4 system-ui; border-radius: 14px }
  .report::backdrop { background: #0B0A10B0 }
  .report form { display: grid; gap: 14px; margin: 0 }
  .report img { width: 100%; max-height: 34dvh; object-fit: contain; object-position: left; display: block }
  .report [hidden] { display: none }
  .report textarea { font: inherit; width: 100%; height: 4.6em; box-sizing: border-box; padding: 10px 12px; resize: none; border: 1px solid #4A4558; border-radius: 8px; background: #0B0A10; color: inherit; user-select: text; -webkit-user-select: text; touch-action: auto }
  .report textarea:focus-visible { outline: 2px solid #FFC24A; outline-offset: 1px }
  .report div { display: flex; gap: 10px; justify-content: flex-end }
  .report button { font: inherit; font-weight: 600; min-height: 44px; padding: 0 18px; border: 0; border-radius: 8px; background: none; color: #C9C4D6; touch-action: manipulation }
  .report button[value=send] { background: #FFC24A; color: #1B1206 }
  .report button:disabled { opacity: 0.5 }
  .report p { margin: 0; color: #C9C4D6 }
  .report p:empty { display: none }
`

/**
 * `moment()` gives the log, the state and the picture of now. `hold(on)` stops and starts the game.
 * `wasm` is the build that runs, and `build` its hash, later. The server gets the hash, and the file itself if it has another build by now.
 */
export function createReport({ address, wasm, build, moment, hold }) {
  const code = new Blob([wasm])
  document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }))
  const button = Object.assign(document.createElement('button'), { className: 'flag', title: 'Report this moment', innerHTML:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h13l-3 4.500 3 4.500H5z" fill="currentColor"/></svg>' })
  button.setAttribute('aria-label', 'Report this moment')
  const sheet = Object.assign(document.createElement('dialog'), { className: 'report', innerHTML:
    '<form method="dialog"><textarea aria-label="What is wrong here?" placeholder="What is wrong here?" maxlength="4000"></textarea><p role="status"></p><div><button value="cancel" formnovalidate>Cancel</button><button value="send">Send report</button></div><img alt="The picture of this moment"></form>' })
  const [image, note, status, send] = ['img', 'textarea', 'p', '[value=send]'].map((s) => sheet.querySelector(s))
  let now // The report that waits for its note.

  // The game listens to the window. No key and no touch of the sheet may reach it.
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'touchmove']) sheet.addEventListener(type, (e) => e.stopPropagation())

  button.addEventListener('click', async () => {
    if (now) return
    button.blur() // Without the blur, Space would press the button again.
    hold(true)
    try {
      now = await moment()
      image.hidden = !now.picture
      if (now.picture) image.src = now.picture
      status.textContent = now.log.stopped ? 'The game stopped. The report has all inputs before it.' : now.log.cut ? 'This run is too long for an exact replay. The report has the picture and the state.' : ''
      send.disabled = false
      sheet.showModal()
    } catch (e) {
      now = undefined
      hold(false)
      console.error(`The report failed: ${e.message}`)
    }
  })
  sheet.addEventListener('close', () => {
    now = undefined
    image.removeAttribute('src')
    hold(false)
  })
  sheet.querySelector('form').addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'send') return
    e.preventDefault()
    send.disabled = true
    status.textContent = 'Sending…'
    const sent = now // The player can cancel, and open another report, before the answer comes.
    const post = async (path, body) => {
      const answer = await fetch(path, { method: 'POST', body })
      if (!answer.ok) throw Error(`the server says ${answer.status}`)
      return answer.json()
    }
    try {
      const body = JSON.stringify({ version: 1, note: note.value.trim(), build: await build, ...sent })
      let { id } = await post(address, body)
      if (!id) {
        await post(`${address}/code`, code)
        ;({ id } = await post(address, body))
      }
      if (now !== sent) return
      note.value = '' // Only now: a failed report keeps its note.
      status.textContent = `Report ${id} is saved.`
      setTimeout(() => { if (now === sent) sheet.close() }, 1200)
    } catch (e) {
      if (now !== sent) return
      status.textContent = `The report is not saved: ${e.message}. Try again.`
      send.disabled = false
    }
  })
  document.body.append(button, sheet)
}
