# engine/feel

Small values that make a game feel good. All are in namespace `nullblood.feel`. Try them in `games/labfeel`: each effect has a switch (keys 1 to 0, Q for all, or touch).

World units, y up, 1 unit is about 1 tile. Angles are radians, counterclockwise. The simulation counts ticks. The view counts seconds that come from ticks.

## In `Sim.tick`

```blood
w.clock.tick()                                   // first
w.jump.feed(button.pressed)                      // Latch: a hit stop does not eat the press
if !w.clock.world.steps { return }               // hit stop and slow motion
let out = w.hero.tick(w.config, RunnerInput { move_x, jump_pressed: w.jump.take(), jump_held }) { p => solid(p) }
if out.landed > 0.0 { w.events.emit(w.tick, .Landed { speed: out.landed }) }
w.clock.world.stop(6)                            // on a hit; 3 light, 10 heavy
w.clock.world.slow_motion(80, 24, 14)            // 80/256 of the speed, hold, ease out
```

- `Timer`, `Buffer`, `Coyote`, `Charge`, `Latch`: windows in ticks. `Timer.fire(n)` is a cooldown.
- `Clock`: layers `world`, `camera`, `fx`, `ui`. Call `stop` and `slow_motion` after `clock.tick()`.
- `Rand.stream(seed, n)` for rules. `Rand.at(seed, event.tick, event.index.to_u32())` for the picture. `Bag` for fair luck.
- `Runner` with `RunnerConfig` is the platform character. It has a level question, not a level: `solid(probe)`. A thin platform is solid only if `probe.from.y0 >= top`.
  A dash (`dash_speed`) and walls (`wall_slide`) are off until they have a speed, so a hero can get them in the play. `push` throws the character after a hit, and `bounce` sends it up after a stroke down.
  `steep` is the slope that the feet cannot hold: at 2.4, the character slides down a rock that falls 2.4 units for each unit. With 0, it stands on each slope.
- `Thruster` with `ThrusterConfig` is a craft: `tick(config, turn, push)` or `steer(config, x, y)` with y up. `Input.stick` has y down, so give `-stick.y`.

## In `View.draw`

```blood
let dt = p.time.advance(w.clock.fx.seconds(alpha))
while w.events.next(mut p.reader) is .Some(e) { .. }      // each reader sees each event one time
let part = w.clock.world.shown(alpha)                     // mix the last two places of a body, or a pose from a time: `t - 1 + part`
```

- `Track.shown` shows the contact in a hit stop, and it stays there until the next step. On a slow layer it can go above 1, by less than the speed. The last movement then goes on until the next step is there, so slow motion is even. A body that lands can be a little too low in one of these pictures.
  Do not cut a place or a pose at 1: the picture would wait and then jump. Cut a value that must not go too far, such as a color.
- `Spring1`, `Spring2`, `Spring3`, `SpringAngle`: set `to`, call `step(SNAPPY, dt)`, add to `v` for a kick. Presets: `SNAPPY`, `SMOOTH`, `BOUNCY`, `HEAVY`.
- `Tween` (`go`, `step`, `value`), `Ease` (31 curves), `RollUp` for a score, `Flash` for a hit object.
- `Squash` (`set`, `land(speed)`, `scale2`, `scale3`): scale the drawing about the feet.
- `Shake` (`add`, `step`, `offset2(view_width, gpu.motion)`, `turn3(gpu.motion)`). `gpu.motion` is 0 for a player who wants less motion.
- `Follow` (`step(target, width, height, dt)`, `cut`): `at.x` is the centre. Divide the camera zoom by `zoom.x`.
- `Trail` (`step`, `point(i)`, `life(i)`) and `wave(seed, t)` for idle motion.

## Live tuning

```blood
fn knobs(mut w: World, mut k: nullblood.feel.Knobs) {   // optional method of nullblood.Sim
    w.config.knobs(mut k)
    k.number("lamp_radius", mut w.lamp_radius, 1.0, 9.0)
}
```

`nullblood.tune("jump_height", 4)` sets a value. It clamps to the range, fails for an unknown name, and stays after `reset`. `nullblood.state().tune` lists each name with its value and range. A tune call changes the run, so a replay needs the same values. `--tune jump_height=4,lamp_radius=6` does it in `tools/play`, `tools/shot` and `tools/listen`, before the first tick. A recording of `tools/play` keeps the values. In a link, `?tune=jump_height=4,lamp_radius=6` sets them before the first `draw`, with an empty save. A match (`?duel`) ignores them.
