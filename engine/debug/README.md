# The debug menu

How to use it, and how a game adds its rows: `skills/nullblood/references/menu.md`, "The debug menu".

| File | Owner of |
| --- | --- |
| `debug.blood` | the state, the pages, the text of the settings, the orders for the host |
| `panel.blood` | the rows. The same call shows a row, reads its value from the text or writes it |
| `graphics_rows.blood` | the rows of `gpu.graphics` |
| `board.blood`, `draw.blood` | the places on the screen, and the picture |
| `lens.blood` | what the menu does to the picture: factors, free camera, buffers, the part that is free of the panel |
| `times.blood` | the frame times |
| `../core/app_debug.blood` | the menu in the loop of the game |
| `host/debug.js` | `?debug`, the settings of the device, reload, clipboard, screenshot |

The text is `name=value;name=value`. A part that starts with `@` counts for one load only: the place of the player and the mark of a changed game.
A link never gives such a part.

## Cost

With debug off a scene pays for one test in a frame, and the menu draws nothing. It is in the download of each game (gzip, 2026-12-29):

| Game | Without the menu | With it | More |
| --- | ---: | ---: | ---: |
| Kite | 205,152 | 249,621 | 44 kB, 22 % |
| Heartstitch | 501,344 | 545,079 | 44 kB, 9 % |
| Slumberfell | 1,008,306 | 1,057,578 | 49 kB, 5 % |

`std.text.find_from` is not in this code: it alone adds 5 kB to a game that has no other search.

## Known limits

- "Step one tick" and "Time scale" do not mark the run: each tick is a tick of the rules.
- A game with no `Sim.spot` starts at its title after "Reload now".
- The knob `scale` of Slumberfell is in its World, so it marks the run, and "Reset" does not give the first size of the picture again. Use "Render scale".
- A few factors of 1.0 stay in a frame with debug off (`engine/r2d/backend.blood`, `engine/land/turf.blood`).
- The rows come from what the game has drawn. A recording draws the first picture before it plays, so that its rows are equal. A row that comes later in
  the run, such as "Fog", can move the rows of a recording with keys.
- Not made: wireframe, collision shapes, a limit for the frame rate, and grass around the free camera.
