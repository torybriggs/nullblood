// The level editor in the public copy, as a visitor uses it: a mouse in Chrome, a finger at phone size, and Safari. `tools/pack-check editor` runs it.
// There is no server, so the browser keeps the level, and a file goes out and in. `games/lablevel/check.mjs` tests the editor itself.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openChrome } from './browser.mjs'
import { withSafari } from './safari.mjs'

const KEY = 'nullblood/lablevel.level.yard'
/** Runs in the page: the editor is there, and the kinds have their pictures. */
const there = () => window.nullblood?.edit?.pictures.size === 8

/** Runs in the page: the buttons that are not on the screen, or that a finger cannot get. */
const covered = () => [...document.querySelectorAll('.editor .bar:not(.game) :is(button, a), .editor nav button, .editor .files button')].filter((b) => b.checkVisibility() && !b.disabled).filter((b) => {
  const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1 || !b.contains(hit)
}).map((b) => b.title || b.textContent)

/** Runs before the page: `holds` gets each order to the audio thread that stops (`true`) or starts the loops of the world. */
const listen = () => {
  const HOLD = 8, post = MessagePort.prototype.postMessage // The place of `Hold` in `Command` of `engine/audio/sound.blood`.
  window.holds = []
  MessagePort.prototype.postMessage = function (message, ...rest) {
    const bytes = message?.state
    // The hold is the first order of a play, and the last one of a level that a person edits.
    if (bytes?.at(-2) === HOLD && bytes.at(-1) === 1) window.holds.push(true)
    else if (bytes?.[0] === HOLD && bytes[1] === 0) window.holds.push(false)
    return post.call(this, message, ...rest)
  }
}

/** `base`: the address of the gallery. `check(ok, text)` takes each answer. `without`: a game with levels and no editor. */
export async function checkEditor({ base, out, check: all, without }) {
  const browser = await openChrome()
  const open = async (name, options) => {
    const page = await (await browser.newContext({ acceptDownloads: true, ...options })).newPage()
    const check = (ok, text) => all(ok, `editor, ${name}: ${text}`)
    await page.addInitScript(listen)
    page.on('pageerror', (e) => check(false, e.message))
    page.on('response', (r) => check(r.ok() || r.status() === 304, `${r.status()} ${r.url()}`))
    page.on('request', (r) => check(/^(data|blob):/.test(r.url()) || (r.url().startsWith(base) && r.method() === 'GET'), `a request leaves the pack: ${r.method()} ${r.url()}`))
    const text = () => page.evaluate(() => nullblood.edit.level.text())
    const settle = () => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) })
    const kept = () => page.evaluate((key) => localStorage[key], KEY)
    const visit = async (query = '?edit') => { await page.goto(`${base}lablevel/${query}`); await page.waitForFunction(there, null, { timeout: 30_000 }) }
    /** The pixel of the thing `n` of a kind, or of the last one. */
    const pixel = (kind, n = -1) => page.evaluate(([kind, n]) => {
      const { level, camera, box, view } = nullblood.edit, r = view.el.getBoundingClientRect()
      const [x, y] = camera.project(box(level.things().filter((t) => t.kind === kind).at(n)).middle)
      return [x + r.left, y + r.top]
    }, [kind, n])
    const middle = async (what) => { const b = await page.locator(what).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    const picked = () => page.evaluate(() => nullblood.edit.level.picked().map((id) => nullblood.edit.level.get(id)))
    return { page, check, text, settle, kept, visit, pixel, middle, picked }
  }
  /** Changes the level with `pull`, plays it, and loads the page again. */
  async function build({ page, check, text, settle, kept, visit, middle, picked, pixel }, { add, pull, press }) {
    const start = await text()
    check(await kept() === undefined, 'a level that nobody changed is in the storage')
    await add('tree')
    const [tree] = await picked()
    check(tree?.kind === 'tree' && (await text()) !== start, 'a new tree is not in the level')
    await pull(await middle('[data-do=slide][data-axis="0"] .end'), 60, 12)
    const [moved] = await picked()
    check(moved && moved.at[0] !== tree.at[0], 'the tree did not move')
    await press('[aria-label^=Turn]')
    // The ring is around the tree, 86 pixels away: the place on it that is on the z axis.
    const ring = await page.evaluate(() => { const { camera, level, view } = nullblood.edit, t = level.get(level.picked()[0]), r = view.el.getBoundingClientRect(), k = camera.unit(camera.project(t.at)[2]) * 86, p = camera.project([t.at[0], t.at[1], t.at[2] + k]); return [p[0] + r.left, p[1] + r.top] })
    await pull(ring, 50, -8)
    check((await picked())[0]?.turn[1] !== 0, 'the tree did not turn')
    const built = await text()
    check(built.split('\n').length === start.split('\n').length + 1, 'the level does not have one more line')

    await press('.play')
    await page.waitForTimeout(400)
    check(await page.evaluate(() => document.body.dataset.edit === 'play' && nullblood.state().t > 0), 'Play does not start the game')
    const held = () => page.evaluate(() => window.holds.at(-1))
    check(await held() !== true, 'the loops of the world are silent in the play')
    await page.screenshot({ path: join(out, `editor-${page.viewportSize().width}-play.png`) })
    await press('.bar.game .play')
    check(await held() === true, 'the loops of the world continue while a person edits')
    check(await page.evaluate(() => document.body.dataset.edit) === 'edit' && await text() === built, 'the level is not as before the play')

    await page.evaluate(() => nullblood.edit.pick([])); await settle()
    check(await kept() === built, 'the browser does not keep the level')
    await visit()
    check(await text() === built, 'the level is not there after a reload')
    return { start, built }
  }

  async function wide() {
    const it = await open('wide', { viewport: { width: 1440, height: 900 } }), { page, check, text, settle, kept, visit, pixel, picked } = it
    const { mouse, keyboard } = page
    const press = async (what) => { await page.locator(`.editor ${what}:visible`).first().click(); await settle() }
    const pull = async ([x, y], dx, dy) => { await mouse.move(x, y); await mouse.down(); if (dx) await mouse.move(x + dx / 2, y + dy / 2); if (dx) await mouse.move(x + dx, y + dy); await settle(); await mouse.up(); await settle() }
    const add = async (kind) => {
      await page.locator('.card', { hasText: kind }).click()
      const [x, y] = await pixel('start')
      await mouse.move(x + 60, y); await mouse.click(x + 80, y); await settle()
    }
    await visit()
    const { start, built } = await build(it, { add, pull, press })
    await page.screenshot({ path: join(out, 'editor-wide.png') })

    // Delete, and undo.
    await mouse.click(...await pixel('tree')); await settle()
    check((await picked())[0]?.kind === 'tree', 'a click does not select the tree')
    await keyboard.press('Backspace'); await settle()
    check(await text() === start, 'the tree is still there')
    check(await kept() === undefined, 'the level of the game does not need a place in the storage')
    await press('[aria-label^=Undo]')
    check(await text() === built, 'undo does not bring the tree back')

    // A file out, the first level again, and the file in.
    const [file] = await Promise.all([page.waitForEvent('download'), press('.save')])
    const content = await readFile(await file.path(), 'utf8')
    check(file.suggestedFilename() === 'yard.blood' && content === `namespace lablevel\n\npub const YARD: str = r"${built}"\n`, 'the download is not the level')
    await press('.files button:has-text("Start over")')
    check(await text() === start, '“Start over” does not give the first level')
    const give = async (buffer) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.files button', { hasText: 'Open' }).click()])
      await chooser.setFiles({ name: 'yard.blood', mimeType: 'text/plain', buffer: Buffer.from(buffer) })
      await page.waitForTimeout(200); await settle()
    }
    for (const [bad, what] of [['hello', 'no level'], [content.replace('\ngate ', '\ngaze '), 'a fault'], [`tree at 0 0 0\n${'// long\n'.repeat(80_000)}`, 'too large']]) {
      await give(bad)
      check(await text() === start && await page.locator('.note').isVisible(), `a file with ${what} changes the level, or the page says nothing`)
    }
    await give(content)
    check(await text() === built, 'the file does not bring the level back')
    await press('[aria-label^=Undo]')
    check(await text() === start, 'undo does not take the file back')
    await press('[aria-label^=Redo]')

    // The other level has its own place.
    await page.locator('select.level').selectOption({ label: 'bridge' }); await settle()
    check(await text() !== built, 'the bridge does not open')
    await page.locator('select.level').selectOption({ label: 'yard' }); await settle()
    check(await text() === built, 'the yard is not as before')

    // A second page of this browser takes the change when a person comes back to it.
    await page.evaluate(([key, text]) => { localStorage[key] = text; dispatchEvent(new Event('focus')) }, [KEY, start.replace('speed 7', 'speed 9')]); await settle()
    check(/speed 9/.test(await text()), 'the change of another page is not here')
    const other = await page.context().newPage() // A true second page, which is open at the same time.
    await other.goto(`${base}lablevel/?edit`); await other.waitForFunction(there)
    await other.evaluate(() => nullblood.edit.step(() => nullblood.edit.level.add([{ kind: 'lamp', at: [1, 0.5, 5] }])))
    await page.waitForFunction((n) => nullblood.edit.level.things().length === n, await other.evaluate(() => nullblood.edit.level.things().length), { timeout: 5000 }).catch(() => check(false, 'the change of a second page does not come at once'))
    await other.close()
    for (const bad of ['garbage', `sun high 3\n${'x'.repeat(600_000)}`]) {
      await page.evaluate(([key, text]) => { localStorage[key] = text }, [KEY, bad])
      await visit()
      check(await text() === start, 'a stored text that is no level stops the editor')
    }
    await page.locator('.home').click(); await page.waitForURL(base)

    // The pencil of the game, and no editor in another game with levels.
    await page.goto(`${base}lablevel/`); await page.locator('a[href="?edit"]').waitFor()
    let asked = 0
    page.on('request', (r) => { if (/\/editor\//.test(r.url())) asked++ })
    for (const query of ['', '?edit', '?edit&live']) {
      await page.goto(`${base}${without}/${query}`)
      await page.waitForFunction(() => document.body.dataset.state === 'play', null, { timeout: 30_000 })
      check(await page.locator('a[href="?edit"], .editor').count() === 0 && !asked, `${without}/${query} has an editor`)
    }
    await visit('?edit&live')
  }

  /** The storage refuses each call, as in some private windows. */
  async function refused() {
    const { page, check, settle, visit } = await open('no storage', { viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw Error('no storage') } }) })
    await visit()
    await page.evaluate(() => nullblood.edit.step(() => nullblood.edit.level.add([{ kind: 'tree', at: [0, 0.5, 4] }]))); await settle(); await settle()
    check(/won’t save/.test(await page.locator('.note').innerText()), 'the page does not say that the level is lost')
    check(await page.evaluate(() => nullblood.edit.file.isNew()), 'the page does not ask before it closes')
  }

  async function phone() {
    const it = await open('phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), { page, check, settle, visit, pixel, picked } = it
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
    const pull = async ([x, y], dx, dy) => { await touch('touchStart', [x, y]); for (const k of dx ? [0.5, 1] : []) await touch('touchMove', [x + dx * k, y + dy * k]); await settle(); await touch('touchEnd'); await settle() }
    const press = async (what) => { await page.locator(`.editor ${what}:visible`).first().tap(); await settle() }
    const tab = (value) => press(`nav [value=${value}]`)
    const add = async (kind) => { await tab('add'); await page.screenshot({ path: join(out, 'editor-phone-add.png') }); await page.locator('.card', { hasText: kind }).tap(); await settle() }
    await visit('?edit&tour')
    await page.screenshot({ path: join(out, 'editor-phone.png') })
    // Each button of the bar is on the screen, and a finger gets it. Also on the smallest phone.
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 }); await settle()
      const list = await page.evaluate(covered)
      check(!list.length, `not on the screen at ${width} pixels: ${list.join(', ')}`)
    }
    await page.touchscreen.tap(...await pixel('gate')); await settle()
    check((await picked())[0]?.kind === 'gate', 'a tap does not select the gate')
    const eye = () => page.evaluate(() => JSON.stringify([nullblood.edit.camera.eye(), nullblood.edit.camera.far]))
    const before = await eye()
    await pull([120, 200], 60, 20)
    const turned = await eye()
    await touch('touchStart', [150, 220], [250, 220]); await touch('touchMove', [110, 220], [290, 220]); await touch('touchEnd'); await settle()
    check(before !== turned && await eye() !== turned, 'one finger does not look around, or two do not zoom')
    await page.evaluate(() => { nullblood.edit.pick([]); nullblood.edit.frame([]) }); await settle()
    const { start, built } = await build(it, { add, pull, press })
    await press('[aria-label^=Undo]').catch(() => {}) // The history is new after a reload: the button is off.
    await page.touchscreen.tap(...await pixel('tree')); await settle()
    await tab('thing')
    await page.screenshot({ path: join(out, 'editor-phone-thing.png') })
    await press('.danger')
    check(await it.text() === start, 'a finger cannot delete the tree')
    await press('[aria-label^=Undo]')
    check(await it.text() === built, 'a finger cannot undo')
    await tab('list')
    await page.screenshot({ path: join(out, 'editor-phone-level.png') })
    const [file] = await Promise.all([page.waitForEvent('download'), press('.files .out')])
    check((await readFile(await file.path(), 'utf8')).includes(built), 'a finger does not get the file')
    await press('.files button:has-text("Start over")')
    check(await it.text() === start, 'a finger cannot start over')
  }

  try { await Promise.all([wide, phone, refused].map((run) => run().catch((e) => all(false, `editor, ${run.name}: ${e.stack}`)))) } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]) }
}

/** The same in Safari, with a real mouse. Its test window cannot save a file or choose one, so the text goes in through the order that “Open” uses. */
export const checkEditorInSafari = ({ base, out, check: all }) => withSafari(async ({ open, run, size, shot, mouse }) => {
  const check = (ok, text) => all(ok, `editor, Safari: ${text}`)
  const visit = async () => { await open(`${base}lablevel/?edit`); await run(`while (!(${there})()) await new Promise((r) => setTimeout(r, 50))`) }
  const rest = `await new Promise((r) => setTimeout(r, 200));`
  await size(1440, 900)
  await visit()
  const start = await run('return nullblood.edit.level.text()')
  const pixel = (kind) => run(`const { level, camera, box, view } = nullblood.edit, r = view.el.getBoundingClientRect(), [x, y] = camera.project(box(level.things().filter((t) => t.kind === '${kind}').at(-1)).middle); return [x + r.left, y + r.top]`)
  const [x, y] = await pixel('gate')
  await mouse('down', x, y); await mouse('up', x, y)
  check(await run(`${rest} return nullblood.edit.level.get(nullblood.edit.level.picked()[0])?.kind`) === 'gate', 'a click does not select the gate')
  const [hx, hy] = await run(`const r = document.querySelector('[data-do=slide][data-axis="0"] .end').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`)
  await mouse('down', hx, hy); await mouse('drag', hx + 30, hy + 6); await mouse('drag', hx + 60, hy + 12); await mouse('up', hx + 60, hy + 12)
  const moved = await run(`${rest} return nullblood.edit.level.text()`)
  check(moved !== start, 'the gate did not move')
  const played = await run(`document.querySelector('.play').click(); ${rest} ${rest} const t = document.body.dataset.edit === 'play' && nullblood.state().t; document.querySelector('.bar.game .play').click(); ${rest} return t`)
  check(played > 0, 'Play does not start the game')
  await visit()
  check(await run('return nullblood.edit.level.text()') === moved, 'the level is not there after a reload')
  const [again, back, errors] = await run(`
    const ed = nullblood.edit, content = ed.blood()
    document.querySelectorAll('.files button')[2].click(); ${rest}
    const again = ed.level.text()
    ed.take(content); ${rest}
    return [again, ed.level.text(), nullblood.errors]`)
  check(again === start && back === moved, 'the file does not bring the level back')
  check(errors.length === 0, errors.join(' '))
  await shot(join(out, 'editor-safari.png'))

  // The phone size, with the sheet of each tab.
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await size(width, height)
    await visit()
    for (const tab of ['add', 'thing', 'world', 'list']) {
      const [lost, open] = await run(`document.querySelector('nav [value=${tab}]').click(); ${rest} return [(${covered})(), [...document.querySelectorAll('.left, .body')].some((e) => e.checkVisibility() && e.getBoundingClientRect().height > 100)]`)
      check(!lost.length && open, `${tab} at ${width} pixels: ${open ? `not on the screen: ${lost.join(', ')}` : 'the sheet does not open'}`)
    }
  }
  await shot(join(out, 'editor-safari-phone.png'))
  // Add, turn, delete and undo with the buttons, and the values in the sheet.
  const steps = await run(`
    const ed = nullblood.edit, first = ed.level.text(), out = [], step = async (f) => { f(); ${rest} out.push(ed.level.text()) }
    const press = (what) => document.querySelector(what).click(), tap = (el) => { for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 1 })) }
    await step(() => { press('nav [value=add]'); tap(document.querySelector('.card[value=tree]')) })
    press('nav [value=thing]'); ${rest}
    const input = document.querySelectorAll('.place')[1].querySelectorAll('input')[1]
    await step(() => { input.focus(); input.value = '45'; for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true })); input.blur() })
    await step(() => press('.danger'))
    await step(() => press('[aria-label^=Undo]'))
    return [first, ...out]`)
  const [first, added, turned, gone, undone] = steps
  check(added !== first && turned !== added && gone === first && undone === turned, `add, turn, delete or undo at phone size: ${[added !== first, turned !== added, gone === first, undone === turned]}`)
}, 80)
