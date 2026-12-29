# Rival bench

The same Mac and browser give the rival numbers for `docs/targets.md`.

## Paired runs

Run `tools/score --final` from the project root on an idle machine with a clean build.
The command measures S0 to S6. Use `tools/score --labs` for the labs and physics.
Each round of each paired scene takes a separate exclusive lock.
It starts Chrome again for each engine and reverses the order in round two.
It saves the 1, 5 and 15 minute load averages. The board gives the 1 minute range.
It marks development runs and loads at or above the core count as busy.

Use the install below or the small local cache for this command alone.

    npm install --prefix "$HOME/.cache/ichor/rivals" --no-save --ignore-scripts three@0.188.0 pixi.js@8.24.0 esbuild@0.28.2
    tools/score --final S3 --n 10000 --runs 1    # smoke only

The pages use the same `bench/scenes/measure.mjs` loop and Chrome flags as Nullblood.
The three.js build uses esbuild with minification. PixiJS uses its minified module.
S3 uses `Mesh`, `BatchedMesh` and `InstancedMesh`. All cubes move. The batch has one
opaque material and does not sort objects. S4 uses explicit instances in both engines.
Nullblood uses PBR and HDR. It had a depth pass in S3 up to `6c98886`, and none at `017ba0f`. Three.js uses Lambert lighting.
S1 uses `Sprite` and `ParticleContainer`. Both move sprites on the CPU.
S2 has no rival. Each paired engine has 6 s for startup and 5 s to finish
the 3 s warm-up and drain the GPU. Each case has 20 s including startup.
The GPU lock limit is about 1 minute.
For the paired CPU and serial times, Nullblood uses `readback=0`. For the GPU
pass times it reloads the page and starts the serial loop at the same tick.
This second pass has a 12 s limit. Its serial times are in `timedSerialMs`.
Record DNF if an engine exceeds its limit or a pass has fewer than 20 samples.
Keep the other results. A code error also gives a nonzero exit code.
The startup test uses fresh Chrome profiles. It keeps the system shader cache.

## Standalone runs

    (cd bench/rivals && npm install)             # exact versions in package.json
    bench/rivals/all.sh 2 > results.jsonl        # frame cases, one tools/gpu hold per case
    tools/gpu node bench/rivals/size.mjs         # download sizes

Set `MODULES=<node_modules folder>` to use an install outside the repository.

## Method

- M3 Max (16 cores, 64 GB), Chrome 159.0.8154.113 headless, WebGPU on Metal 3, 1280×720, DPR 1.
- Flags: `--disable-frame-rate-limit --disable-gpu-vsync`. The adapter is hardware (`fallback: false`).
- `three.html`: `n` cubes in a 3D grid, all in view. `MeshLambertMaterial`, one sun, one ambient light, no shadow.
  `separate`: one `Mesh` for each cube, rotation changes each frame. `batched`: one `BatchedMesh` with a shared geometry. `instanced`: one `InstancedMesh`, each matrix is written each frame. `instanced-static`: no update.
- `pixi.html`: `n` sprites (16 px) that move and bounce on the CPU. `particles` uses `ParticleContainer` with dynamic position.
- `measure.js`: warm-up, then uncapped `requestAnimationFrame`, then a serial pass with `onSubmittedWorkDone`.
- `screenshotMs` is one Playwright `page.screenshot` in a warm page.
- `size.mjs`: esbuild 0.28.2, minified, code splitting. It adds only the files that Chrome requests to draw one frame.

## Limits of the original standalone numbers

- The pages use simple code. They are not tuned. `WebGPURenderer` has render bundles and `BatchedMesh`; the bench does not use them.
- `firstFrameMs` changes much between runs (70 to 650 ms). A system shader cache is a possible cause (not verified). The files are local and not compressed.
- The three.js bench imports the build that is not minified.
- The sprite and particle cases have much overdraw. 1,000,000 particles cover the full screen.
- Other projects use this Mac. The GPU lock does not stop other CPU work.
- `frameMs` follows `cpuMs`. It does not show GPU cost. Use `serialMs` for a load limit.
- No phone run.

## Results

`results.jsonl` holds every run. `size.jsonl` holds the sizes.

- three.js, 100,000 separate cubes: no result after 2 min 41 s. I stopped it. `all.sh` skips this case.

## Sources for numbers that I did not measure

| Fact | Source |
| --- | --- |
| PixiJS v8 on a MacBook Pro M3: 200,000 sprites or 1,000,000 particles at 60 fps (renderer not stated) | https://pixijs.com/blog/particlecontainer-v8 |
| Unity 6000.6 built-in pipeline WebGPU build 3.83 MB, URP 7.31 MB (Brotli builds) | https://github.com/JohannesDeml/UnityWebGL-LoadingTest |
| Unity 6.0 empty project: 10.7 MB default URP, 2.0 MB after much package removal | https://gist.github.com/aras-p/740c2d4f9977ce92b7de72b1394dd365 |
| Godot 4.8 web release build 6.49 MB (the page uses Brotli and gzip precompression) | https://github.com/JohannesDeml/Godot-Web-LoadingTest |
| Godot custom build: 2.7 MB brotli after many export-template changes (4.4) | https://popcar.bearblog.dev/how-to-minify-godots-build-size/ |
| three.js user report: 4,000 meshes, `WebGPURenderer` 9.7 ms CPU against `WebGLRenderer` 4.5 ms (r183) | https://discourse.threejs.org/t/91904 |

The Bevy size is the file `wasm_example_bg.wasm.gz` of the `3d-shapes` WebGPU example, downloaded 2026-12-27
from `bevy-webgpu-examples.pages.dev`: 24.1 MB raw, 7.6 MB gzip as served, 5.2 MB after `brotli -q 11` here.
It is a full example build, not a minimal build. The JavaScript file (26 KB brotli) is not included.

I found no trustworthy published numbers for: GPU time by pass, heap allocations per frame, determinism,
headless simulation speed, test suite time, edit-to-verdict time and touch latency.

I found no trustworthy start time, draw-call, sprite or CPU frame numbers for Babylon.js, PlayCanvas, Bevy, Godot,
Unity and Phaser. I did not measure them, except the download sizes above.
