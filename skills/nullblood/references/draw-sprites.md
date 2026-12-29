# Characters, props and scenes that you draw in code

Contents: a character, look at it, the method, movement in frames, a live body, pixel art, a scene, light on it, common faults, the cost.

`nullblood.draw` paints a picture one time, in `View.open`, into the atlas of the canvas. A frame then draws one sprite, so detail costs
nothing. There is no art file. Examples: `games/labdraw` (one hero and one wood), `games/heartstitch/art` (a full game).
`tools/api draw` has each name.

## A character

A picture has **parts**, from the back to the front. A part has one `Paint` and one or more shapes, which join to one form. The pen makes
the light, the shade, the rim and the line of that form. You give a silhouette and three colors.

```blood items
fn rgb(hex: u32) -> nullblood.r2d.Color { nullblood.r2d.Color.hex(hex) }

/// All parts of a figure share one line and one light. `on` parts have no line.
fn coat(fill: u32, light: u32, dark: u32) -> nullblood.draw.Paint {
    nullblood.draw.Paint { fill: rgb(fill), light: rgb(light), dark: rgb(dark), bevel: 5.0, blur: 0.4, edge: rgb(0x2a1a34), outline: 0.7, weight: 0.6 }
}

/// A round bird that looks to the right. (0, 0) is the ground below the feet. `t` goes from 0 to 1 through the movement.
fn bird(mut p: nullblood.draw.Pen, t: f32) {
    let hop = (t * 6.2831853).sin()
    let (wide, tall) = (1.0 + hop * 0.04, 1.0 - hop * 0.04)
    p.part(coat(0xe08a3a, 0xffc46a, 0x9c4a2e))                      // the feet, behind all
    p.stroke([-3.0, 8.0, 1.6, -3.6, 1.0, 1.6, -3.6, 1.0, 1.6, 0.6, 0.6, 1.0])
    p.stroke([4.0, 8.0, 1.6, 3.6, 1.0, 1.6, 3.6, 1.0, 1.6, 7.8, 0.6, 1.0])
    p.push(0.0, 5.0, 0.0, wide, tall)                               // one joint: the parts in it squash together
    p.part(coat(0x2f6f9c, 0x7cc4dc, 0x1c3566))
    p.stroke([-8.0, 8.0, 7.0, -17.0, 9.0, 5.0, -23.0, 13.0, 1.0])   // x, y, width: a tail
    p.part(coat(0x3f8fb8, 0xa4e4ea, 0x23478a))
    p.blob([0.0, 0.0, 11.0, 4.0, 13.0, 14.0, 10.0, 25.0, 1.0, 29.0, -8.0, 24.0, -12.0, 12.0, -9.0, 3.0])
    p.part(nullblood.draw.Paint { fill: rgb(0xffe9c4), dark: rgb(0xd8a68a), bevel: 5.0, on: true })
    p.ellipse(7.0, 9.0, 9.0, 11.0)                                  // `on`: only inside the body
    p.part(coat(0xf2a63c, 0xffd97a, 0xb05a2a))
    p.polygon([11.0, 22.0, 20.0, 18.4, 11.0, 15.6], 0.8)
    p.part(nullblood.draw.Paint { fill: rgb(0x1a1226) })
    p.ellipse(7.0, 20.6, 1.9, 2.5)
    p.part(nullblood.draw.Paint { fill: nullblood.r2d.WHITE })
    p.circle(7.7, 21.6, 0.8)
    p.part(coat(0x2f6f9c, 0x7cc4dc, 0x1c3566))                      // the wing covers the body: the nearest part is last
    p.push(-3.0, 17.0, 0.16 * hop)
    p.blob([3.0, 1.0, 1.0, -7.0, -6.0, -11.0, -13.0, -10.0, -8.0, -4.0, -5.0, 2.0])
    p.pop()
    p.pop()
}

struct Birds { idle: nullblood.draw.Art }

fn Birds.paint(mut atlas: nullblood.r2d.Atlas) -> Birds {
    let box = nullblood.draw.Box { left: -26.0, bottom: -2.0, right: 24.0, top: 38.0 }   // space for the line and for each pose
    Birds { idle: nullblood.draw.paint(mut atlas, "bird.idle", box, 3.6, { mut p, t => bird(mut p, t) }, 8, 1.2) }
}
```

- In `open`: `let atlas = nullblood.r2d.Atlas.new(1024)`, then `Birds.paint(mut atlas)`, then `nullblood.r2d.Canvas.open(mut g, atlas)`.
- In `draw`: `p.birds.idle.show(mut p.c, x, y, seconds, side, size, turn, style)`. (0, 0) of the picture goes to (x, y). `side` is -1 for a look to the left.
- The `3.6` is texels for each unit. Units × texels must be the size on the best screen in pixels. More is a waste, and less is soft.
- Shapes: `circle`, `ellipse`, `taper` (a limb), `round_rect`, `polygon`, `blob` (a smooth curve through points; a point two times is a corner),
  `stroke` (x, y, width). `cut()` makes the next shapes of the part a hole. `push` and `pop` are a joint.

## Look at it

```sh
tools/sprite <game> bird          # .build/<game>/sprites.png in some seconds, with no GPU
tools/sprite <game> bird --clip   # also a clip of each movement at its own speed
```

Open the sheet each time. A movement has all its frames in large, the true size on a dark, a light and a checked ground, the silhouette
at 40 pixels, and a gray copy. A picture with one frame has the same views at 200 pixels or less. Write down the worst thing, then repair that thing. Four to six turns make a good figure.

## The method

1. **Silhouette first.** Draw only the large forms, with one color. The black picture at 40 pixels must say who it is and what it does.
   Give it one large form, one medium form and one small mark that no other figure has: a hat, a tail, a horn.
2. **Three values.** `light`, `fill` and `dark` of a part must be clearly different in the gray copy. Move the hue too: light goes to yellow, and shade goes
   to blue or purple. A `dark` that is only a darker `fill` looks like dirt.
3. **One light.** It comes from the top left (`p.light`). All pictures of a game have the same one.
4. **Contrast with the ground.** A dark figure needs a light scene or a `rim`. A light figure needs a dark line.
5. **Detail last, and only at the face and the hands.** Two marks that you can see on a phone are better than ten that you cannot.
6. **Texture**: `grain` is a dry brush, `plates` is stone or scales, `rough` breaks the border. Use one of them for each part.

## Movement in frames

For a small foe, a bird or a thing. For a hero that the player steers, make a live body: the next section.

Write one function for the body with a `Pose`, and one small function for each movement that gives the pose at `t`: `games/labdraw/tuck.blood`.

- Frames: 6 for a breath, 8 to 10 for a run, 4 to 5 for a strike or a jump. With `once` the last frame stays.
- A strike has a start, a hit and an end. The first frame must already show the way it goes.
- Things that hang (hair, a cape, a bag) follow one eighth of a cycle late.
- Play the run from the distance: `x / length of a cycle`. Then the feet do not slide.
- A figure whose parts follow the rules (a boss, a chain) is not one picture. Paint each part, and `show` it at its joint: `games/heartstitch/art/cairn.blood`.

## A live body

A hero of frames changes from one picture to the next with a jump. A live body has **one pose for each picture of the screen**: a few numbers, which the
code mixes. A new act starts from the pose that the player saw last, so each act goes into each other act. In Heartstitch it costs the same as the frames:
0.26 ms of the GPU and 0.4 ms of the processor on an M3 Max.

**The parts.** Paint only the head and the chest (`nullblood.draw`): they do not change their form. Draw the legs, the arms, the coat and the cloak on the canvas
each time. From the back to the front: cloak, weapon, far arm, far leg, near leg, coat, chest, head, near arm.

**The pose** says where the hip, the two feet and the two hands are, and the turn of the chest and the head. Never give the angle of a knee: two bones find it.
A foot counts from the ground, so it stays there when the hip moves. A hand counts from the hip in the chest, so it goes with the lean.

```blood items
@derive(Copy)
struct Limb { x: f32 = 0.0, y: f32 = 0.0 }
fn Limb.mix(a: Limb, b: Limb, k: f32) -> Limb { Limb { x: std.f32.lerp(a.x, b.x, k), y: std.f32.lerp(a.y, b.y, k) } }

/// In units, for a body that looks to the right. (0, 0) is the ground between the feet. The values are a stand.
@derive(Copy)
struct Stance {
    hip: f32 = 16.5, lean: f32 = 0.06, nod: f32 = 0.0
    near: Limb = Limb { x: 4.0 }, far: Limb = Limb { x: -4.0 }, hand: Limb = Limb { x: 7.0, y: 3.0 }
    /// The direction of the weapon in the world. 0 is to the front, and 1.57 is up.
    blade: f32 = -0.4
}
fn Stance.mix(a: Stance, b: Stance, k: f32) -> Stance {
    Stance {
        hip: std.f32.lerp(a.hip, b.hip, k), lean: std.f32.lerp(a.lean, b.lean, k), nod: std.f32.lerp(a.nod, b.nod, k), blade: std.f32.lerp(a.blade, b.blade, k)
        near: a.near.mix(b.near, k), far: a.far.mix(b.far, k), hand: a.hand.mix(b.hand, k)
    }
}

/// A pose that starts to come at tick `from` and is complete `ticks` later.
@derive(Copy)
struct Beat { pose: Stance, from: f32 = 0.0, ticks: f32 = 1.0 }
fn at_beat(beats: [Beat], tick: f32) -> Stance requires beats.len() > 0 {
    let pose = beats[0].pose
    for b in beats {
        let k = std.f32.clamp((tick - b.from) / b.ticks, 0.0, 1.0)
        if k > 0.0 { pose = pose.mix(b.pose, k * (2.0 - k)) }           // fast first, then slow
    }
    pose
}

/// A cut of 16 ticks. The rules hit in the first tick, so the first pose is the full reach. Then the weight falls, holds, and comes back.
const CUT: [Beat; 4] = [
    Beat { pose: Stance { hip: 15.0, lean: 0.50, nod: -0.45, near: Limb { x: 18.0, y: 2.0 }, far: Limb { x: -14.0, y: 1.0 }, hand: Limb { x: 11.0, y: 16.0 }, blade: 0.2 } }
    Beat { from: 1.0, ticks: 2.5, pose: Stance { hip: 10.0, lean: 0.80, nod: -0.60, near: Limb { x: 17.0 }, far: Limb { x: -15.0 }, hand: Limb { x: 11.0, y: 14.0 } } }
    Beat { from: 9.0, ticks: 4.0, pose: Stance { hip: 13.0, lean: 0.40, nod: -0.30, near: Limb { x: 11.0 }, far: Limb { x: -8.0 }, hand: Limb { x: 8.0, y: 6.0 } } }
    Beat { from: 13.0, ticks: 3.0, pose: Stance {} }
]

/// One foot of a run. The first half of the cycle is on the ground, and it goes back at the speed of the ground.
fn stride(t: f32) -> Limb {
    let k = t.fract()
    if k < 0.5 { return Limb { x: 11.0 - k * 44.0 } }
    Limb { x: -11.0 + (k - 0.5) * 44.0, y: ((k - 0.5) * 6.2831853).sin() * 9.0 }
}
fn running(t: f32) -> Stance {
    Stance { hip: 14.6 + (t * 12.566371).sin() * 0.9, lean: 0.36, nod: -0.22, near: stride(t), far: stride(t + 0.5), hand: Limb { x: -6.0, y: 4.0 }, blade: 3.4 }
}

@derive(Copy, Eq)
enum Doing { Stand, Run, Cut }

/// What the body and the cloak remember between two pictures.
@derive(Copy)
struct Living { act: Doing = .Stand, pose: Stance = Stance {}, from: Stance = Stance {}, blend: f32 = 0.0, time: f32 = 0.0, cloth: [f32; 6] = [-1.6; 6] }

fn Living.move_to(mut l: Living, act: Doing, tick: f32, cycle: f32, dt: f32) {
    if act != l.act {
        l.act = act
        l.from = l.pose
        // A blow, a dash and a wound start at once. A walk to a stand takes 0.07 s, a fall 0.09 s, a kneel 0.14 s.
        l.blend = if act == .Cut { 0.0 } else { 1.0 }
    }
    l.time += dt
    let breath = (l.time * 2.2).sin()
    let pose = match act { .Stand => Stance { hip: 16.5 + breath * 0.4 }, .Run => running(cycle), .Cut => at_beat(CUT, tick) }
    l.blend = std.f32.max(l.blend - dt / 0.07, 0.0)
    l.pose = pose.mix(l.from, l.blend * l.blend)
}

/// Two bones of `bone` units from (x, y) to (u, v). `side` is 1 for a knee and -1 for an elbow.
fn two_bones(mut c: nullblood.r2d.Canvas, x: f32, y: f32, u: f32, v: f32, bone: f32, side: f32, s: nullblood.r2d.Style) {
    let (dx, dy) = (u - x, v - y)
    let n = std.f32.max((dx * dx + dy * dy).sqrt(), 0.1)
    let bend = std.f32.max(bone * bone - n * n * 0.25, 0.0).sqrt() * side
    let (mx, my) = ((x + u) * 0.5 - dy / n * bend, (y + v) * 0.5 + dx / n * bend)
    c.taper(x, y, mx, my, 3.8, 3.0, s)
    c.taper(mx, my, u, v, 3.0, 2.2, s)
}

/// (x, y) are the feet, `vx` and `vy` the speed, all in units. `side` is -1 for a look to the left.
fn Living.show(mut l: Living, mut c: nullblood.r2d.Canvas, x: f32, y: f32, vx: f32, vy: f32, side: f32, dt: f32) {
    let p = l.pose
    let (sin, cos) = (-p.lean).sin_cos()
    let neck = Limb { x: -12.0 * sin, y: p.hip + 12.0 * cos }
    let hand = Limb { x: p.hand.x * cos - p.hand.y * sin, y: p.hip + p.hand.x * sin + p.hand.y * cos }
    let (dark, light) = (nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0x18213a)), nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0x33486a)))
    // The cloak: each link turns to the wind, and later than the link before it. It cannot stretch and has no knots.
    let (wx, wy) = (-vx - side * 12.0, -vy - 30.0)
    let goal = wy.atan2(wx)
    let (cx, cy) = (x + neck.x * side, y + neck.y)
    for i in 0..6u64 {
        let k = i.to_f32() / 5.0
        let before = if i == 0 { goal } else { l.cloth[i - 1] }
        let miss = before + (l.time * 9.0 - i.to_f32()).sin() * 0.14 - l.cloth[i]
        l.cloth[i] += (miss - (miss / 6.2831853 + 0.5).floor() * 6.2831853) * (1.0 - (-dt * 26.0 * (1.2 - 0.6 * k)).exp())
        let (ex, ey) = (cx + l.cloth[i].cos() * 5.0, std.f32.max(cy + l.cloth[i].sin() * 5.0, y + 1.0))
        c.taper(cx, cy, ex, ey, 6.0 - k * 4.0, 5.2 - k * 4.0, light)
        cx = ex
        cy = ey
    }
    c.push(x, y, 0.0, side, 1.0)
    let (bs, bc) = p.blade.sin_cos()
    c.taper(hand.x, hand.y, hand.x + bc * 26.0, hand.y + bs * 26.0, 1.4, 0.4, nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0xffc24a)))
    two_bones(mut c, 0.0, p.hip, p.far.x, p.far.y + 1.5, 9.0, 1.0, dark)
    two_bones(mut c, 0.0, p.hip, p.near.x, p.near.y + 1.5, 9.0, 1.0, light)
    c.taper(0.0, p.hip, neck.x, neck.y - 2.0, 7.0, 9.0, dark)          // yours: `chest.show(...)` with the turn `-p.lean`
    c.push(neck.x, neck.y, -p.lean - p.nod)
    c.circle(1.0, 5.0, 6.0, light)                                     // yours: `head.show(...)`
    c.pop()
    two_bones(mut c, neck.x, neck.y - 2.0, hand.x, hand.y, 6.5, -1.0, light)
    c.pop()
}
```

```blood draw
let body = Living {}                                                            // yours is `p.body`: it must stay between the pictures
let (speed, dt) = (90.0f32, 0.016f32)
// The cycle of a run comes from the distance, so the feet do not slide: here one cycle is 78 units.
body.move_to(.Run, 0.0, w.x / 78.0, dt)
body.show(mut p.c, w.x, w.y, speed, 0.0, 1.0, dt)
```

**What goes first, and what goes last.** Write this order into the beats and the late parts. It is most of the life in a figure.

| Motion | First | Last |
| --- | --- | --- |
| Strike | the hand and the weapon | the hip, then the cloak. The head looks at the target all the time |
| Hit | the hips go away from the blow | arms and feet stay at the blow, the head goes last |
| Dash | the chest is flat in tick 3 | at the end the feet stop, and the cloak flies past the body |
| Turn | head and chest look to the new side | one long leg behind takes the old speed, the cloak still flies the old way |
| Jump | the rear leg is straight | the knees fold after 3 ticks. Before the ground the rear leg goes down first |
| Landing | the heels touch with long legs | the hip is lowest 3 ticks later, the cloak is still above |

**Numbers that we trust**, at 60 ticks each second, for a body of 34 units:

- The rules hit in the first tick, so there is no wind-up. Hold the end pose longer than the way to it: a strike is 2 ticks of reach, 6 of hold, 8 of return.
- Two strokes in a row need two silhouettes: one from high to low into a deep lunge, one from low to high with a tall body.
- A pose of 2 ticks is invisible. If the rules turn a run in 2 ticks, the picture remembers the turn for 9 ticks. It does the same for the end of a dash (0.15 s) and
  the push from a wall (5 ticks). Such a memory is one number that goes from 1 to 0.
- A stop of the rules (a hit) holds the time of the rules. Give a wound the time of the picture: the body then opens in the stop.
- Never hide the hero in the tick of a touch. The player must see what happened: 20 ticks or more, then the dark.
- When the body gets a new speed in one tick (a hit, the end of a dash), give the wind of the cloak a push of 14 to 17 tiles each second the other way. It dies in 0.2 s.
- The lean of a start and a stop is the acceleration, with a limit of 0.24 rad. It follows at a rate of 16 each second, the head at 32.
- A stand: one breath in 2.9 s, the hand and the head a little later, and the weight from one foot to the other in 10 s.

**The way to work.** Take real footage with a free license, write down which part goes first and the time of each step, and set the beats. Then capture **each** tick
(`tools/play <game> --script <file> --shots every:1 --frames <folder>`), put 12 of them in one picture, and name the worst thing. Three turns or more for each motion.
Look at the size of a phone also. The full example is `games/heartstitch/art/hero_poses.blood` (poses), `games/heartstitch/art/hero_live.blood` (cloak and memory) and
`docs/showcase/heartstitch-motion.md` (notes of the footage).

## Pixel art

For a thing of 8 to 24 squares, write it as text. Each character is one square of 1 unit, and `.` is clear.

```blood items
fn gem(mut p: nullblood.draw.Pen) {
    let colors = [nullblood.r2d.Color.hex(0x2a1436), nullblood.r2d.Color.hex(0x3aa6c8), nullblood.r2d.Color.hex(0xd8fbff)]
    p.pixels(-4.0, 0.0, [
        "..####..",
        ".#owwo#.",
        "#owoooo#",
        "#oooooo#",
        ".#oooo#.",
        "..#oo#..",
        "...##..."
    ], "#ow", colors)
}
```

- Paint it with a whole number of texels for each unit: 6 is good. Then the squares have hard borders at each size.
- A movement is one text for each frame: choose it by `t`.
- Do not mix it with smooth parts in one game: the two styles do not go together.

## A scene

Four or five pictures make a full forest. `spots` puts them in places from a seed and fills each form of screen, for a world with no end.
A layer that moves slowly looks far away.

```blood draw
let c = nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(256))                  // yours is `p.c`, from `open`
let high = 60.0                                                                // the height of the camera above the ground
c.parallax[1] = 0.3
c.parallax[2] = 0.6
c.begin(g, nullblood.r2d.Camera { x: w.x, y: high, see_w: 200.0, see_h: 150.0 })
for layer in 1u64..3 {
    c.on(layer)
    let far = layer == 1
    let mist = if far { nullblood.r2d.Color.hex(0xb9cdb4) } else { nullblood.r2d.Color.hex(0x4d7480) }
    let field = nullblood.draw.Field { step_x: if far { 30.0 } else { 70.0 }, wide: 50.0, y: -high * (1.0 - c.parallax[layer]), seed: 3 }
    nullblood.draw.spots(mut c, field) { mut c, s =>
        // Yours: trees[s.pick(2)].show(mut c, s.x, s.y, 0.0, s.side(), 0.8 + s.b * 0.4, 0.0, nullblood.r2d.Style.of(mist))
        c.round_rect(s.x, s.y + 40.0, 8.0 + s.b * 6.0, 80.0, 3.0, nullblood.r2d.Style.of(mist))
    }
}
c.end(mut g)
```

- Paint far pieces in gray and give them the color of the air in `Style.of(mist)`. One picture then serves each layer and each time of the day.
- From the back to the front: less mist, more contrast, larger pieces, more speed. Put a row of `nullblood.draw.cloud` pictures between two layers.
- Keep the middle quiet. The layer behind the hero has one value, and the hero has the other.
- Large ground is a mesh and not a sprite: "Rock, ground and other large forms" in `draw-2d.md`.

## Light on it

Give `nullblood.r2d.Style { lit: true }` to `show`, set `c.ambient` below white, and add `c.light(...)`. The colors that you painted stay, and the lamp adds to them.
A lamp needs three things: its body, a soft halo with `blend: .Add`, and the `c.light`. With light blockers, `c.seep` lets the light fade into the stone.

## Common faults

| You see | Cause |
| --- | --- |
| A crack or a stripe is on the wrong part | `on` clips to the last part that is not `on`. Put it directly after its part. |
| A line is thick on a small copy | `push` does not scale `outline` and `soft` of a paint, or `glow` of a canvas style. Give smaller numbers. |
| The border of the picture cuts a form | The `Box` is too small for one of the poses, for the line or for `drop`. |
| A halo has a square border | The radius plus `soft` must stay in the box. |
| Trees hang above the ground | A slow layer goes up less with the camera. Its ground is at `-camera height × (1 - parallax)`. |
| `Atlas.store` stops with an assert | The atlas is full. `tools/sprite` tells how much is in use. Take fewer texels for far things, then a larger atlas. |
| The form is flat | `bevel` is 0, or `light` and `dark` are clear. |
| Far borders show steps | A picture with few texels needs `soft` of 1 texel or more. |

## The cost

A frame pays for one sprite. `open` pays for all: large pictures and many frames cost the most. `tools/sprite` prints the time and the part of the atlas in use.
Heartstitch has a 2048 atlas with the head and the chest of the hero, three enemies and a boss.
