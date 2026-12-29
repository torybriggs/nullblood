# Myriad

A 2D game in Blood on Nullblood. Hold a thumb on the screen, and up to 32,768 drops of gold flow to it. Lead them through the veins of a dead titan and start its five hearts. Slow gold feeds a shade. Fast gold cuts it. A run takes 30 to 60 s. At the end the titan wakes at dawn.

```sh
tools/play myriad --device phone --script '60 idle; 2860 auto' --shots 10,700,1500,2900   # the pilot
tools/listen --game myriad --play '60 idle; 2900 auto=1'                                     # the sound of a run
blood test --engine native games/myriad
```

`auto` is the pilot. It knows the way through the veins.

## Files

| File | Owner of |
| --- | --- |
| `veins.blood` | the map: tubes, the distance to the wall, the open cells |
| `flow.blood` | the way through the veins to the call point |
| `swarm.blood` | the gold: a particle-in-cell fluid with kernels for four drops at a time |
| `heart.blood`, `shade.blood` | what starts a heart, and what the shades do |
| `world.blood` | the rules, the input, the camera of the rules and the state |
| `pilot.blood`, `plays/` | the pilot, and the three stored runs that must win, return and start a heart from its edge |
| `picture.blood`, `shaders.blood` | the liquid, the light and the stone |
| `titan.blood` | the colossus of the first and the last picture, in its own pass: the sky, the light and the mist |
| `statue.blood`, `plates.blood` | the parts of the titan that do not move, drawn one time into textures, and the table of its stone plates |
| `overlay.blood` | hearts, shades, sparks and words |
| `sound.blood` | the choir of the gold, the drums of the hearts and the silence before the end |

## Numbers that differ from the first direction

| Subject | First number | Now | Reason |
| --- | --- | --- | --- |
| Drops | 16,384, start with 6,000 | 32,768, start with 12,000 | The mass is the "wow", and it fits in the tick |
| World | 512 units | 640 units | The veins need space for a large mass |
| Pull | straight to the thumb | along the shortest way through the veins | With a straight pull the gold stays behind a wall |
| Gold | drops that push each other apart | a fluid with pressure on a grid of 160² | It flows, fills a tube and splits at a fork |
| Heart | 3,000 drops for 120 ticks | 6,000, then 8,000 to 11,000, for 225 ticks. A heart that charges continues at 80% | More than one half of the mass must stay together, but a guest at the edge of the ring must not fail |
| Gift of a heart | 2,000 | 4,000 | A larger mass is the reward |
| Shade | awake from the start, cut at 100 u/s | it sleeps until the first heart beats, cut at 90 u/s | The first goal must be clear before the danger comes |
| Return after a loss | at 3,000 | with the need of the next heart and 4,000 more, and the cuts of the shades stay | Each try is easier |
| Medal | below 70 s, above 12,000 | gold: below 40 s, above 28,000. Silver: below 60 s | The pilot needs 31 to 36 s, and an unskilled bot 28 to 36 s |
| End | the maze is the figure of the titan | the caves close to cracks in a stone colossus | The outline of the caves looked like a toy |
| Keys | the call point moves at 160 u/s | the call point stays 84 units in front of the gold | One key press moves the gold at once |
