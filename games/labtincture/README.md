# Tincture gallery

One place that shows each screen effect of the engine, one effect that the game wrote itself, and the guises that an object can wear. Tap at a side, or use the left and right keys,
for the next one. Tap in the middle to start it again, and drag to look around.

- `world.blood`: which effect, and the time in it. `place.blood`: the court. `view.blood`: the values of each effect, and the own effect `SCAN`.
- `tools/play labtincture --tune effect=5` opens one effect. `off=1` shows the place without it. `words=0` takes the name away.
- `node games/labtincture/sheets.mjs` makes one picture of each effect in `.build/tincture`, always at the same ticks. `--device phone` does it for a phone. Numbers give some effects only.

The guides are [screen-effects.md](../../skills/nullblood/references/screen-effects.md) and [guises.md](../../skills/nullblood/references/guises.md). The sources of the two models are in `assets/`.
