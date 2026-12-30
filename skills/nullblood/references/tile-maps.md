# A 2D level from tiles

Contents: the text of a map, walls and places in the rules, the picture, a map from the editor Tiled, a panel.

`nullblood.data.Map` reads a level from text: one letter is one tile. The text is a constant in a Blood file, so the rules, the picture and the
tests read the same level, and there is no file to load. Full example: `games/labtiles`. For a level with things at free places in 2D or
3D, use a level of the editor: `levels.md`.

## The text

```blood items
const CAVE: str = r##"
size 1
# stone solid
= plank plank
o coin
@ start
layer back
...oo...
layer walls
#......#
#..==..#
#@....o#
########
"##

test "a runner stands on the floor of the cave" {
    let map = nullblood.data.Map.read(CAVE)
    assert map.faults.is_empty()                                  // each fault says its row and column
    let start = map.places("start")[0]                            // the middle of the tile, in world units
    let hero = nullblood.feel.Runner { x: start.x, y: start.y - 0.5 }
    for _ in 0..30 { let _ = hero.tick(nullblood.feel.RunnerConfig {}, nullblood.feel.RunnerInput { move_x: 1.0 }) { p => map.stops(p) } }
    assert hero.grounded && hero.x > 2.0
    let coin = map.tile("coin")
    assert map.at(1, 6, 1) == coin                                // layer 1, column 6, row 1 from the bottom
    map.set(1, 6, 1, 0)                                           // the player took it
    assert map.at(1, 6, 1) == 0 && map.solids().len() == 3        // the floor and two walls
}
```

- Before the first layer, a line is a letter, its name and what it stops: `solid`, `plank` (you jump up through it and stand on it) or
  nothing. `.` and a space are empty. `size` is the side of a tile in world units.
- y is up and row 0 is the last line of the longest layer. Give each layer the same number of lines. The bottom left corner of the map is (0, 0).
- `map.stops(probe)` is the question of `Runner.tick`. If `map` is a field of the same `World` as the runner, tick a copy:
  `let hero = w.hero`, tick `hero`, then `w.hero = hero`.
- `map.set(layer, col, row, tile)` changes a tile in play: a wall that breaks, a door. It also changes what stops a body.
- `map.solids()` joins the solid tiles into few large boxes, for `nullblood.phys`, `nullblood.rigid` or the shadows of lamps (`block_rect`). Call it
  in `open` and after a `set`, not in each frame.
- Prove that the player can finish: the last test in `games/labtiles/world_tests.blood` runs and jumps from each place and finds each thing.

## The picture

Walk over the cells in view (`c.bounds()`) and draw each one: `Picture.cells` in `games/labtiles/view.blood`. Look at the neighbors with
`map.wall(col, row + 1)` to give a stone a light top edge. With sprites for each tile, give `map.layers[i].cells` to `nullblood.r2d.Tiles`:
cell `n` is `map.tiles[n - 1]` and shows `images[n - 1]`.

## A map from Tiled

[Tiled](https://www.mapeditor.org) is a free editor. Save the map as `games/<game>/levels/<name>.tmj` and run `tools/tiled <game>`. It writes
`<name>.blood` with the text above as `NAME_TILES`. Commit both files. `tools/check` stops when they are not the same.

- Use an orthogonal map with square tiles, and embed the tile set (or save it as `.tsj`).
- The class of a tile is its name. Its properties are `wall` (`solid` or `plank`) and `letter`. The map property `size` is the tile in world units.
- An object layer becomes `NAME`, the text of a 2D level (`k.flat()`, `levels.md`): `gate north at 12 3 scale 1 2 open off`. The class is the kind, and the
  properties are the values.
- Not used: turned tiles, polygons (only their box), infinite maps, `.tsx` tile sets.

## A panel

`c.panel(image, cut, x, y, w, h, border, style)` draws a frame of any size from one small image. The corners (`cut` texels) keep their form.
Example: the wooden sign in `games/labtiles/view.blood`.
