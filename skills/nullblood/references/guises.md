# Tincture, guises: effects that one object wears

Contents: the guises, a hit flash, a shield with rings, dissolve and fade, figures and models, limits.

Tincture is the name of the shaders and special effects of Nullblood: this page, `glass.md`, `screen-effects.md`, `sprite-guises.md` and `shaders.md`.

A guise is an effect that one object wears for a time: a hit flash, an outline of light, frost, water, snow, stone, a hologram, a shield, a
change of color, or a dissolve with a burning edge. It lies over the look of the object, and the look stays as it is. It works on your own meshes, on figures
with bones, and on models from files, at each quality, and also on `matte` and painted `glow` looks.

```blood open
s.open_guises(mut g)                                              // one time, before the first `draw`
let cold = s.guise(nullblood.r3d.Guise { frost: 0.8 })
let stone = s.group(s.mesh(nullblood.r3d.sphere(0.5)), [nullblood.r3d.Instance { guise: cold }])
s.set_guise(cold, nullblood.r3d.Guise { frost: 0.4, flash: 1.0 })    // in any frame: no shader compiles
```

Draw the scene with the part for it, in place of `s.draw(mut g)`: `s.draw_extra(mut g, nullblood.r3d.guise_part)`. With a skin too, call both parts in one function:

```blood open
s.draw_extra(mut g, { mut s, mut g, m => { nullblood.r3d.skin_part(mut s, mut g, m); nullblood.r3d.guise_part(mut s, mut g, m) } })
```

| Field | What it does |
| --- | --- |
| `flash`, `flash_color` | One flat color. For a hit, start at 1 and go to 0 in about 0.15 s |
| `rim`, `rim_color` | Light at the outline. For a thing that you can take, or a target |
| `frost` | Ice grows over it, with white rime at the border |
| `wet` | Dark and glossy, with drops that run down |
| `snow` | Snow on the parts that look up |
| `stone` | It turns to stone, and its own light goes out |
| `hologram`, `hologram_color` | Lines of light that you can see through. Needs `can_dissolve` |
| `shield`, `shield_color` | A net of light. `strike` makes a ring in it |
| `heat` | Fire in the cracks of a dark crust |
| `tint` | Multiplies the color, also above 1 |
| `dissolve`, `edge_color`, `edge` | It burns away: 0 is whole, 1 is gone. Needs `can_dissolve` |
| `from`, `reach` | Where the fire starts in the world, and how far it goes. Without them it starts in many places |
| `fade` | You see through it, in a fine grid: for a wall between the camera and the hero. Needs `can_dissolve` |
| `size` | The size of the patterns. 1 fits a person, 0.2 a cup, 5 a house |

- All amounts go from 0 to 1, and they work together: a thing can be wet, have snow, and flash. Colors are light, so they can be above 1.
- Move an amount over time. Frost that grows in one second tells more than frost that is there at once.
- Many things can have one guise. Make one for each thing that changes alone. `open_guises(mut g, 200)` makes room for 200. The default is 32, and the most is 255.
- Call `open_guises`, `can_dissolve` and `clear_look` in `open`. A later call gives the same picture, but it compiles shaders during the game, and that can stop the picture for a moment.
- A guise and particles go together. A thing that burns away looks best with embers from the same place: move `dissolve`, and call `fx.burst` with `nullblood.fx.embers()` there ([effects](effects.md)).
- The patterns are in meters and stay on the object when it moves, turns and bends.
- A player who asks for less motion gets a weaker flash and no flicker. You do nothing for it.

## A hit flash, and a shield with rings

```blood open
s.open_guises(mut g)
let armor = nullblood.r3d.Guise { shield: 1.0 }
let worn = s.guise(armor)
// A dome around a thing: a larger mesh that shows nothing but its guise.
let clear = s.clear_look(mut g)
let _ = s.place(s.mesh(nullblood.r3d.sphere(1.2)), nullblood.r3d.Instance { guise: worn }, clear, false)
// When something hits it, at a place in the world:
armor.strike(math.Vec3 { x: 0.4, y: 1.0, z: 1.1 })
// In each frame:
armor.tick(nullblood.DT)
s.set_guise(worn, armor)
```

At quality 2 and 3 a dome is brighter where it touches the ground and other things. Quality 0 and 1 and `open_plain` have no depth to read, so give the height of a flat floor there: `Guise { shield: 1.0, ground: 0.0 }`.

## Dissolve, fade and hologram

These three make holes, in the object and in its shadow. They need a second shader for the look, so ask for it in `open`:

```blood open
s.open_guises(mut g)
s.can_dissolve()                                                  // the look of the engine
let burn = s.guise(nullblood.r3d.Guise { dissolve: 0.3 })
let _ = s.group(s.mesh(nullblood.r3d.sphere(0.5)), [nullblood.r3d.Instance { guise: burn }])
```

`s.can_dissolve(look)` does the same for a look of yours. The engine uses the second shader only while a thing has holes. Without the call the thing stays whole, and the log says it.
At `dissolve: 1` nothing shows, but the engine still draws the thing: take it out of its group then.

## Figures and models

- A figure has many groups. `s.wear(group, guise)` gives a guise to all things of a group, and it stays after each `set`. `Prop.wear` does it for a model in code.
- A model from a file: `models.wear(body, guise)`, and `models.can_dissolve(mut s)` one time after `open_guises`.
- `s.wear(group, nullblood.r3d.NO_GUISE)` takes it away.

## Limits

- Each draw call of the scene must name `guise_part`, also in a pause and for the second view of a split screen. Without it the game stops, and the message names the part.
- `open_guises` makes the shaders of all looks longer. A scene that does not call it has the same shaders as before.
- A `shield` on a body works best for a short time, as a hit or a power, on a thing that is small in the picture or moves. From near, on a figure that stands still, the net breaks where two sides meet: put a dome around it there.
- A figure that fades keeps a weak dark shadow at its feet, where it touches the ground.
- While a thing dissolves, fades or is a hologram, it has no line of `set_line` and `set_hidden_line`. The line comes back after that.
- A mesh of `Scene.dense` cannot dissolve. Glass does not need `can_dissolve`.
- Water and pipelines of your own (`own_look`) have no guise.
- A strong `flash` many times in a second can hurt people with epilepsy. Show three or less in one second.

Example: `games/labguise`. All fields: `engine/r3d/guise.blood`.
