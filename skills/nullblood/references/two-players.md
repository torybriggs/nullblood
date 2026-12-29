# A game for two devices

`games/claim` is the example. The code of the engine: `engine/duel/duel.blood` and `link.blood`.

Give the game two traits:

- `impl nullblood.duel.Duel for World`: `meet(seed)` is the start of a match, `pad` packs the input of one player in a `u32`, and `step` runs one
  tick with both pads. `World` also needs `std.Clone`.
- `impl nullblood.duel.Seat for Picture`: `sit(seat)` tells the picture who this device is.

`tools/build` then adds the exports of a match. A person opens `?duel=1`, or taps TWO PLAYERS on the page. The next device in the same room
(`?duel=<room>`) is the partner. Until then the game plays alone. `tools/serve` has the relay. A copy from `tools/pack` has no relay and no such link.

Each device expects that the other player continues with the last pad. When the true pad is different, it copies the last final world and runs
the ticks again. It never runs more than 15 ticks ahead of the last true pad: then it waits. So:

- All that can change the next tick is in `World`. A copy and 15 steps must fit in one frame.
- Keep a pad equal while the finger is steady. Fewer wrong guesses give a calmer picture.
- The picture is not copied. Let a thing glide to its corrected place, and wait 16 ticks before an event that cannot go back, such as the end card.

`tools/test <game>` runs two copies with a false network: 100 to 150 ms of delay, 5 % loss, 3,600 ticks. It fails if the hashes differ.
It is not tested between two real phones on a mobile network.
