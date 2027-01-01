# Files, pictures, models and data

Contents: what goes where, sound and music, pictures on surfaces, sprites and sheets, models, data for the rules, the license.

| You have | Put it | Read it with |
| --- | --- | --- |
| Pictures for surfaces in 3D (PNG, JPEG, WebP) | `games/<game>/assets/` | `nullblood.r3d.Pictures` |
| Sprites and sheets for the 2D canvas | `games/<game>/assets/` | `atlas.load`, `atlas.sheet` |
| A picture for your own shader | `games/<game>/assets/` | `gpu.load_image(texture, "wall.png", layer)` |
| A Blender file | `games/<game>/source/` | `tools/blender` makes a `.glb` in `assets/` |
| A `.glb` model with bones and clips | `games/<game>/assets/` | `nullblood.asset.Models` |
| Other bytes for the drawing | `games/<game>/assets/` | `gpu.load_file`, then `gpu.result` in each `draw` until it gives the words |
| Data for the rules: maps, waves, tables | A `.blood` file | `const` (`blood.md`, "Data for the rules") |
| Sound that the synth can make | No file | `docs/audio/README.md` |
| Recorded sound, a voice, a song | `games/<game>/assets/` | `audio.file`, see below |

A game that needs another game (`Dep` in `package.blood`) gets the files of both. If the code names one file that is different in the two games, the build stops and says so.

The rules cannot read a file, because its arrival is at another tick in each run. If one file has both (a level with textures and walls), write
a converter script that makes two results: a `.blood` file for the rules, and a file in `assets/` for the picture. Keep the converter in `games/<game>/`.

## Sound and music

```blood hear
let rain = audio.file("rain.m4a", 1.0, 21.0)                      // a loop from second 1 to second 21
if w.t == 1 { let _ = audio.start(rain.wide(), 0.5) }             // `wide` is stereo, `sound` is one point
if w.t == 90 { audio.play(rain.part(21.75, 11.0), 0.8) }          // a piece of the file, one time
audio.music(nullblood.audio.Song.of(audio.file("nocturne.m4a", 1.0, 46.714), 63.0))
```

All rules, sizes and formats: "Sound files" in `docs/audio/README.md`. Example: `games/labrain`.

## Pictures

The first picture waits for each file that `View.open` asks for. After that, `gpu.load_file` stops nothing: to start a large file with no
wait, ask for it in the first `draw`, and draw without it until `gpu.result` gives the words. A model works the same way (`models.body`).
If a scene must not begin without a file, mark it where you need it: "A scene that needs its model" below.
A picture of `load_image` is different: the frame that asks for it uses it, so a picture that is asked for later stops the game until it is
there. Ask for it in `open`. A capture waits for all of them. For pictures that come and go during play use `nullblood.gfx.Shelf`: the game does not wait for them, and it can free
them ("Places that come and go" in `large-worlds.md`). One picture above about 2048 x 2048 belongs in
`nullblood.gfx.Paintings`, which packs it to a quarter of the memory ("One large painting" in the same page). A file is resized to its place. A game that uses none of these calls does not download their code.

### On surfaces in 3D

```blood open
let art = nullblood.r3d.Pictures.open(mut g, mut s, 4)                // room for 4 materials
let brick = art.add(mut g, mut s, nullblood.r3d.Photo {
    color: "brick.webp", normal: "brick-normal.webp", rough: "brick-rough.webp", size: 2.7    // meters for one repeat
})
let poster = art.add(mut g, mut s, nullblood.r3d.Photo { color: "poster.webp", wrap: true })      // on the UV of the mesh, 0 to 1
let wall = s.mesh(nullblood.r3d.box(8.0, 3.0, 0.4))
let _ = s.place(wall, nullblood.r3d.Instance { material: brick }, art.look)                       // `art.look`: necessary
```

- With no `wrap` the picture comes from the three sides of the object, so boxes, floors and columns need no UV. The pictures must repeat with no seam.
- `normal` is the OpenGL kind (green is up), as in glTF. `rough` is gray. `shade: true`: the red of `rough` is occlusion ("ARM" and "ORM" files).
- `tint`, `dull` (roughness), `metal`, `relief`, `coat` change the picture. `stain: 0.4` hides the repeats of a large floor.
- One group can mix the materials of one `Pictures`: `Instance.material` selects the picture.
- Each material needs 11 MB of GPU memory at 1024 x 1024 (`high`, `ultra`), and 3 MB at 512 x 512 (`low`, `medium`).
- Cost on a MacBook (Chrome, GPU alone): a full screen of pictures adds 0.02 ms at quality 1 (764 x 1160) and 0.06 ms at quality 2 against plain
  materials. Phone cost: not verified.
- Example, with a script that makes the pictures: `games/labyard`.

### Sprites and sheets in 2D

```blood items
fn sprites(mut g: nullblood.gfx.Gpu) -> (nullblood.r2d.Canvas, nullblood.r2d.Sprite, nullblood.r2d.Sheet) {
    let atlas = nullblood.r2d.Atlas.new(1024)
    let ship = atlas.load("ship.png", 64, 48)                     // its size in the atlas, in texels
    let hero = atlas.sheet("hero.png", 8, 2, 48, 48)              // 8 columns, 2 rows, each 48 x 48
    (nullblood.r2d.Canvas.open(mut g, atlas), ship, move hero)        // open the canvas after the last `load`
}
fn draw_hero(mut c: nullblood.r2d.Canvas, hero: nullblood.r2d.Sheet, seconds: f32) {
    c.sprite(hero.play(seconds, 12.0, 0, 8), 0.0, 0.0, 2.0, 2.0, nullblood.r2d.Style {})     // 12 pictures each second, 8 from number 0
    c.sprite(hero.frames[9], 3.0, 0.0, 2.0, 2.0, nullblood.r2d.Style {})                     // one picture
}
```

`play` has a last argument `once`: true stops at the last picture. A sprite from a file and one from `atlas.paint` are equal for all calls.

### In your own shader

A texture for `load_image` has the format `rgba8unorm-srgb` and the usage `TEXTURE_BINDING | TEXTURE_COPY_DST | TEXTURE_TARGET`. The
picture gets the size of the texture. A pass after it sees the picture, so `Mips.fill` works at once.

## Models

```blood open
let models = nullblood.asset.Models.open(mut g, mut s)                // one time
let fox = models.body(mut g, "fox.glb")                           // one body for each copy that you show
// In each `draw`, before `s.draw`:
models.update(mut g, mut s)
models.show(mut s, fox, math.Mat4.from_translation(math.Vec3.ZERO), "Run", w.t.to_f32() * nullblood.DT)
```

- A model with bones needs `s.draw_extra(mut g, nullblood.r3d.skin_part)` in place of `s.draw(mut g)`.
- A body is invisible until its file is there: `models.ready`. `models.problem` tells what is wrong with a file. `models.clips` gives the names of the clips.
- Holes (alpha), two sides and vertex colors come from the file: `plants.md`, "Models with holes".
- Many files use centimeters. Put the scale in the matrix.
- In play a model needs some drawn frames until it is there. A capture waits for it.
- `tools/blender games/<game>/assets/fox.glb` tells the size, the triangles, the clips and the faults of a file, and makes a picture of it. It also makes
  the `.glb` from a Blender file: `model.md`, "Blender".
- Example: `games/labmodel`.

### A scene that needs its model

The rules can't know when a download ends, so the picture tells it. Ask for the file early, and mark it only where the scene can't be without it:

```blood items
/// In each `draw`. `near`: the boss comes soon. `night`: the scene with the boss.
fn draw_boss(mut g: nullblood.gfx.Gpu, mut s: nullblood.r3d.Scene, mut models: nullblood.asset.Models, mut boss: Option<nullblood.asset.Body>, near: bool, night: bool, seconds: f32) {
    models.update(mut g, mut s)
    if near && boss is .None { boss = .Some(models.body(mut g, "boss.glb")) }    // it loads while the player walks
    let .Some(body) = boss else { return }
    if !night { return }
    models.need(mut g, body)                                                     // only the rest of the load stops the game
    models.show(mut s, body, math.Mat4.IDENTITY, "Idle", seconds)
}
```

- While the body is not there, the player sees the last picture and no tick runs. Then the game draws the same tick again with the body in it.
  So the scene begins at the same tick in each run, and a recording stays equal.
- One frame can run some ticks before it draws. So put the mark at the start of the scene, not at its first blow.
- For other files: `gpu.need_file(file)` in each `draw` that can't show its scene without the words. `gpu.result` gives them in the next `draw`.
- After one second a small line moves at the bottom of the screen. Sound that plays goes on. A tap or a key of that time counts at the next tick.
- A file that is missing or broken stops nothing, and after a minute the game goes on in any case. Then `models.ready` is false: the scene must be
  possible without the body.
- Later stays the normal way. Each mark is a stop that a player with a slow line feels.

### From a walk to a run

```blood open
let models = nullblood.asset.Models.open(mut g, mut s)
let robot = models.body(mut g, "robot.glb")
let stride = nullblood.asset.Stride.new("Walking", 1.5, "Running", 2.3)   // one for each body, with the speeds of the clips
// In each `draw`, in place of `show`. The last two: the speed of the body in m/s, and the seconds since the last picture.
models.update(mut g, mut s)
models.stride(mut s, robot, math.Mat4.from_translation(math.Vec3.ZERO), mut stride, 1.8, 1.0 / 60.0)
```

- The speed selects the mix of the two clips. A full change takes 0.25 s or more, also when the speed jumps.
- The feet stay in phase: the two clips go through one round together. The engine compares the places of the bones and finds how far one clip is
  ahead. The clips must stay in place: a file that moves its hips over the ground does not fit.
- The way of the body turns the round, so the feet do not slide, if the two speeds are correct. Find them in a clip: how far does a foot that is
  on the ground go back in one second, times the scale in the matrix? Then look at one foot in a film.
- During the change itself a foot can slide a little. A soft change of the speed hides it.
- A foot that is on the ground can also move in the file itself. In the robot of `labmodel` it moves 2 to 8 cm in one step. The engine does not
  correct this. Look at the feet in a film before you take a file.
- Each clip must have one round: one step with the left foot and one with the right. A walk of an animal does not fit a gallop.
- At a speed of 0 the figure stops in its step. Call `show` with a clip in which it stands.

## License

Use only a file whose license permits it in this project. Write the source, the author and the license in `assets/LICENSE.md`, and the
credit in the text of the gallery card. Also add it to `THIRD-PARTY-NOTICES.md`. A paid file or an account needs the OK of the person that you work for.
