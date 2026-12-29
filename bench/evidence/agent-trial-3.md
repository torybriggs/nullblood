# Agent trial 3: Skein

An agent that had never seen the project made one 3D game. All times come from one clock of the project.

## Log

| Clock (used) | Event |
| --- | --- |
| 23:47 (2:09) | Start. Read AGENTS.md, the guide for agents of that time and what they name. |
| 23:49 (2:11) | First picture: the 3D starter of the guide, copied. `tools/check` 2.5 s, `tools/shot` 9 s. No error. |
| 23:52 (2:14) | First picture of my own scene. My shader failed first: `move` is a reserved word in WGSL (and in Blood). |
| 23:55 (2:18) | First playable round: title, 30 piers, score, end card, restart. No sound yet. |
| 23:58 (2:21) | Complete loop with sound, fall, hints and two stored plays. |
| 00:06 (2:29) | A review by another agent found 7 defects in the rules. A blind rhythm got gold. |
| 00:12 (2:33) | New rules, new plays, all tests pass. Pictures on desktop and `phone`, video. |
| 00:15 (2:37) | The game is on `main` (`8e1a28c`, commit at 00:15:35). The merge took 2:44 with its checks and the wait for others. |

First picture 2 min, first playable round 9 min, complete loop with sound 12 min, game on `main` about 29 min.
The last 15 minutes were balance and the repair of the review findings.

## The game

Hold to hang from a ring by a gold thread. Let go to fly. The drop goes around 30 drowned piers and makes each one gold. The
way of the drop stays in the air as a thread. The end shows the full ring from above.

| Player (bot) | Result |
| --- | --- |
| Lets go at 0.6 of the rope | Closes the ring on seeds 1 to 12. Seeds 1 and 2: 26.4 and 26.3 s |
| Steady thumb with small errors, mean of 8 runs | 27.7 s, gold (limit 30 s) |
| Loose thumb with large errors, mean of 8 runs | 38.7 s, bronze (silver limit 38 s) |
| Eyes closed: 77 fixed rhythms, seeds 1 and 2 | No gold |

The hash of the gold play is equal in Node and in Chrome, on desktop and on `phone` (`63cd7f1c`). There were no GPU errors.

## What hurt

1. No path from a name to its signature. `input.action` returns `ichor.Button`, but no document said so. `blood map` gives no
   answer while the code has an error. I read engine source for the button, `Quat`, sound loops, `SurfaceIn` and the camera.
2. `tools/merge --help` from a worktree waited forever, because `.git` of a worktree is a file. Six tools gave a Node stack for
   `--help` or for a wrong option.
3. No path from a test bot to a play script. I wrote the first plays by hand.
4. A game without a `Picture` gives about 12 equal errors from a generated file. So the rules cannot be tested first.
5. The edit loop was four commands, and a wait for the GPU looked like slow code. A picture needs 1 s; the wait was up to 23 s.
6. `move` is a reserved word in Blood and in WGSL. The WGSL message showed the line, so this cost one minute.
7. `tools/play --shots 1850-1900` is refused. Not repaired: `every:N` and a list exist.

Good: the 3D starter worked with no change. My own first scene looked right on the first picture. The family calls for title, hint
and end card took minutes. Errors of `blood check` were clear, except for item 4.

**Ease: 7 of 10.** The engine is a 9. The search for names and the waits took the rest.

## What I repaired

| Problem | Repair |
| --- | --- |
| 1 | `tools/api <word>` finds each public name, signature, comment and line, also when the code does not compile. |
| 2 | `tools/merge` runs from any worktree and tells when it waits. `--help` works in 17 more tools. A wrong option gives one line. |
| 3 | `tools/bot <game> 'Pilot {}' --out FILE` plays a bot and writes the play script. |
| 4 | A game without a `Picture` gets a note, and `blood test <game>` works. |
| 5 | `tools/test <game> --shot TICK` is the edit loop: build, tests, plays and picture, with seconds and a verdict. `tools/gpu` and `tools/cpu` print the wait. |
| Suite | At most four builds at the same time, through `tools/cpu`. The two seeds of a play run at the same time. |

the guide for agents of that day names each of these.

## Numbers

All on the shared M3 Max. The load average is the value of one minute at the start.

| Measure | Target | Runs | Load |
| --- | --- | --- | --- |
| Test suite of all games, warm | 30 s | 23.8, 29.8, 34.1 s. Each ended with two faults of Smelt | 15, 19, 16 |
| Test suite, first run after a merge | 30 s | 59.6 s (one run, one fault of Smelt) | 31 |
| Test suite before the repairs | 30 s | 199.9 s (one run, not clean: I edited tools during it) | 107 |
| Edit to verdict: engine file, build, tests, plays, picture | 30 s | 119.1 (114 s was the GPU queue), 12.8 (5 s), 5.0 s | 4, 13, 14 |
| `ichor.capture()` of Skein, desktop, GPU alone, median of 9 | 100 ms | 58.7, 57.3, 57.4 ms | 35 |
| `tools/shot --built`, complete command | none | 1.0 s (one run) | 37 |
| Steps per second without a screen, Skein | none | 939 000, 915 000, 804 000 | 35 |
| Steps per second without a screen, Spin | none | 2.74, 2.67, 1.70 million | 35 |
| Steps per second without a screen, Aurochs | none | 891 (one run) | about 30 |

The edit was in `Rand.unit`: 17 tests of 116 ran again, the others came from the cache of Blood. An edit of an unused constant
gave 18.4, 12.0 and 10.5 s at a load of 30. The suite, the edit loop and `tools/shot` are wall times with a shared GPU. They show
the wait of an agent, not the speed of the GPU. Without the GPU queue the edit loop is at the target.

The suite is near the target when it is warm, not after a merge. After these runs each play also takes a processor slot. The longest single job is `aurochs/win.play`: 5972 ticks at 1.1 ms.

## What is weak

- Skein: the task asks for a round of 30 to 60 s. The gold play is 26.4 s and gold needs less than 30 s. Only silver and bronze
  rounds are in the range. A longer course needs new plays and new limits.
- The GPU queue is the largest cost for an agent. I saw waits of 95 and 114 s for a picture that needs 1 s.
- `tools/merge` does not run the play scripts. `smelt/touch.play` fails on `main` at `91b7c25` (`stage` is 0, not 1).
  When it passes, the plays belong in the merge.
- `tools/merge` has no order for those that wait. With five in the queue, a late one can go first.
- Skein: a second finger that rests on the glass keeps the thread. The release needs all fingers up.
- `tools/api` reads text, not types. A name in an unusual form can stay hidden.

## Not verified

- No person played Skein. All balance comes from bots. The sound of the gold run has -19.8 LUFS and a true peak of -1.4 dB. No person heard it.
- No test on a real iPhone. `phone` is a profile in Chrome. No GPU time of Skein with the GPU alone.
- The tools `load`, `memory` and `pack` ran with `--help` and with a wrong option only after the change of their option reader.
- No second model reviewed the changes to the shared tools (`gpu`, `cpu`, `merge`, `test`, `check`, `exports`).
- The repairs of the review findings on Skein, other than the blind rhythm, have no test of their own.
