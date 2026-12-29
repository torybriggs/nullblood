# Make the picture match a target

Use this when you have a target picture (a concept, a photo, a frame) and the game must look like it. Work on one place until it is there,
then go to the next one. A little of everything everywhere does not close the gap.
This page is for a place and its light. For one figure or one object, use the squares of `likeness.md`.

## The loop

1. **Same view.** Put a camera where the target has it: the same height, the same field of view, the large things at the same places. Make a knob
   for it, so that each capture has the same view. `games/slumberfell/look_photo.blood` has two kinds: moves (`photo`) and a free place (`stand_x`, `stand_z`, `stand_turn`, `stand_pitch`).
2. **One picture with both.**

   ```sh
   tools/shot slumberfell --built --frames 60 --draw 24 --quality 2 --size 1280x720 --tune photo=8.6 --beside TARGET.jpg --out .build/start.png
   ```

   It writes `.build/start-beside.png`: the target above, the game below. `--beside sheet.jpg@0,333,1331,333` takes one part of a sheet (x, y, width, height in pixels).
3. **Read the numbers.** For the full picture and for its three thirds: `dark`, `middle` and `bright` (5 %, 50 % and 95 % of the light, 0 to 100), `color` (how strong the colors are), `detail` (the
   mean step between two pixels) and the five main colors. Repair in this order: light, then color, then detail. A surface with the wrong light looks wrong with each texture.
4. **Name the three largest differences.** Look at the picture, not only at the numbers. Write them down, largest first.
5. **Repair one**, capture again, and look again. Stop when a person must look two times to find the difference.

## What makes a place look cheap

| You see | Do this |
| --- | --- |
| A line where a stone meets the ground | Put something on each edge: grass, small stones, leaves, a dark wet foot |
| A near ground with one thing only | Give it three sizes: a large rock or a trunk, a bush, and small plants |
| One color for a large area | Change it at two scales: some meters, and a hand. Add a second material (moss, earth, leaves) |
| Nothing at the edges of the picture | A branch, a ruin or a rock near the camera makes a frame and gives depth |
| Strong colors in the shade | In a real picture the shade is dark and gray. Only the light has the strong color |
| The same shape many times | Three forms, three sizes, each with its own turn, in groups with empty places between them |

Look at the result on the size of a phone too: 764 x 1160 at quality 1. Small detail becomes noise there, and only light, form and frame stay.
