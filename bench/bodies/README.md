# Rigid bodies: Nullblood against Rapier and Jolt

**The times of Nullblood and Rapier come from a quiet machine** (28 December 2026, 01:43 to 01:46, Apple M3 Max, load 3 to 4 of 16).
Each time is the fastest of three rounds for each tick. Jolt and `Nullblood before` ran one round on a busy machine, so do not compare their times with the others exactly.
An older run on a busy machine showed a larger lead: Rapier lost more time there than Nullblood.

## Method

- One thread. One WebAssembly module for each engine. The same scene, the same start, 1/60 s for each step.
- `stacks`: towers of ten boxes. `pile`: turned boxes that fall into a pen. 1,000 and 4,000 bodies, 600 ticks (10 s).
- Nullblood (`nullblood.rigid`) and Rapier 0.21.0 (`rapier3d-simd-compat`) use 4 solver steps, which is the default of Rapier. The main branch of its source shows 1 pass with springs and 1 without for each step, as in Nullblood. JavaScript cannot read the second number.
- Jolt 1.1.2 (`jolt-physics`, the single-thread npm build) uses its own defaults: 10 velocity and 2 position steps.
  This build has no SIMD instructions: I read its WebAssembly code. So Jolt is slower here than a native Jolt.
- `Nullblood before` is the old 3D solver in `engine/phys`. The games that use it keep it.
- **Moving**: mean time of a step while bodies move. **Rest**: mean time in the last 2 s. **Worst**: the slowest step.
- **Overlap max**: the deepest overlap in the run. **p99 at rest**: 99% of the contacts overlap less at the end.
- **Drift**: how far a body of a stack moved from its place. **Creep**: movement in the last 2 s, when all must be still.
- Overlap, drift and creep come from Node only. They do not depend on the load of the machine.

Read these with the table:

- We lose: a stack drifts 18.0 mm in Nullblood and 16.3 mm in Rapier. No number of solver steps changes that.
- We lose in this run: the deepest overlap of the pile with 4,000 bodies is 207 mm, and Rapier has 183 mm.
- The Jolt npm build has no SIMD and uses its own default steps, so this is not the best Jolt.

## Chrome 159

| Scene | Bodies | Sleep | Engine | Solver steps | Moving ms | Rest ms | Worst ms | Overlap max mm | Overlap p99 at rest mm | Drift mm | Creep in 2 s mm |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacks | 1000 | off | Nullblood | 4 × (1 + 1) | 0.28 | 0.28 | 0.7 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 1000 | off | Nullblood before | 10 | 2.47 | 2.47 | 4.9 | 1.3 | 0.6 | 4.2 | 0.10 |
| stacks | 1000 | off | Rapier SIMD | 4 × (1 + 1) | 0.65 | 0.62 | 2.2 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 1000 | off | Jolt | 10 + 2 | 2.38 | 2.27 | 7.2 | 12.6 | 4.9 | 55.7 | 5.99 |
| stacks | 1000 | on | Nullblood | 4 × (1 + 1) | 0.05 | 0.00 | 0.6 | 3.8 | 3.8 | 17.7 | 0.00 |
| stacks | 1000 | on | Rapier SIMD | 4 × (1 + 1) | 0.14 | 0.06 | 2.1 | 3.9 | 3.9 | 16.2 | 0.00 |
| stacks | 1000 | on | Jolt | 10 + 2 | 0.32 | 0.00 | 3.0 | 5.0 | 4.4 | 33.4 | 0.00 |
| stacks | 4000 | off | Nullblood | 4 × (1 + 1) | 1.22 | 1.22 | 2.5 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 2.55 | 2.52 | 7.8 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Jolt | 10 + 2 | 9.61 | 9.48 | 17.7 | 12.6 | 4.7 | 74.4 | 5.87 |
| stacks | 4000 | on | Nullblood | 4 × (1 + 1) | 0.25 | 0.04 | 2.4 | 3.8 | 3.8 | 17.8 | 0.00 |
| stacks | 4000 | on | Rapier SIMD | 4 × (1 + 1) | 0.68 | 0.34 | 7.7 | 3.9 | 3.9 | 16.2 | 0.00 |
| stacks | 4000 | on | Jolt | 10 + 2 | 1.32 | 0.00 | 11.6 | 5.0 | 4.3 | 33.4 | 0.00 |
| pile | 1000 | off | Nullblood | 4 × (1 + 1) | 0.68 | 0.63 | 1.0 | 133.3 | 12.0 | – | 0.16 |
| pile | 1000 | off | Nullblood before | 10 | 3.58 | 5.58 | 6.2 | 962.6 | 853.1 | – | 105.51 |
| pile | 1000 | off | Rapier SIMD | 4 × (1 + 1) | 1.29 | 0.99 | 1.8 | 146.5 | 13.0 | – | 6.41 |
| pile | 1000 | off | Jolt | 10 + 2 | 5.05 | 4.59 | 9.0 | 114.4 | 20.1 | – | 1.22 |
| pile | 1000 | on | Nullblood | 4 × (1 + 1) | 0.70 | 0.64 | 1.0 | 133.3 | 12.4 | – | 0.01 |
| pile | 1000 | on | Rapier SIMD | 4 × (1 + 1) | 1.30 | 0.99 | 1.7 | 146.5 | 13.0 | – | 5.32 |
| pile | 1000 | on | Jolt | 10 + 2 | 5.22 | 3.52 | 9.1 | 114.4 | 20.1 | – | 1.22 |
| pile | 4000 | off | Nullblood | 4 × (1 + 1) | 3.01 | 2.78 | 4.1 | 207.2 | 12.8 | – | 0.79 |
| pile | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 5.39 | 4.50 | 7.0 | 182.6 | 12.7 | – | 5.41 |
| pile | 4000 | off | Jolt | 10 + 2 | 22.22 | 20.63 | 39.6 | 161.1 | 20.1 | – | 0.59 |
| pile | 4000 | on | Nullblood | 4 × (1 + 1) | 3.02 | 2.78 | 4.4 | 207.2 | 12.7 | – | 0.05 |
| pile | 4000 | on | Rapier SIMD | 4 × (1 + 1) | 5.38 | 4.44 | 7.1 | 182.6 | 12.4 | – | 4.63 |
| pile | 4000 | on | Jolt | 10 + 2 | 22.78 | 17.93 | 39.4 | 161.1 | 20.1 | – | 0.14 |

## Node 24.15

| Scene | Bodies | Sleep | Engine | Solver steps | Moving ms | Rest ms | Worst ms | Overlap max mm | Overlap p99 at rest mm | Drift mm | Creep in 2 s mm |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacks | 1000 | off | Nullblood | 4 × (1 + 1) | 0.35 | 0.34 | 0.8 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 1000 | off | Nullblood before | 10 | 2.44 | 2.53 | 5.0 | 1.3 | 0.6 | 4.2 | 0.10 |
| stacks | 1000 | off | Rapier SIMD | 4 × (1 + 1) | 0.67 | 0.67 | 2.2 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 1000 | off | Jolt | 10 + 2 | 2.62 | 2.56 | 7.3 | 12.6 | 4.9 | 55.7 | 5.99 |
| stacks | 1000 | on | Nullblood | 4 × (1 + 1) | 0.08 | 0.02 | 0.7 | 3.8 | 3.8 | 17.7 | 0.00 |
| stacks | 1000 | on | Rapier SIMD | 4 × (1 + 1) | 0.20 | 0.12 | 2.1 | 3.9 | 3.9 | 16.2 | 0.00 |
| stacks | 1000 | on | Jolt | 10 + 2 | 0.38 | 0.00 | 3.7 | 5.0 | 4.4 | 33.4 | 0.00 |
| stacks | 4000 | off | Nullblood | 4 × (1 + 1) | 1.39 | 1.38 | 2.8 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 2.68 | 2.65 | 8.8 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Jolt | 10 + 2 | 11.15 | 10.70 | 18.4 | 12.6 | 4.7 | 74.4 | 5.87 |
| stacks | 4000 | on | Nullblood | 4 × (1 + 1) | 0.31 | 0.09 | 2.8 | 3.8 | 3.8 | 17.8 | 0.00 |
| stacks | 4000 | on | Rapier SIMD | 4 × (1 + 1) | 0.79 | 0.46 | 8.3 | 3.9 | 3.9 | 16.2 | 0.00 |
| stacks | 4000 | on | Jolt | 10 + 2 | 1.48 | 0.00 | 13.3 | 5.0 | 4.3 | 33.4 | 0.00 |
| pile | 1000 | off | Nullblood | 4 × (1 + 1) | 0.80 | 0.75 | 1.1 | 133.3 | 12.0 | – | 0.16 |
| pile | 1000 | off | Nullblood before | 10 | 3.86 | 5.82 | 7.6 | 962.6 | 853.1 | – | 105.51 |
| pile | 1000 | off | Rapier SIMD | 4 × (1 + 1) | 1.40 | 1.06 | 1.9 | 146.5 | 13.0 | – | 6.41 |
| pile | 1000 | off | Jolt | 10 + 2 | 6.01 | 5.50 | 10.8 | 114.4 | 20.1 | – | 1.22 |
| pile | 1000 | on | Nullblood | 4 × (1 + 1) | 0.81 | 0.76 | 1.1 | 133.3 | 12.4 | – | 0.01 |
| pile | 1000 | on | Rapier SIMD | 4 × (1 + 1) | 1.40 | 1.05 | 1.9 | 146.5 | 13.0 | – | 5.32 |
| pile | 1000 | on | Jolt | 10 + 2 | 6.07 | 4.14 | 10.8 | 114.4 | 20.1 | – | 1.22 |
| pile | 4000 | off | Nullblood | 4 × (1 + 1) | 3.31 | 3.11 | 4.5 | 207.2 | 12.8 | – | 0.79 |
| pile | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 5.70 | 4.68 | 7.4 | 182.6 | 12.7 | – | 5.41 |
| pile | 4000 | off | Jolt | 10 + 2 | 26.11 | 23.60 | 55.0 | 161.1 | 20.1 | – | 0.59 |
| pile | 4000 | on | Nullblood | 4 × (1 + 1) | 3.34 | 3.09 | 4.7 | 207.2 | 12.7 | – | 0.05 |
| pile | 4000 | on | Rapier SIMD | 4 × (1 + 1) | 5.69 | 4.61 | 7.6 | 182.6 | 12.4 | – | 4.63 |
| pile | 4000 | on | Jolt | 10 + 2 | 25.82 | 18.40 | 46.7 | 161.1 | 20.1 | – | 0.14 |

## More or fewer solver steps

Chrome 159, 4,000 bodies, sleep off, two rounds, on a busy machine: compare the rows of this table only with each other. `4 × (1 + 1)` is 4 small steps, each with one pass with springs and one without.

| Scene | Bodies | Sleep | Engine | Solver steps | Moving ms | Rest ms | Worst ms | Overlap max mm | Overlap p99 at rest mm | Drift mm | Creep in 2 s mm |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stacks | 4000 | off | Nullblood | 2 × (1 + 1) | 1.07 | 1.01 | 2.8 | 5.3 | 4.0 | 18.0 | 0.66 |
| stacks | 4000 | off | Nullblood | 3 × (1 + 1) | 1.50 | 1.39 | 3.4 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Nullblood | 4 × (1 + 1) | 1.41 | 1.50 | 2.9 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Nullblood | 5 × (1 + 1) | 1.92 | 1.86 | 4.5 | 4.0 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Nullblood | 6 × (1 + 1) | 1.98 | 2.07 | 3.7 | 3.9 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Nullblood | 8 × (1 + 1) | 2.62 | 2.42 | 4.3 | 3.9 | 3.9 | 18.0 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 2 × (1 + 1) | 2.79 | 3.20 | 10.0 | 5.7 | 4.4 | 19.5 | 2.46 |
| stacks | 4000 | off | Rapier SIMD | 3 × (1 + 1) | 2.75 | 2.79 | 8.7 | 4.1 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 3.76 | 3.69 | 14.7 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 5 × (1 + 1) | 3.80 | 3.53 | 13.8 | 4.0 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 6 × (1 + 1) | 4.14 | 4.02 | 9.3 | 3.9 | 3.9 | 16.3 | 0.00 |
| stacks | 4000 | off | Rapier SIMD | 8 × (1 + 1) | 4.90 | 5.19 | 13.1 | 3.9 | 3.9 | 16.3 | 0.00 |
| pile | 4000 | off | Nullblood | 2 × (1 + 1) | 3.05 | 2.30 | 4.6 | 180.1 | 13.0 | – | 0.39 |
| pile | 4000 | off | Nullblood | 3 × (1 + 1) | 3.25 | 2.75 | 5.0 | 160.7 | 13.5 | – | 0.90 |
| pile | 4000 | off | Nullblood | 4 × (1 + 1) | 3.34 | 3.04 | 5.1 | 207.2 | 12.8 | – | 0.79 |
| pile | 4000 | off | Nullblood | 5 × (1 + 1) | 3.60 | 3.47 | 5.2 | 162.6 | 13.0 | – | 2.02 |
| pile | 4000 | off | Nullblood | 6 × (1 + 1) | 3.66 | 3.75 | 5.5 | 150.2 | 13.9 | – | 0.08 |
| pile | 4000 | off | Nullblood | 8 × (1 + 1) | 4.16 | 4.62 | 6.2 | 256.9 | 13.4 | – | 0.94 |
| pile | 4000 | off | Rapier SIMD | 2 × (1 + 1) | 6.01 | 4.01 | 8.9 | 188.2 | 13.0 | – | 0.58 |
| pile | 4000 | off | Rapier SIMD | 3 × (1 + 1) | 6.23 | 4.61 | 9.6 | 168.0 | 12.5 | – | 1.86 |
| pile | 4000 | off | Rapier SIMD | 4 × (1 + 1) | 5.92 | 6.08 | 8.2 | 182.6 | 12.7 | – | 5.41 |
| pile | 4000 | off | Rapier SIMD | 5 × (1 + 1) | 6.41 | 5.57 | 8.7 | 155.6 | 13.2 | – | 10.47 |
| pile | 4000 | off | Rapier SIMD | 6 × (1 + 1) | 6.63 | 6.09 | 9.3 | 180.8 | 13.5 | – | 1.83 |
| pile | 4000 | off | Rapier SIMD | 8 × (1 + 1) | 7.62 | 7.42 | 10.6 | 180.6 | 13.0 | – | 0.02 |

- **Rapier with 2 steps is slower than Nullblood with 4 steps** in all four cases, also with 1,000 bodies. A repeat on a quiet machine agrees: 1.90 against 1.23 ms (stacks) and 5.15 against 3.02 ms (pile) with 4,000 bodies.
- The deepest overlap of a pile has no order: 150 to 257 mm in Nullblood and 156 to 188 mm in Rapier. It is one hard hit in a fall that is chaotic.
  Our worst value is larger. One run does not show which engine is better.
- The creep of a pile has no order also: 0.1 to 2.0 mm in Nullblood and 0.02 to 10.5 mm in Rapier.
- 2 steps are not enough for a stack: both engines then move at rest.

## What it says

- **Nullblood needs 43% to 58% of the time of Rapier SIMD** when all bodies are awake, in Chrome and in Node.
- All stacks stand for 10 s in each engine.
- A stack drifts more than in Rapier (18.0 mm against 16.3 mm). The old solver of Nullblood drifts 4.2 mm.
- The same start gives the same bytes in Node, Chrome and Safari (`same.mjs`, 1,000 bodies, 300 ticks, both scenes).
- The old solver of Nullblood lets boxes of the pile go 963 mm into each other. Do not use it for piles.

## Limits

- Only boxes and balls. No joints, no capsules, no triangle meshes, no bullets with a swept shape.
- Not measured: times in Safari, a phone, more than 4,000 bodies, worker threads.

## Run it

```
bench/bodies/build
tools/cpu node bench/bodies/run.mjs --check           # quality
tools/cpu node bench/bodies/run.mjs --chrome          # times in Chrome; leave --chrome out for Node
tools/cpu node bench/bodies/same.mjs                  # equal bytes in Node, Chrome and Safari
node bench/bodies/run.mjs --join a.json,b.json        # one table from result files
```

The rivals are in `~/.cache/ichor/rivals/physics`:
`npm install @dimforge/rapier3d-simd-compat@0.21.0 jolt-physics@1.1.2` in that folder, which must have its own `package.json`.
