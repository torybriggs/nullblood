# Characters

Contents: which part, a hero that walks, your own body, two people who talk, a crowd, what it does not do.

| You need | Use | Example |
| --- | --- | --- |
| A figure that stands, walks, runs, turns, jumps and lands, with a smooth change between all of them | `nullblood.act.Actor` | `games/labwalk` |
| One arm that waves, points or pushes while the legs go on | `actor.act(.Wave, ticks)` | below |
| A hand on an edge, a lever or a sword | `actor.hold(hand, at)` | the climb in `games/labwalk/world.blood` |
| A sound or dust at each footstep | the answer of `actor.tick` | below |
| A face that blinks, looks, smiles and speaks | `look_at`, `feel`, `act(.Talk, ticks)` | below |
| To draw it with no model file | `nullblood.act.Cast` and `Costume` | below |
| More than about 60 figures | `nullblood.act.Crowd` | `games/labcrowd` |
| Your own body or a model with those motions | `actor.figure`: the places of all bones | below |
| A model with clips from a file | `Models`: `assets.md` | `games/labmodel` |
| A model from a file that changes softly from a walk to a run | `Stride`: `assets.md`, "From a walk to a run" | the robot in `games/labmodel` |

`Actor` has no clips and no table of blends. A foot that is on the floor does not move until it lifts, and then it goes to the place where the
body will be. So feet do not slide at any speed, on a slope, on a lift or on a floor that turns.

## A hero that walks

The actor is in the rules: it is small, it asks for no memory, and a footstep is the same tick in each replay. Give it what `Walker` did.

```blood items
struct Hero { body: nullblood.phys.Walker, figure: nullblood.act.Actor, step_at: u32 }

fn Hero.tick(mut h: Hero, mut room: nullblood.phys.World, c: nullblood.phys.WalkerConfig, i: nullblood.phys.WalkerInput, now: u32) {
    let step = h.body.tick(mut room, c, i)
    let w = h.body
    let motion = nullblood.act.Motion {
        at: w.at.add(math.Vec3 { x: 0.0, y: w.ease, z: 0.0 })      // the feet go over a stair softly
        facing: w.facing, velocity: w.velocity, grounded: w.grounded
        ride: w.carry.scale(nullblood.DT), turned: step.turned         // a lift takes the feet with it
    }
    // The height of the floor where the next foot goes: a ray, or the function of your land.
    let feet = h.figure.tick(motion) { _ => w.at.y }
    if feet.any() { h.step_at = now }                              // the picture plays the sound of a step at this tick
    if step.pushed is .Some(_) { h.figure.act(.Push, 10) }         // call it again to make it longer
}
```

`Cast` draws figures of about 1.5 m with round parts, a hat and a face. Open it one time with the largest number of figures. For a smaller or a larger one, give the actor `Build {}.sized(0.9)`: its steps change with it.

```blood items
struct People { cast: nullblood.act.Cast }

fn People.open(mut s: nullblood.r3d.Scene) -> People { People { cast: nullblood.act.Cast.open(mut s, 40) } }

/// In `View.draw`, before `s.draw`. `seconds` moves the breath, the blinks and the hand that waves.
fn People.show(mut p: People, mut s: nullblood.r3d.Scene, all: Vec<nullblood.act.Actor>, alpha: f32, seconds: f32) {
    p.cast.begin()
    for a in all {
        let coat = if a.seed % 2 == 0 { nullblood.r3d.rgb(0xc4452b) } else { nullblood.r3d.rgb(0x3b6fb0) }
        let costume = nullblood.act.Costume { coat, cap: .Mushroom }
        let near = s.camera.eye.distance(a.now.at) < 14.0          // a far face is not worth its parts
        let bones = p.cast.add(a, a.at(alpha), costume, seconds, near)
        let _ = bones.hands[1].at                                  // the place for a lamp in the right hand
    }
    p.cast.end(mut s)
}
```

## Your own body

To make the body or the face look like a concept: `likeness.md`. Make it in an A pose with the joints at the places of `Build`, and then put its parts on the bones.

`figure` gives the bones in the world. Put your own parts there, or give the places to the targets of a model. `Build` holds the sizes in meters.

```blood items
const TALL: nullblood.act.Build = nullblood.act.Build {
    hip: 0.86, hips: 0.10, thigh: 0.41, shin: 0.41, ankle: 0.08
    shoulder: 1.40, shoulders: 0.19, arm: 0.29, forearm: 0.27, neck: 1.48, head: 0.14
}

/// The bones of the arms and the legs, from the root to the end. Put a mesh between each two points.
fn bones(a: nullblood.act.Actor, alpha: f32, seconds: f32) -> [(math.Vec3, math.Vec3); 8] {
    let f = a.figure(a.at(alpha), seconds)
    let all = [(math.Vec3.ZERO, math.Vec3.ZERO); 8]
    for k in 0..2 {                                                // 0 is left, 1 is right
        all[k * 4] = (f.legs[k].root, f.legs[k].joint)
        all[k * 4 + 1] = (f.legs[k].joint, f.legs[k].end)
        all[k * 4 + 2] = (f.arms[k].root, f.arms[k].joint)
        all[k * 4 + 3] = (f.arms[k].joint, f.arms[k].end)
    }
    all                                                            // `f.body`, `f.head`, `f.hands` and `f.feet` also have a turn
}

fn new_guard(at: math.Vec3) -> nullblood.act.Actor { nullblood.act.Actor.new(7, at, 0.0, TALL) }
```

- The steps follow from `hip`: a longer leg takes longer steps and starts to run at a higher speed. With the sizes above, 5.4 m/s is about 3.5 steps each second.
- Keep `thigh + shin + ankle` a little longer than `hip`. If they are shorter, the feet do not reach the floor.
- `f.head.turn` and `f.face.gaze` share a look: the eyes go first, and the head follows.

## Two people who talk

```blood items
/// One tick of a talk. `speaker` is 0 or 1.
fn talk(mut a: nullblood.act.Actor, mut b: nullblood.act.Actor, speaker: u32) {
    let up = math.Vec3 { x: 0.0, y: a.build.neck + a.build.head, z: 0.0 }
    a.look_at(b.now.at.add(up))
    b.look_at(a.now.at.add(up))
    if speaker == 0 { a.act(.Talk, 12) } else { b.act(.Talk, 12) } // the mouth and the hands of the one who speaks
    a.feel(0.7, 0.2)                                               // smile -1 to 1, brow -1 (angry) to 1 (surprised)
    b.feel(if speaker == 0 { 0.3 } else { 0.8 }, 0.0)
    for k in 0..2 {
        let at = if k == 0 { a.now } else { b.now }
        let still = nullblood.act.Motion { at: at.at, facing: at.facing }
        let _ = if k == 0 { a.tick(still) { _ => at.at.y } } else { b.tick(still) { _ => at.at.y } }
    }
}
```

Start and stop `.Talk` with the letters of the text, so the mouth is still at the end of a sentence. Blinks come by themselves, at another time for each `seed`.

## A crowd

`Crowd` draws the nearest figures as full figures of `Cast`, and each other one as one instance. The shader puts the legs of a far figure on
the true places of its feet. So a crowd has no feet that slide, at any distance. Each person has their own clothes.

```blood items
struct Fair { crowd: nullblood.act.Crowd }

/// In `View.open`. 1,000 is the most figures, and 40 the most full ones.
fn Fair.open(mut s: nullblood.r3d.Scene, mut g: nullblood.gfx.Gpu) -> Fair { Fair { crowd: nullblood.act.Crowd.open(mut s, mut g, 1000, 40) } }

/// In `View.draw`, after the camera of this frame and before `s.draw`.
fn Fair.show(mut p: Fair, mut s: nullblood.r3d.Scene, all: Vec<nullblood.act.Actor>, alpha: f32, seconds: f32) {
    p.crowd.begin(s.camera)
    for a in all {
        let coat = if a.seed % 2 == 0 { nullblood.r3d.rgb(0xc4452b) } else { nullblood.r3d.rgb(0x3b6fb0) }
        p.crowd.add(a, a.at(alpha), nullblood.act.Costume { coat, cap: .Poppy }, seconds)
    }
    p.crowd.end(mut s)
}
```

- A far figure shows its walk, its run, its turn and the turn of its head. It does not show `act`, `hold`, a jump, a blink or a word. So do not
  use `Crowd` for a person whose hands or face tell something farther than 14 m away.
- A far figure has the proportions of `Build {}`. `Build {}.sized(k)` is right, and another form of the body shows at the change.
- `crowd.limit` is the number of full figures. Lower it at any moment when the scene needs its time for other things.
- The way of the people is a rule of the game. `games/labcrowd/walk.blood` has it for 1,000: cells of 2 m, a walker who passes the others,
  and a push for the few that still touch. Give `Actor.tick` a `velocity` that changes slowly. A push of one tick is not a velocity.

Milliseconds for one frame of `labcrowd` with 1,000 people, Apple M3 Max, Chrome, Blood 0.0.26, a canvas of 1902x1074, quality 1, the GPU alone,
the processor busy with other work (`tools/gpu node bench/crowd/lab.mjs [safari]`). A phone was not measured. In Safari a `Scene` draws another
form of the picture. The last two columns have the times of that form, measured in Chrome.

| View | Rules, one tick | Picture, processor | GPU, 1189x671, 4 samples | Sum | GPU, form of Safari: 1902x1074, 1 sample | Sum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Over the square | 0.39 | 0.65 | 2.61 | 3.65 | 1.86 | 2.95 |
| In the crowd, about 20 full figures | 0.37 | 0.78 | 2.68 | 3.83 | 1.98 | 3.28 |
| In the crowd, all far | 0.38 | 0.69 | 2.71 | 3.78 | 2.25 | 3.40 |
| The square with no people in the picture | 0.36 | 0.05 | 1.20 | 1.61 | 1.90 | 2.34 |

The last sum has the rules and the processor time of its own run. A view with 60 full figures was not measured.

For some figures `Cast` is enough: each figure has its own pose, and all parts are instances, so the number of draw calls does not grow.
Leave the face away from 14 m. `games/labwalk/folk.blood` has villagers who walk, rest, turn and stop for the hero. `nullblood.tune("crowd", 300)`
in the console of that page makes 300.

Milliseconds for one frame of `games/labwalk`, Apple M3 Max, Chrome, `phone-large-land`, quality 1, the GPU alone, the processor busy with other work
(`tools/gpu node bench/walk/crowd.mjs`). A phone was not measured.

| Walkers | Rules, one tick | Picture, processor | GPU |
| ---: | ---: | ---: | ---: |
| 0 | 0.07 | 0.14 | 0.86 |
| 100 | 0.13 | 0.76 | 1.29 |
| 300 | 0.21 | 1.92 | 1.38 |

## What it does not do

- It has two arms and two legs. An animal needs its own rule.
- It mixes no clips of a model file with these motions.
- Clothes and hair have no physics. The hem of a coat follows the legs, and thin parts bend with the speed.
