# Decisions

The base decisions and their reasons. To change one, bring a reason that is stronger, with a measurement where the reason is one.

## The language and the shape of the engine

- **Blood holds the engine, and JavaScript is a thin host.** One language for the rules, the picture and the sound makes a run exact, and the same code runs in the browser, in Node and in a desktop program. Blood kernels in WebAssembly need about the same time as C (0.94 to 1.15 times).
- **`workspace.blood` is the only place that names the version of Blood.** The language changes often. Each version has its own build stores, because an older Blood cannot read a store that a newer one opened.
- **One command buffer for each frame.** Blood writes it, and one loop in the host decodes it. No JavaScript for each object: 10,000 draws need 0.90 ms, against 1.00 ms with direct calls.
- **The same seed and the same input give the same run.** The state has each field that can change the future, and its hash is stored in the plays. So a fault can be repeated, a test can play a game to its end, and two devices can play one match. A new version of the language can change last bits: a stored hash then changes in a commit of its own, with the cause.
- **The rules never read the GPU, the clock or a file.** Each of them changes from run to run.

## The picture

- **Clustered forward+ with a thin prepass on a computer, and one pass with fewer lights on a phone.** Deferred shading adds memory traffic for each pixel.
- **Automatic batching before new features.** 10,000 separate objects took 14.7 ms (p99) without it, and 3.9 ms with the first version.
- **A game names the large parts of the renderer that it uses** (`engine/r3d/extra.blood`). The first download of a small 3D game stays below 150 KB.
- **Safari gets 1 sample and a filter for the edges.** Safari runs the pixel shader for each sample. In Slumberfell, 4 samples took 10 times as long.
- **The picture gets smaller when a device cannot hold 60 Hz** (`engine/gfx/pace.blood`). A measurement turns it off with `?pace=0`, so a number cannot hide behind a smaller picture.
- **A dark line around forms is a second drawing of the model, not a pass that looks for edges.** On a phone, the edge pass took 0.8 to 2.1 ms and the second drawing 0.04 to 0.4 ms, and the edge pass was not calmer in motion.
- **Bounce light traces the scene in voxels.** WebGPU has no ray tracing. A list of boxes would be work for each game.
- **`if` in a pixel shader, not a WGSL `switch`.** The switch was slow on Apple GPUs: `docs/research/performance.md`.
- **The points of a mesh are only on the GPU.** The game uploads them and forgets them, so Slumberfell needs 105 MB of memory in place of 128. When the browser takes the device away, the page stops. To bring a device back, a game would need another source for its meshes.

## Rewind and two players

- **Rewind copies the memory of the module.** So it works in each game with no code of its own.
- **Rollback copies only the world.** A correction must not make the picture jump.
- **A message has all inputs that the other device did not confirm.** A lost message then costs nothing.

## Agents and proof

- **One index, one skill, one page for each task.** `AGENTS.md` is always in the context of an agent, so it has only the index and the rules that differ from common practice. `skills/nullblood` has the rest.
- **The examples in the documents are tests.** `tools/harness/docs.mjs` compiles each Blood block and plays both starters.
- **The tests run in release mode, and `--debug` is for the search of a fault.** The two modes gave the same faults, on the same lines, and the same states in 26 stored plays of 9 games (Blood 0.0.26; 0.0.30 gives the same faults). After a small change of the engine, the native tests of a full proof need 47 s, not 276 s (one run each, M3 Max). Each new version of Blood gets one run with `tools/native-tests --debug`, because a plain `blood test` uses that mode.
- **A tool returns the picture, the state and the times in one command.** An agent cannot see a game in another way.
- **A capture proves a picture, and a measurement alone on the GPU proves a time.** A test cannot see a dark or ugly picture, and a time from a shared GPU is not valid.
- **`tools/lib/os.sh` and `tools/lib/os.mjs` have what a Mac and Linux do in different ways.** A new tool asks them, so it works on the two from the start. A tool that needs a Mac says so in one line (`mac_only`, `needMac`), and so does a tool that needs a program that `tools/setup` does not install (`need`).
- **The same source gives the same `.wasm` only with the same LLVM.** Blood loads the newest LLVM library of the computer, also when another clang links the file, and LLVM 18, 19 and 23 give different code. The runs and their states were equal in each build that we compared.
- **`main` changes only after a full proof** (`tools/prove`), when agents work at the same time (`tools/merge`).

## Games

- **Gold is alive.** Gold is the player, the reward and the light in our games. Ember red with angular shapes is danger, never color alone.
- **Afterglow has its own copy of the physics of planck, in `f64`.** Each level must be possible in one ride. The recorded rides of the original prove that only when both games give equal numbers.
- **The gallery, the engine and the sign are red, and the games are not.** The rules are in `docs/brand.md`.
- **The public copy has the level editor for Lantern Yard only, and it keeps the levels in the browser.** Its server mode writes files, and a public copy has no server. A visitor builds in seconds, which no other card shows.

## License

- **MIT for everything we made.** You can use it in any game. Parts of other people keep their own license: `THIRD-PARTY-NOTICES.md`.
