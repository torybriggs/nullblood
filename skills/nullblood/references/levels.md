# Levels as text, and the editor

`games/lablevel` is the example. The code: `engine/level/`. Use it for each game with places that a person builds, 2D or 3D.

A level is a text with one line for each thing. A person writes it by hand, an agent changes one line, and the editor saves the same text. It is a constant in
a Blood file, so the rules have it with no load, and the same text gives the same run:

```blood items
/// games/hop/levels/yard.blood
pub const YARD: str = r"
// The light
sun      high 34   around 305   color #ffd9a0
fog      density 0.02

// The yard
start               at 0 0 6
wall                at -5.75 0 4   turn 90   scale 4 1 1
lamp                at -4.3 0 1.4   color #ffb545   power 9
gate    great       at 0 0 0
plate               at 4.2 0 4     opens great
"
```

- First the kind, then a name if a script or another thing must find it, then pairs of a value and its number. The order of the pairs is free.
- `at x y z` in meters, or `at x z`: the thing stands on the land (see below). `turn` in degrees: one number turns around y, three numbers are x, y and z. `scale`: one number or three.
- `//` starts a comment. A comment on its own line is a heading in the editor. Do not write a quote mark in a level.
- What a line does not say has its start value. The editor keeps your spaces, comments and order, and it writes only the lines that changed.

## The game says what it has

```blood items
@derive(Copy)
struct Lamp { at: math.Vec3, color: math.Vec3, power: f32 }
struct Garden { look: nullblood.level.Look, speed: f32, start: math.Vec3 = math.Vec3.ZERO, lamps: Vec<Lamp>, gates: Vec<math.Vec3>, opens: Vec<Option<u64>> }

impl nullblood.level.Stage for Garden {
    fn kinds(mut k: nullblood.level.Kinds) {
        k.level("yard", YARD)                                      // the name of its file. The first one is open at the start
        k.look()                                                   // sun, sky, fog and picture: light and lens
        k.one("feel", "How the hero moves")                        // settings: one line for the level, with no place
        k.number("speed", 6.0, 1.0, 12.0, "Meters each second")    // start, lowest, highest
        k.thing("start", "The hero starts here", 0.7, 0.7, 0.7)    // width, height and depth at scale 1, for the clicks
        k.thing("wall", "It stops the hero", 2.0, 2.0, 0.5)
        k.thing("lamp", "Roll near it to light it", 0.6, 1.9, 0.6)
        k.color("color", 0xffb545)
        k.number("power", 9.0, 0.0, 40.0)
        k.thing("gate", "A plate opens it", 2.0, 2.0, 0.4)
        k.thing("plate", "It opens a gate", 1.4, 0.1, 1.4)
        k.link("opens", "The name of a gate")
    }

    fn enter(_seed: u32, level: nullblood.level.Level) -> Garden {
        let g = Garden { look: level.look(), speed: level.one("feel").number("speed"), lamps: [], gates: [], opens: [] }
        for t in level.things {
            match t.kind {
                "start" => g.start = t.at
                "lamp" => g.lamps.push(Lamp { at: t.at, color: t.color("color"), power: t.number("power") })
                "gate" => g.gates.push(t.at)
                "plate" => g.opens.push(t.link("opens"))           // the place of that thing in `level.things`
                _ => {}
            }
        }
        g
    }

    /// The settings changed while the game runs. The editor calls it for each move of a slider.
    /// `true`: the run has them. Without `adjust` the editor starts the level again for a new setting.
    fn adjust(mut g: Garden, level: nullblood.level.Level) -> bool {
        g.look = level.look()
        g.speed = level.one("feel").number("speed")
        true
    }
}

test "the level has no fault" { assert nullblood.level.load<Garden>(YARD).report() == "" }
```

In a game, `World` has this trait, and `open` is one line: `World.enter(seed, nullblood.level.load<World>(YARD))`. A game with more levels calls
`World.enter` with the next text. Other values: `count`, `switch`, `choice("wood", "pine oak ash")`; read them with `count`, `is_on` and `choice`.
`k.middle()` after a thing that hangs in the air: its place is then its middle.

- Read the text in `enter` only, never in a tick: it asks for memory. Keep plain values in `World`.
- Keep the look in `World`, but not in `state`: light cannot change a run. Feel values do change a run.
- A fault does not stop the game. An unknown kind or value is left out, and a thing with no `at` stands at 0 0 0. `report` says which line and why. So keep the test above in each game.
- Water, a path or a zone is a thing with a scale. A light is a thing with `color`, `power` and `range`: the picture pushes it to `scene.lights`.

## A 2D level, doors and outlines

`k.flat()` makes the levels 2D: `at x y` with y up, `turn` counterclockwise as in `nullblood.r2d`, and `scale` with one number or two. Two more sorts of
value, in 3D too: `word` is a free word, for example the name of the next room, and `path` is a list of corners from the place of the thing.

```blood items
const HALL: str = r"
room                 wide 40   high 22
rock                 at 0 0        line 0,0 12,0 12,-3 0,-3
door    west         at -18 1      to shaft   side left
crawler              at 6 0        path 0,0 5,0
"
struct Room { name: str, rocks: Vec<Rock>, doors: Vec<(math.Vec2, str)> }
struct Rock { corners: Vec<math.Vec2> }

impl nullblood.level.Stage for Room {
    fn kinds(mut k: nullblood.level.Kinds) {
        k.flat()
        k.level("hall", HALL)                                      // one line for each room
        k.one("room", "The size of the room")
        k.number("wide", 32.0, 16.0, 200.0)
        k.number("high", 18.0, 9.0, 200.0)
        k.thing("rock", "Solid ground", 2.0, 2.0, 1.0)
        k.path("line", "Its corners", "0,0 4,0 4,1 0,1")           // what a new rock has
        k.thing("door", "The way to another room", 1.0, 3.0, 1.0)
        k.word("to", "The name of the room")
        k.choice("side", "left right up down")
        k.thing("crawler", "It walks on its path", 1.0, 0.8, 1.0)
        k.path("path", "The two ends of its walk", "-2,0 2,0")
    }
    fn enter(_seed: u32, level: nullblood.level.Level) -> Room {
        let r = Room { name: level.name.clone(), rocks: [], doors: [] }
        for t in level.things {
            let at = math.Vec2.new(t.at.x, t.at.y)
            if t.kind == "door" { r.doors.push((at, t.word("to"))) }
            if t.kind == "rock" {
                let corners: Vec<math.Vec2> = []
                for c in t.points("line") { corners.push(at.add(c)) }
                r.rocks.push(Rock { corners: move corners })
            }
        }
        r
    }
}

test "a room" {
    let r = Room.enter(1, nullblood.level.load<Room>(HALL))
    assert r.name == "hall" && r.doors[0].1 == "shaft" && r.rocks[0].corners.len() == 4
}
```

`level.name` says which level it is. A game with many rooms reads the others from its constants when a player goes through a door, so an edited room works together with the
rest. All rooms can also stand in one world. Then say where the zero of a level is: `fn origin(level: nullblood.level.Level) -> math.Vec3`, for example from the values of
`room`. Add `level.origin` to the place of each thing in `enter`. The editor uses the same number for its camera. In `Shown.eye` keep the camera, and in `draw` use `p.c.begin(g, nullblood.level.flat_camera(eye))`.

## A land with hills

Give `Stage` the height of the land, `fn ground(x: f32, z: f32) -> f32`. Then `at 120 -45` stands on it, and the text has no height that gets old when the land changes.
`at 120 3 -45` is a free height. The function has no `World`, so the land comes from a function or a constant. For an open world make one level for each place, with an `origin`.
`ground` gets places in the world, and the height that a thing gets counts from its `origin`.

A land that `World` keeps in a grid cannot answer from `ground`. Then give the editor `fn height(w: World, x: f32, z: f32) -> f32`, set the height of each thing with `t.on_land` in
`enter`, and give `restart(w, seed, level) -> bool`: it starts again on the same land and answers `true`. Without it, each step of a drag makes a new world.
Slumberfell does this: a step takes 6 ms on the M3 Max.

## The picture

`Picture` has `nullblood.level.Shown<World>`. Only the editor calls it, so a game without the editor can leave it out until later, but `tools/check` and `tools/build` need it as soon as
`World` has `Stage`:

- `place(view, w, gpu)`: put the things that do not move in their groups (`scene.set`). Call it from `open` too. It runs for each step of a drag, so make
  each mesh and each group in `open`, with no limit on the number of instances.
- `eye(view, camera)`: keep it. `Some`: draw from this camera, with no title and no HUD. `None`: play. After a change set `scene.cut = true`.
- In `draw`, `w.look.set(mut p.scene)` gives all light and lens values to the scene.

## The editor

`tools/build <game>`, then `tools/serve 5215 --edit` in a worktree, then `/<game>/?edit` or `/<game>/?edit=<level>`. The game draws the picture, and the editor is a layer
over it. It works only in a browser, not in `native/`. The page of a game with levels also has a small pencil that opens it. In a copy of `tools/pack`, only a game with `"open": "?edit"` in
`site/games.json` has the editor and the pencil.

- A person clicks a thing, pulls it, takes a new one from "Add", and changes its values at the right. `/` finds a thing, and Enter goes to it. `?` shows all keys. "World" has the light, the lens and the feel.
- `P` plays from the start of the level, `Shift P` from the selected thing: on it if it is wide and low, else beside it. The level needs a thing of the kind `start`. `Esc` goes back to the same place. "Tune" changes "World" during the play.
- Save writes `games/<game>/levels/<level>.blood`. The server refuses a text with a fault, and a file that changed after the page read it. The new constant is in the game
  after the next `tools/build`. The page itself always shows the file. With no such server, the browser keeps the level
  (`host/editor/local.js`): "Download" gives the file, "Open" reads one, and "Start over" brings the level of the game back.
- With `tools/serve 5215 --edit --live` and `?edit&live`, a change that an agent writes in the file is in the picture at once. Without `--live` the page looks at the file
  when its window gets the focus.
- The picture of a kind comes from the game: one thing of this kind with the settings of the open level. So `enter` must accept a level that has only one thing.
- A script uses the same orders: `nullblood.edit.pick(ids)`, `step(() => nullblood.edit.level.set(id, { at: [1, 0, 2] }))`, `play()`, `stop()`, `undo()`, `save()`, `level.text()`.
  `games/lablevel/check.mjs` plays the editor with a mouse and keys. Run it after a change in `host/editor/`.

## Cost

A game with no `Stage` gets no export and no byte. `lablevel` on the M3 Max in Node, on a shared machine: 31 lines take 0.03 ms to read and 0.04 ms to read and
start. 1,000 things with a name take 1.7 ms. A level adds no work to a tick.
