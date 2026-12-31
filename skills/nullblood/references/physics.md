# Movement and physics

Contents: which part, a character that walks in 3D, its camera, a capsule that slides, many bodies, rules.

| You need | Use | Example |
| --- | --- | --- |
| A platform character with coyote time and a jump buffer | `nullblood.feel.Runner` | `games/labfeel` |
| A craft with thrust and drift | `nullblood.feel.Thruster` | `tools/api Thruster` |
| Walls on a grid or simple shapes | Your own test of the next place, one axis at a time | `games/lamplighter/walker.blood` |
| A character that walks in 3D: stairs, hills, lifts, turning floors, a jump, a land from a function, a climb over an edge, a glide, a follow camera | `nullblood.phys.Walker`, `Aim`, `Boom` | `games/labwalk` |
| A character against any shape, rays, some bodies, joints, in 2D or 3D | `nullblood.phys` | `games/labphys` |
| Hundreds or thousands of boxes and balls | `nullblood.rigid` | `games/thrift`, `bench/bodies/README.md` |
| Vehicles and joints with the numbers of Box2D and planck | `nullblood.box2d` (all `f64`) | `games/afterglow/ride` |

Take the smallest one that is enough. A game with four walls and a jump needs no physics engine, and its own rule feels better.

## A character that walks in 3D

`Walker` climbs steps, holds on slopes, rides each body that moves below it, pushes loose things and jumps with a late or an early press. It is in the
rules, asks for no memory in a tick, and gives the same run each time.

```blood items
struct Hall { room: nullblood.phys.World, hero: nullblood.phys.Walker, config: nullblood.phys.WalkerConfig, aim: nullblood.phys.Aim, look: nullblood.phys.AimConfig, lift: u64, t: u32 = 0 }

fn hall() -> Hall {
    let room = nullblood.phys.World.new(math.Vec3.new(0.0, -9.8, 0.0), 64)       // room for 64 bodies
    let flat = math.Quat.IDENTITY
    let _ = room.add(nullblood.phys.box3(math.Vec3.new(20.0, 0.5, 20.0), flat), math.Vec3.new(0.0, -0.5, 0.0), 0.0)
    let lift = room.add(nullblood.phys.box3(math.Vec3.new(1.5, 0.1, 1.5), flat), math.Vec3.new(0.0, 0.1, 4.0), 0.0)
    let config = nullblood.phys.WalkerConfig { run_speed: 5.0, jump_height: 1.25 }
    let hero = nullblood.phys.Walker.open(mut room, config, math.Vec3.ZERO)      // the place of the feet
    Hall { room: move room, hero, config, aim: nullblood.phys.Aim.new(0.0), look: nullblood.phys.AimConfig {}, lift }
}

/// `stick`: x right, y down. `turn`: radians.
fn hall_tick(mut h: Hall, stick: math.Vec2, turn: math.Vec2, jump: nullblood.Button) -> nullblood.phys.WalkerStep {
    h.t += 1
    h.room.bodies[h.lift].position.y = 1.1 - std.f32.cos(h.t.to_f32() * 0.02)   // 1. the lifts, from the tick and not from a sum
    h.aim.turn(h.look, turn.x, turn.y)
    h.aim.follow(h.look, h.hero)                                              // the view goes behind the hero, so one thumb is enough
    let step = h.hero.tick(mut h.room, h.config, nullblood.phys.WalkerInput { way: h.aim.way(stick), jump_pressed: jump.pressed, jump_held: jump.held })   // 2.
    h.room.step(nullblood.DT)                                                     // 3. the loose things
    step                                                                      // jumped, landed, bumped, walled, pushed, squeezed: for sound and dust
}

test "the hero rides the lift" {
    let h = hall()
    for _ in 0..90 { let _ = hall_tick(mut h, math.Vec2.new(0.0, -1.0), math.Vec2.ZERO, nullblood.Button {}) }
    assert h.hero.grounded
}
```

In the picture draw the hero at `hero.shown(alpha)` with the turn `hero.turned(alpha)`, and the lifts at the same moment: `t - 1 + alpha`.

- A turn of 0 looks along +z, and a mesh that looks along +z gets `math.Quat.from_rotation_y(turn)`.
- `step_up` is the highest step. All that is lower goes below the capsule, also a small ball. Give loose things more height than `step_up`.
- Change a lift with `position` and `rotation`. If the hero can jump on it from a floor that stands still, set its `velocity` too.
- `squeezed` says that there is no way out between a lift and a wall. The game decides what that costs.
- `hero.place` moves it to a start or a door. Then call `boom.cut()` and set `scene.cut`.
- It has no ladder, no swimming and no crouch.

More moves, each off until you ask for it:

- **A large land.** Do not make triangles. Give the height as a function: `hero.tick_on(mut room, config, input) { x, z => w.ground.at(x, z) }`. The answer is
  `nullblood.land.Spot { y, gx, gz }`: the height and its slope along x and z. The higher one of the land and the bodies holds the feet, so bridges, stairs and
  lifts are bodies on top. `boom.step_on(..)` keeps the camera above the same land. Loose bodies do not feel the land: put a fixed box below them.
  Where the height jumps by more than a step, the land is a wall, and the hero slides along it as along a wall of bodies. The function runs 4 times in a tick in the
  open, about 50 times while such a wall stops the hero, and about 150 times in a corner. Two walls that touch only at a corner are shut. A passage of 0.2 m between
  two walls is open on foot, and a dash of 20 m/s needs 0.6 m. For the land the hero has no other width, so make a passage wide enough for the picture.
  For the land the hero is a point, and it stops about 2 mm from a cliff. So your game keeps the room for the picture itself, for example with a land function that starts
  the cliff 0.25 m earlier. Then never place the hero nearer than that, also not with a start, a door or a lift: the high land is already there, and it lifts the hero onto the cliff.
- **A climb.** `climb: 1.6` in the config is the highest edge, above the feet. A jump into a wall catches its edge. On the ground the hero climbs when the player holds the
  way into it for `climb_wait` ticks. `step.caught` starts it, and `hero.climbed` goes from 0 to 1. It also works on a lift, but not on a loose thing.
  The top can slope down behind its edge, as on a fallen trunk: the hero goes over the edge and comes down. The place 0.6 m ahead can be up to 0.36 m lower
  than the edge. So nobody climbs over a thin wall with the ground behind it.
- **A glide.** `WalkerInput { glide: true }` in the air: `glide_fall`, `glide_speed`, `glide_ticks`, and `hero.gliding` for the picture.
  `lift` in the same input is the speed of the air up, in m/s: with `lift: 8.0` and a `glide_fall` of 2, an open glide rises at 6 m/s. Give 0 outside of the wind.
- **A dash or a hit.** Set `hero.velocity` and give `WalkerInput { thrown: true }` in each tick of it. Then the player has no control and the speed stays. Walls and floors work as before.

### Its camera

`Aim` is in the rules, because the stick is relative to the view. `Boom` is in `Picture`: the arm of the camera, which gets short at a wall.

```blood items
fn hall_camera(mut boom: nullblood.phys.Boom, h: Hall, alpha: f32, dt: f32) -> nullblood.r3d.Camera {     // dt: `ViewTime.advance`
    boom.step(nullblood.phys.BoomConfig { distance: 4.6 }, h.room, h.hero, h.aim, alpha, dt)
    nullblood.r3d.Camera { eye: boom.eye, target: boom.target, fov: 0.9 }                             // boom.inside: do not draw the hero
}
```

- A thumb is never exactly straight. With `calm: 0.61` in `AimConfig` the view stays while the hero goes less than 35 degrees from straight ahead, so the goal stays in the picture. Slumberfell uses it for touch and a gamepad.
- `distance: 0.0` is the first person. Leave out `follow`, set `hero.facing = aim.yaw`, and add `step.turned` to the yaw on a turning floor.
- `side: 0.5` with a `distance` of 2.5 looks over the shoulder.
- A small hop does not move the camera. A new floor does, softly.
- With `step_on`, the camera goes up when the land behind the hero is steep. In a fall along a wall it also goes to one side.

## A capsule that slides

For a thing that floats, or for your own rules. `slide` does not climb steps and does not ride.

```blood items
test "a capsule walks to a wall and slides" {
    let room = nullblood.phys.World.new(math.Vec3.new(0.0, -9.8, 0.0), 16)
    let _ = room.add(nullblood.phys.box3(math.Vec3.new(10.0, 0.5, 10.0), math.Quat.IDENTITY), math.Vec3.new(0.0, -0.5, 0.0), 0.0)   // mass 0: it stays
    let _ = room.add(nullblood.phys.box3(math.Vec3.new(0.5, 2.0, 10.0), math.Quat.IDENTITY), math.Vec3.new(3.0, 2.0, 0.0), 0.0)
    let body = nullblood.phys.capsule3(math.Vec3.new(0.0, -0.5, 0.0), math.Vec3.new(0.0, 0.5, 0.0), 0.3)
    let hero = room.add(body, math.Vec3.new(0.0, 0.85, 0.0), 0.0)
    let grounded = false
    for _ in 0..120 {
        let way = math.Vec3.new(4.0, -1.0, 2.0).scale(nullblood.DT)   // a little down, so that it feels the floor
        let step = room.slide(hero, way, math.Vec3.Y, 0.7)        // 0.7: the cosine of the steepest floor
        grounded = step.grounded
    }
    let at = room.bodies[hero].position
    assert grounded && at.x < 2.21 && at.z > 3.5
    assert room.ray(at, at.add(math.Vec3.X.scale(5.0))) is .Some(_)
}
```

`ray` finds the first body on a line, also the body that you start in: `sweep(shape, from, to, skip)` leaves one out. `block` is the same and goes
through sensors: use it for a shot or a view. `World.mesh(vertices, indices)` makes one body for each triangle.

Each query looks at all bodies, but a body that is far away costs almost nothing. Microseconds for one call, Apple M3 Max, Node, a busy
machine (`node bench/walk/run.mjs`), with 20 loose boxes in the level:

| Fixed bodies | `Walker.tick` | `World.step` | `Boom.step` | One `ray` | One `overlap` |
| --- | ---: | ---: | ---: | ---: | ---: |
| 300 boxes | 2.4 | 12 | 2.2 | 10 | 1.6 |
| 1,000 boxes | 5.7 | 21 | 5.1 | 12 | 4.3 |
| 10,000 triangles | 31 | 161 | 42 | 171 | 38 |

So a level of 10,000 triangles is good for a hero and some rays in each tick. For hundreds of rays there, use a grid of your own. A land can be a
function (`tick_on`): it costs no bodies. The first `step` of 10,000 triangles takes 3.5 ms.

## Many bodies

```blood items
test "a box falls, stops and wakes" {
    let s = nullblood.rigid.World.new(math.Vec3.new(0.0, -10.0, 0.0), 1000)          // gravity, room for bodies
    let _ = s.box(math.Vec3.new(10.0, 0.5, 10.0), math.Vec3.new(0.0, -0.5, 0.0), math.Quat.IDENTITY, 0.0)
    let id = s.box(math.Vec3.new(0.5, 0.5, 0.5), math.Vec3.new(0.0, 2.0, 0.0), math.Quat.IDENTITY, 1.0)
    s.hold(id)                                                                   // it stays until `free`
    s.free(id)
    for _ in 0..120 { s.step(nullblood.DT) }
    for h in s.hits { assert h.speed >= 0.0 }                                    // new hard hits of the last step
    let b = s.bodies[id.to_u64()]
    assert b.at.y > 0.45 && b.at.y < 0.55
    s.launch(id, math.Vec3.new(0.0, 5.0, 0.0), math.Vec3.ZERO)
}
```

- Build a structure and `hold` its parts. At the hit `free` them in a wave.
- Move a body with `place` or `launch`, not with a write to `at`: they wake its neighbors. A held body ignores `launch`.
- `spin_loss` 0.5 or more stops balls on a flat floor.
- For slow motion give `step` a shorter time in each tick. Ticks that you leave out look like lost frames.
- It has boxes and balls only.

## Rules

- The physics is in `World` and runs in `tick`. The picture reads the places and draws them at `at + velocity * alpha * nullblood.DT`.
- A fast thing goes through a thin wall. Use `sweep` or `ray` from the old place to the new one.
- The feel comes from the numbers. Put them in `fn knobs`, and look at `skills/second-nature/SKILL.md` for the start values.
