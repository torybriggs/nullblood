# Can JavaScript beat Blood? S7 and S8 against a hostile expert

An agent wrote the fastest one-thread JavaScript that it could, with no WebAssembly. Then it wrote the same steps in C. Our first claims (S7 9.5 times, S8 3 times) were against simple JavaScript. **They are withdrawn.**

## Result

Milliseconds for one step, p50 / p99. The programs take turns in one page, on one thread. Chrome rounds its clock to 0.1 ms, so a row with a value below 1 ms is from Node.

| Work | Blood | Best JavaScript | C with SIMD | JavaScript / Blood |
| --- | --- | --- | --- | --- |
| S7, 1024 × 1024 cells, Node, one run | 1.1 / 1.6 | 2.9 / 3.7 | 1.0 / 1.4 | 2.6 (Chrome: 3.2 to 3.4) |
| S7, 4096 × 1024 cells, Chrome | 4.9 / 6.0 | 14.6 / 18.7 | 4.7 / 5.8 | 3.0 (Node, one run: 2.4) |
| S8, 5,000 animals, Node | 0.24 / 0.26 | 0.37 / 0.79 | 0.28 / 0.29 | 1.6 |
| S8, 20,000 animals, Node | 0.88 / 0.94 | 1.54 / 1.65 | 0.79 / 0.82 | 1.8 (Chrome: 1.7) |
| S8, 100,000 animals, Chrome | 4.2 / 4.4 | 7.6 / 8.0 | 3.5 / 3.6 | 1.8 |

- S7: 1024 × 1024 cells have about 257,000 moving cells. All three have an equal digest at the end of each block of 20 steps.
- S8: Blood and C have an equal digest. The JavaScript has its own rounding and order. `bench/herd/equal.mjs` proves equal work: from the same state, the pairs of neighbours are the same in each check (5,000, 20,000 and 100,000 animals), and positions and speeds differ by 0.00002 or less.
- Apple M3 Max, Chrome 159 and Node 24.15. Each value is the median of three runs, if the row does not say one run. The GPU was ours alone, but other programs used the processor (load 5 to 20).

## Sentences that you may use

- **Smelt:** "One step of our storm of four million cells is 2.4 to 3 times as fast as the fastest JavaScript that we could write, and about as fast as C."
- **Aurochs:** "One step of a herd of 20,000 animals is about 1.7 times as fast as the fastest JavaScript that we could write, and about as fast as C."

The first sentence is for 4096 × 1024 cells. With 1024 × 1024 cells the result is 2.6 in Node and 3.2 to 3.4 in Chrome.

Do not say "because of SIMD" or "impossible in three.js", and do not give a number without the words "that we could write".

## The reason is not SIMD

All five kernels in one run, S7, 1024 × 1024, Node (`rivals.mjs 1 300 --why`). All have an equal rule set for the storm.

| Kernel | ms | Gain | What changed |
| --- | --- | --- | --- |
| JavaScript, one byte for each cell (`s7.js`) | 27.0 | | |
| JavaScript, bit planes (`s7_fast.js`) | 2.9 | 9.3 times | data layout: 32 cells in one integer |
| C in WebAssembly, no SIMD | 1.25 | 2.3 times | 64-bit integers (JavaScript has no fast ones) and compiled code |
| C in WebAssembly, SIMD | 0.97 | 1.3 times | 128-bit vectors |
| Blood in WebAssembly, SIMD | 1.1 | | the same as C, with more bookkeeping |

So the data layout gives the most, WebAssembly gives the next part, and SIMD gives only 1.3 times. "Our reason is SIMD" was wrong.

Our first Blood kernel had SIMD on bytes and took 2.6 ms. That was about equal to the bit planes in JavaScript. The rival showed us the better layout, and Smelt now uses it. The real game step is also 1.5 times as fast (0.42 ms, before 0.63, on a busy Mac), with an equal state for 3,600 steps on two seeds.

In S8, half of the time of `s8.js` is `Math.fround`, which copies the rounding of Blood. That is not work of the game. A grid around the crowd, each pair one time and no branch in the pair loop gave 2.8 times more. The rival also showed a slow part of our sort: the herd step for 5,000 animals is now 25% faster. We did not separate SIMD from compiled code in S8.

## What a three.js developer can do

1. **Load a C or Rust kernel with WebAssembly SIMD.** This is equal to Blood: S7 0.8 to 1.0 times, S8 0.8 to 1.2 times the time of Blood. We wrote both (`bench/smelt/planes.c`, `bench/herd/herd.c`, 350 and 160 lines), and each gave the digest of Blood. So speed alone is not a reason to choose Blood. The reason is one language for the rules, the scene and the tests, with no second build and no copy between two memories.
2. **Use WebGPU compute.** The rules of S7 are local swaps, and S8 is a grid search. Both fit a graphics chip, and it can be much faster for large worlds. But the game rules must then read the result back some frames later. We did not measure it.
3. **Use workers.** All numbers here are for one thread. Blood and JavaScript can both use more.

## Is the test fair to JavaScript?

- Same start, same number of steps, same warm-up, turns in short blocks. The equal digest shows that Blood leaves nothing out.
- Blood does more work in S7: it has a rule for powder, and it keeps a list of awake chunks for the picture. The C version has none of the two. The JavaScript has the list only.
- The Blood step goes through the normal host call of the game. It includes the move of the lowest rows to the top, and so do the rivals.
- S8: the limit of 24 neighbours in a row of cells never had an effect in the checks, so the rival can leave it out.
- The data that the GPU reads is not part of the step. A JavaScript game must convert bit planes to texels too.

## Second reader of `planes.blood`

The owner of Smelt read the full file for the things that a digest cannot show. The kernel has no fault. Two faults were around it, and both are repaired.

- **Edges and sizes.** The next word after a row is the first word of the row above. This is safe only because the border columns are always stone, and all tools of the player stop 13 cells before them. `Land.new` refuses a width that is not a multiple of 128 or is below 256. The restart after the card asked for 64 cells and stopped the game: repaired, with `again.play`.
- **Sleep.** A cell that can move wakes its chunk and all neighbours, also over a word border, and also when the dice say no. The old test for this had no chunk that slept. The new test has, and it fails when chunks sleep too early.
- **Rewind.** A saved state has all parts of the land, and each play compares it. But the picture did not send chunks that slept, so old cells could stay on the screen after a jump back. Now it sends all rows after a jump. We did not take a capture of this repair.

## Not verified

- Safari and Firefox, the phone, and an x86 processor. All numbers are from one M-series Mac.
- WebGPU compute and more than one thread.
- `tools/score S7` and `S8` after these changes. The numbers here come from the scripts below.
- A better expert can still find faster JavaScript. We tried 64-bit and 32-bit columns, one or two loops for the ground, and two sizes of grid.
- Chrome rounds its clock to 0.1 ms here, so a value has an error of up to 0.05 ms.

## Run it

```sh
tools/build smelt && node bench/smelt/rivals.mjs 1 600 --chrome     # 2 is 4096 × 1024
bench/herd/run --chrome                                             # 5,000, 20,000 and 100,000 animals
node bench/herd/equal.mjs 20000 200                                 # equal work in S8
```

`tools/score S7` and `S8` use the faster JavaScript file (`bench/scenes/race.mjs`).
