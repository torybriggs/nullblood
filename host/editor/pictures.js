// The small picture of each kind. The game draws one thing in a clear light, and the page keeps the middle of that picture.
import { createCamera } from './space.js'
import { readRow } from './text.js'

const LIGHT = {
  sun: 'high 42 around 38 power 4 color #fff2dc soft 2', sky: 'painted on top #1c1733 horizon #2c2748 ground #1c1733 ambient 2',
  picture: 'exposure 1.1 bloom 0.05',
}
const SIZE = 112

export function takePicture(ed, game, canvas, kind) {
  const rows = ed.level.text().split('\n')
  // The settings of the level stay, but the light is clear. In 2D the thing is in the middle of the level, because a room can have walls.
  const own = rows.filter((row) => { const name = row.trim().split(/\s+/)[0]; return ed.kinds.get(name)?.one && !LIGHT[name] })
  const light = Object.entries(LIGHT).filter(([name]) => ed.kinds.get(name)?.one).map(([name, row]) => `${name} ${row}`)
  const start = ed.level.things().find((t) => t.kind === 'start')
  const place = ed.flat ? ed.middle() : ed.hilly && start ? [start.at[0] + 9, 0, start.at[2] + 9] : [0, 0, 0]
  const away = kind.name !== 'start' && start && !ed.hilly ? [ed.flat ? `start at ${start.at[0]} ${start.at[1]}` : 'start at 0 -90 0'] : [] // The hero is not in the picture.
  const row = `${kind.name} at ${(ed.flat ? place.slice(0, 2) : ed.hilly ? [place[0], place[2]] : place).join(' ')}`
  const camera = createCamera(ed.flat)
  Object.assign(camera, { width: canvas.clientWidth, height: canvas.clientHeight, fov: 0.5, yaw: ed.flat ? 0 : 0.6, pitch: ed.flat ? 0 : 0.42 })
  const side = Math.min(canvas.width, canvas.height)
  const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((v, _, all) => v / Math.min(...all))
  camera.frame(ed.points(readRow(row, ed.kinds)), 0.8 / Math.max(width, height))
  const out = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
  try {
    ed.load([...own, ...light, ...away, row].join('\n'))
    ed.show() // A jump: the old pictures do not count.
    ed.show(camera)
    for (let i = 0; i < 8; i++) game.draw(0)
    out.getContext('2d').drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
    return out.toDataURL('image/webp', 0.9)
  } catch { return '' } // A game can need more than one thing in a level. The kind then has its first letter.
}
