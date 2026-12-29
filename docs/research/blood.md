# Blood capability map for Nullblood

Version: Blood v0.0.25, macOS arm64, Node 24 (V8), 2026-12-27. "Tested" = compiled and run in this task. "Docs only" = read, not run. Times come from one busy Mac, so use them as ratios. Snippets: [`blood-snippets/`](blood-snippets/). How to write Blood: [`../blood-cookbook.md`](../blood-cookbook.md).

## Verdict

Blood can hold the full simulation, scene, render-graph and game code. All 14 packages that we checked compile to freestanding wasm with no host imports. The two design limits are: one thread, and no mutable globals. Two rules have a large effect on the architecture:

1. **Put host imports in one shell package.** `--allow-undefined` (necessary for imports) goes to the native linker too, and then each native `blood test` in that package fails. With a pure `engine` package and a small `web` package, native tests and the wasm build both work.
2. **Write hot loops as kernels on slices.** The same loop for 100,000 items in wasm: 9 µs on slices, 59 µs on struct fields, best of 7 runs. The cause is access through a struct in memory, not the state box. A struct loop was fast with one caller, then slow with two. Hand SIMD on slices gave no more speed.

## What the language gives an engine

| Feature | What we get | Status |
| --- | --- | --- |
| Value types | `@derive(Copy)`, `@repr(C)` structs, fixed arrays by value. No garbage collector and no hidden reference counts. | Tested |
| Ownership | Parameters borrow; `mut` and `move` are explicit. No lifetime syntax. | Tested |
| Linear types | `linear struct`: a GPU handle that is not released is a compile error. | Tested |
| Arenas | `provide { std.mem.Arena } { .. }`: slices end with the block. For a frame, reused `Vec` and `Bytes` with `.clear()` are simpler. `std.SlotMap` has generational keys for entities. | Docs only |
| Services (effects) | `needs { Input }` in the signature; a test or a tool provides a different layer. A function without `needs` cannot do input or output. | Tested |
| Deterministic tasks | `Tasks.Deterministic` with `SimClock`, in the VM: one hour of sleep passes at once. | Tested |
| Property tests | `verify.property` finds a failure, makes it smaller, and prints a replay token. | Tested |
| Model checking | `verify.spec(..).try_explore(..)` visits all states and gives the shortest path to a violation. | Tested |
| Compile-time code | A `const` can call a function. | Tested |
| Derives | `@derive` writes JSON, SoA and binary pack code. | Tested |
| Custom derives | `@deriver` in Blood. | Docs only |
| SIMD | `simd<f32, 4>` with operators, load, store, select, fma. SIMD128 is on by default. | Tested (no select, fma) |
| Generics | Traits and bounds. No `dyn`, associated types or generic trait methods: use enums, or services with layers. | Tested; limits docs only |
| Budgets | `@budget(max_heap_allocs: 0)` traps on the first allocation. Also `max_steps` and `max_buffer_copies`. | Heap tested; others docs only |
| Hot reload | `--emit dylib --state-type T`, native only. It built, but we did not reload it. The wasm targets do not list `dylib`. | Browser: not available |

**Determinism (tested):** a hash over 180,000 results of `sin`, `cos`, `tan`, `atan2`, `exp`, `ln`, `pow`, `sqrt` and `fma` was the same in native dev, native release, wasm release and wasm dev. So a replay from the browser can run as a native test. We did not test other browsers or CPUs.

## Packages on wasm32-unknown-unknown

Each probe calls the main API from an export, and ran in Node with **zero imports**. Size is the full module, gzip. It includes only the code that the probe reaches.

| Package | Build, run | gzip | Main API | Decision |
| --- | --- | ---: | --- | --- |
| `math` | yes | 2.5 kB | `Vec2/3/4`, `Mat3/4`, `Quat`, `Transform`, `Aabb`, `Ray`; `perspective_rh_zo` is the WebGPU depth range | **Use.** `Mat4.mul` 3.5 ns, equal to our SIMD version |
| `gpu` | yes | 38 kB with `Gpu.Sim` | `FrameRing`, `LeaseTracker`, `RowLayout`, linear handles, `service Gpu`, `Gpu.Sim` | **Use** ring, lease, layout. **Copy the design** of the service: `begin_render` takes one color target and no depth texture, which is too small for us |
| `shader` | yes | 171 kB | `load`, `Shader.wgsl()`, `schema()`, `render_cpu`, `pack_params` | **Tools only.** Fragment shaders and a WGSL subset. Too large for the game module |
| `materials` | yes | 7.1 kB | `catalog()`, `find(slug)`, `eval_recipe(recipe, x, y, seed)` | **Use** to bake PBR textures at load |
| `motion` | yes | 3.5 kB | `Spring`, `retarget`, `advance`, `Ease`, `ease_eval` | **Use** for game feel |
| `timeline` | yes | 1.6 kB | `frame_to_ns`, `Fps`, `Span`, `Stagger`, `TimeRamp` | **Use** for fixed step, hit stop and slow motion |
| `audio`, `audio.sfx` | yes | 11 kB | `Track.mouse_click/tap/whoosh/strike`, voices, FFT, `Ring` | **Use** to make sounds at load. We did not test real-time rendering. Needs `caps: [.Fs]` and a `Grant` |
| `image` | yes | 284 kB | `decode`, `resample`, `png_encode` | **Skip at run time:** the browser decodes images. Use in native tools and for screenshot tests |
| `noise` | yes | 2.0 kB | `Noise.perlin3/simplex/worley/curl`, `periodic_*`, with gradients | **Use** |
| `ui` (`ui.web`) | yes | 34 kB, empty surface | `ui.web.Surface.open/step/copy_quads` | **Skip for the HUD now.** Its web host draws its own overlay; good later for editor tools |
| `verify` | yes | 28 kB | `property`, `check`, `spec`, `explore` | **Use** as `test_deps` |
| `schedule` | yes | 9.6 kB | retry and cron `Driver` | **Skip:** not a job scheduler |
| `std.compress` | yes | 103 kB (gzip, both ways) | `gzip.compress/decompress`, `zstd`, `deflate` | **Skip at run time:** the browser has `DecompressionStream` |
| `binfmt` | yes | 3.8 kB | `ByteSink`, `SpanCursor`, ELF and Mach-O | **Skip:** `std.bytes` and `bind.Pack` do the work |

## WebAssembly limits and gaps

- **One thread.** `PoolTasks` runs inline (docs only). Put parallel work on the GPU, or use more than one instance in Web Workers with no shared memory (not tested).
- **No top-level `let`.** State lives in a `std.hot` box behind a `u64` handle, a `BigInt` in JavaScript.
- **A trap is final for its box.** After a trap in `with_box_mut`, each later call with that handle traps with kind 5. The host must show the error and make a new instance. Other boxes continued to work.
- **Trap messages are small.** JavaScript sees `unreachable`. `__blood_last_trap_ptr()` gives the kind, an expression number and a hash. The function name was empty, also with `--symbols`. `dbg` prints nothing on wasm (docs only). So reproduce a fault in a native test, which prints file and line.
- **Call cost:** about 110 ns for an export with a box borrow; about 150 ns for export, take, import and put. Use one command buffer for each frame.
- **Memory** starts at about 1 MB, grew to about 4 GB in Node, and `blood_alloc` then gave 0. Growth detaches JavaScript views.
- **Tools:** Apple clang has no wasm32 target, so set `BLOOD_CC`. The store must be outside the checkout.
- **Language gaps:** no operator overloads for `Vec3`, no `as`, no stored closures with captures, no imports. Syntax changes between releases, so keep the version pinned.
- **Speed of work:** `blood test` after an edit took 2.3 s for the snippet workspace. A small wasm dev build took 0.2 s.

## What makes this engine different for agents

1. **Prove that a level can be completed.** A level is a small model (state, moves, exit). The checker returns the shortest solution, or proves that there is none. Our tests do both: 6 moves for a key and door puzzle, and a proof for a locked one. It works for discrete rules, not for continuous physics.
2. **Browser bug to native test.** Seed plus input log, with bit-equal math, gives the same state in `blood test`, with file and line for the fault. The input is a service, so a person, a replay or an agent uses the same game code.
3. **Play tests that shrink.** Random input comes from a tape. When a rule breaks ("the player is never in a wall"), the agent gets a short input list and a replay token, not a long recording.
4. **Performance as a test.** Each system has a zero-allocation test. An agent cannot add a hidden allocation without a failure that names the function.
5. **Signatures that tell the truth.** `needs` shows what code can touch, `caps: []` forbids the rest, and linear GPU handles make a leak a compile error. An agent sees the full effect of a function without a read of its body.

Other engines can have parts of this with extra tools. We know of no other browser engine that has all five in the language toolchain; we did not do a survey.
