// Make the failing game a native test without writing to the game package.
// Pass data as JSON to Blood. No script text is interpreted as Blood code.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { workspace } from '../lib/blood.mjs'
import { DEVICES, root } from '../lib/files.mjs'

function change([tick, ...e]) {
  const touch = e.length === 6
  const [id, x, y, width, height] = touch ? e : [0, 0, 0, 0, 0]
  const tune = !touch && typeof e[1] === 'number'
  return { tick, id, x, y, width, height, name: touch ? '' : e[0], down: e.at(-1) === true, tune, value: tune ? e[1] : 0 }
}

export function native({ game, seed, ticks, device }, events, expected) {
  const size = DEVICES[device]?.slice(0, 2) ?? [1280, 720]
  const scratch = mkdtempSync(join(tmpdir(), 'nullblood-replay-'))
  const copy = dir => cpSync(join(root, dir), join(scratch, dir), { recursive: true, filter: p => !p.endsWith('.png') })
  try {
    copy('engine')
    copy('package.lock')
    copy('games/' + game)
    writeFileSync(join(scratch, 'workspace.blood'), workspace('engine', 'games/*'))
    const json = JSON.stringify(events.map(change)).replaceAll('#', '\\u0023')
    const check = expected === undefined ? '' : `assert menu.over(world.state()) == std.json.decode<str>(r#"${JSON.stringify(expected).replaceAll('#', '\\u0023')}"#)?`
    const file = 'games/' + game + '/nullblood_replay_tests.blood'
    writeFileSync(join(scratch, file), `namespace ${game}
@derive(std.Json)
priv struct ReplayChange {
    tick: u32, id: u32, x: f32, y: f32, width: f32, height: f32
    name: str, down: bool, tune: bool, value: f32
}

test "replay recorded input in native Blood" {
    let events = std.json.decode<Vec<ReplayChange>>(r#"${json}"#)?
    let input = nullblood.Input.new()
    let world = World.open(${seed})
    let (menu, settings) = (nullblood.ui.Menu {}, nullblood.Settings {})
    let (width, height): (f32, f32) = (${size.map((n) => n.toFixed(1)).join(', ')})
    let index: u64 = 0
    let count: u32 = ${ticks}
    for tick in 0..=count {
        while index < events.len() && events[index].tick == tick {
            let event = events[index]
            if event.tune {
                let k = nullblood.feel.Knobs.set(event.name, event.value)
                world.knobs(mut k)
                assert k.found
            } else if event.width > 0.0 {
                input.pointer(event.id, event.x, event.y, event.width, event.height, event.down)
            } else { input.set(event.name, event.down) }
            index += 1
        }
        if tick == count { break }
        let asks = nullblood.Sim.asks<World>(world)
        match menu.tick(input, asks.pause, width, height, [0.0; 4], mut settings, asks.easy, asks.fresh) {
            .Go => world.tick(input)
            .Again => nullblood.Sim.again<World>(mut world)
            .Fresh => nullblood.Sim.fresh<World>(mut world)
            .Ease { on } => nullblood.Sim.ease<World>(mut world, on)
            .Hold => {}
        }
        input.end_tick()
    }
    ${check}
}
`)
    const env = { ...process.env, PATH: homedir() + '/.blood/bin:' + process.env.PATH }
    const result = spawnSync('blood', ['test', '--engine', 'native', file], { cwd: scratch, env, encoding: 'utf8' })
    if (result.status !== 0) throw Error('native replay failed\n' + (result.error ?? result.stdout + result.stderr))
  } finally { rmSync(scratch, { recursive: true, force: true }) }
}
