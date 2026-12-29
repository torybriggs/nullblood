# Myriad tick cost

Run `bench/motes/run` for Node. Add `--browsers` for headless Chrome and Safari on
the Mac. The browser run needs Playwright, Chrome and Safari with remote automation
on. It takes the GPU lock after the build. All three runtimes use the same Wasm.
The command fails if a digest or final count differs, or if the pilot loses.

Times are medians of batches. A batch includes the simulation and input step.
It excludes setup, the digest, drawing and sound output. The games use seed 1.

| Run | Warm-up | Timed batches | Population |
| --- | ---: | ---: | --- |
| Spread | 120 ticks | 17 × 32 | Fixed at 32,768 or 65,536 |
| Idle | 300 ticks | 13 × 128 | Initial drop |
| Two touches | 1,000 ticks | 15 × 128 | Changes with play |
| Pilot | 60 idle, 2,100 auto | 15 × 40 | Changes with play |

Spread runs `World.tick` in the wait phase. It fills all open veins in a fixed
order and keeps every mote. This tests memory access across the full grid.
The other runs use the game host. Two touches uses the input from the scene
benchmark at 1280 × 720. The pilot uses the win script.

The digest covers position, velocity and gain for each live mote in order.
A run at the phone population on a Mac gives no time for a phone.
