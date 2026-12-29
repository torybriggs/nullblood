// Plays the level editor with a mouse and keys: node games/lablevel/check.mjs [picture directory]. Run tools/build lablevel first.
// It starts its own server with `--edit`, saves the level of the yard one time, and puts the old file back at the end.
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openGame } from '../../tools/lib/browser.mjs'
import { root } from '../../tools/lib/files.mjs'

const [out] = process.argv.slice(2)
if (out) await mkdir(out, { recursive: true })
const port = 20000 + Math.floor(Math.random() * 20000)
const server = spawn(process.execPath, ['tools/serve', String(port), '--edit'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })
await once(server.stdout, 'data')
const path = join(root, 'games/lablevel/levels/yard.blood')
const before = await readFile(path, 'utf8')
const { browser, page, errors } = await openGame('lablevel', { size: [1440, 900], query: 'edit', origin: `http://127.0.0.1:${port}` })
const { mouse, keyboard } = page

const settle = () => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) })
const text = () => page.evaluate(() => nullblood.edit.level.text())
const start = await text()
/** The lines that are new. */
const fresh = async () => { const old = start.split('\n'); return (await text()).split('\n').filter((l) => !old.includes(l)) }
/** The pixel of a thing: its middle, or `up` meters higher. */
const pixel = (kind, n = 0, up = 0) => page.evaluate(([kind, n, up]) => {
  const { level, camera, box, view } = nullblood.edit
  const b = box(level.things().filter((t) => t.kind === kind)[n]), r = view.el.getBoundingClientRect()
  const [x, y] = camera.project([b.middle[0], b.middle[1] + up, b.middle[2]])
  return [x + r.left, y + r.top]
}, [kind, n, up])
const pull = async ([x, y], dx, dy) => { await mouse.move(x, y); await mouse.down(); await mouse.move(x + dx / 2, y + dy / 2); await mouse.move(x + dx, y + dy); await settle(); await mouse.up(); await settle() }
const middle = async (what) => { const b = await page.locator(what).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
const picked = () => page.evaluate(() => nullblood.edit.level.picked().map((id) => nullblood.edit.level.get(id)))
const undo = async () => { await keyboard.press('Meta+z'); await settle(); assert.equal(await text(), start) }
const shot = async (name) => { if (out) await page.screenshot({ path: `${out}/${name}.png` }) }

try {
  await page.evaluate(() => nullblood.settled)
  const row = await page.waitForSelector('.list .row')
  await page.waitForFunction(() => nullblood.edit.pictures.size === 8)
  assert.ok(await row.evaluate((r) => r.isConnected && r.querySelector('img')), 'a picture that arrives changes only its place in the list')
  assert.ok(await page.evaluate(() => [...nullblood.edit.pictures.values()].every((p) => p.length > 500)), 'each kind has a picture')

  // Select, and pull with the arrow of x. The snap is 0.25 m.
  await mouse.click(...await pixel('lamp', 1)); await settle()
  assert.equal((await picked())[0].kind, 'lamp')
  await shot('select')
  await pull(await middle('[data-do=slide][data-axis="0"] .end'), 60, 16)
  const [lamp] = await picked()
  assert.ok(lamp.at[0] > 4.3 && lamp.at[0] % 0.25 === 0 && lamp.at[1] === 0.5 && lamp.at[2] === 6.6, `${lamp.at}`)
  assert.equal((await fresh()).length, 1)
  await undo()

  // Turn, and pull one side.
  await mouse.click(...await pixel('pillar', 0)); await keyboard.press('e'); await settle()
  const ring = await page.evaluate(() => { const { camera, level, view } = nullblood.edit, t = level.get(level.picked()[0]), r = view.el.getBoundingClientRect(), k = camera.unit(camera.project(t.at)[2]) * 86; const p = camera.project([t.at[0], t.at[1], t.at[2] + k]); return [p[0] + r.left, p[1] + r.top] })
  await pull(ring, 50, -8)
  assert.ok((await picked())[0].turn[1] !== 0 && (await picked())[0].turn[1] % 15 === 0, `${(await picked())[0].turn}`)
  await undo()
  await mouse.click(...await pixel('gate')); await keyboard.press('r'); await settle()
  await pull(await middle('[data-do=pull][data-axis="1"][data-side="1"] .end'), 0, -50)
  const [gate] = await picked()
  assert.ok(gate.scale[1] > 1 && gate.scale[0] === 2 && gate.at[1] === 0.5, `the top goes up and the bottom stays: ${JSON.stringify(gate)}`)
  await undo()
  await keyboard.press('w')

  // A new thing stands on the floor. Escape takes it back.
  await page.locator('.card', { hasText: 'lamp' }).click()
  await mouse.move(...await pixel('start')); await mouse.move(...await pixel('start', 0, 0.1)); await settle()
  await keyboard.press('Escape'); await settle()
  assert.equal(await text(), start)
  await page.locator('.card', { hasText: 'tree' }).click()
  const [px, py] = await pixel('start')
  await mouse.move(px + 80, py); await mouse.click(px + 80, py); await settle()
  assert.equal((await picked())[0].at[1], 0.5)
  await shot('place')

  // Copy, frame, delete, and all of it back.
  await keyboard.press('Meta+d'); await settle()
  assert.equal((await fresh()).length, 2)
  await keyboard.press('Backspace'); await settle()
  assert.equal((await fresh()).length, 1)
  await keyboard.press('Meta+z'); await keyboard.press('Meta+z'); await undo()

  // A link: point at the gate in the picture.
  await mouse.click(...await pixel('plate')); await settle()
  await page.locator('.field.select select').selectOption(''); await settle()
  assert.ok(!(await fresh())[0].includes('opens'))
  await page.locator('.field.select .square').click()
  await mouse.click(...await pixel('gate')); await settle()
  assert.equal((await picked())[0].values.opens, 'great')
  await keyboard.press('Meta+z'); await undo()

  // Find a thing with the keys, and play from its side: it is too small to stand on.
  await keyboard.press('/'); await keyboard.type('lamp'); await settle(); await keyboard.press('Enter'); await settle()
  const [near] = await picked()
  assert.equal(near.kind, 'lamp')
  await keyboard.press('Shift+p'); await settle()
  const drop = await page.evaluate(() => nullblood.state())
  assert.ok(Math.hypot(drop.x - near.at[0], drop.z - near.at[2]) > 1 && Math.abs(drop.y - near.at[1]) < 1, `beside the lamp: ${JSON.stringify(drop)}`)
  await page.evaluate(() => nullblood.edit.stop()); await settle()
  // The first tree is near the edge: the start is on a side that has a floor. Enter comes before the list is new.
  await page.evaluate(() => { nullblood.edit.pick([]); nullblood.edit.frame([]) }); await settle()
  await page.evaluate(() => { const s = document.querySelector('.search'); s.value = 'tree'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) })
  assert.equal((await picked())[0].kind, 'tree')
  await page.evaluate(() => nullblood.edit.playHere()); await page.waitForTimeout(600)
  assert.ok(await page.evaluate(() => nullblood.state().y > 0.3), 'the drop did not fall')
  await page.evaluate(() => nullblood.edit.stop()); await settle()
  await page.locator('.search').fill(''); await keyboard.press('Escape'); await page.evaluate(() => { document.activeElement.blur(); nullblood.edit.frame([]) }); await settle()

  // A light slider during play, then back to the same camera.
  const seen = await page.evaluate(() => JSON.stringify([nullblood.edit.camera.eye(), nullblood.edit.camera.target]))
  await keyboard.press('p'); await settle()
  await keyboard.down('ArrowUp'); await page.waitForTimeout(500); await keyboard.up('ArrowUp')
  assert.ok(await page.evaluate(() => nullblood.state().z < 5), 'the drop rolls')
  await page.locator('.bar.game button', { hasText: 'Tune' }).click(); await settle()
  const tick = await page.evaluate(() => nullblood.state().t)
  await page.locator('input[type=range][aria-label=power]').first().fill('6'); await settle()
  assert.ok(await page.evaluate((t) => nullblood.state().t > t, tick), 'the run continues')
  assert.match((await fresh()).join(), /^sun .*power 6/)
  await shot('tune')
  await keyboard.press('Escape'); await page.locator('.editor').press('Escape').catch(() => {}); await page.evaluate(() => nullblood.edit.stop()); await settle()
  assert.equal(await page.evaluate(() => JSON.stringify([nullblood.edit.camera.eye(), nullblood.edit.camera.target])), seen)

  // Save. Then another program changes the file, and a save says so.
  await keyboard.press('Meta+s')
  await page.waitForFunction(() => !nullblood.edit.file.isNew())
  const saved = await readFile(path, 'utf8')
  assert.equal(saved, before.replace(start, await text()))
  assert.equal(saved.split('\n').filter((l, i) => l !== before.split('\n')[i]).length, 1, 'one line is different in git')
  await writeFile(path, saved.replace('// The light', '// The light of the moon'))
  await page.locator('nav button', { hasText: 'World' }).click(); await settle()
  await page.locator('input[type=range][aria-label=power]').first().fill('7'); await settle()
  await keyboard.press('Meta+s')
  await page.locator('.note button', { hasText: 'Take the file' }).click(); await settle()
  assert.match(await text(), /light of the moon/)

  // The file changes while a person types a name: the name stays, and then the editor asks.
  const typed = await readFile(path, 'utf8')
  await mouse.click(...await pixel('lamp', 1)); await settle()
  await page.locator('nav button', { hasText: 'Thing' }).click(); await settle()
  await page.locator('input.title').click(); await keyboard.type('west')
  await writeFile(path, typed.replace('of the moon', 'of the stars'))
  await page.evaluate(() => { for (let i = 0; i < 3; i++) dispatchEvent(new Event('focus')) }); await page.waitForTimeout(400)
  assert.match(await text(), /of the moon/, 'the file waits for the end of the name')
  await keyboard.press('Enter')
  await page.locator('.note button', { hasText: 'Take the file' }).waitFor()
  assert.match(await text(), /lamp +west/)
  await page.locator('.note button', { hasText: 'Take the file' }).click(); await settle()
  assert.match(await text(), /of the stars/)
  await shot('end')
  assert.deepEqual(errors.filter((e) => !e.includes('409')), [])
  console.log('ok: the editor')
} catch (e) {
  await page.screenshot({ path: join(root, '.build/editor-failure.png') })
  throw e
} finally {
  await writeFile(path, before)
  await browser.close()
  server.kill()
}
