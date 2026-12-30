---
name: second-nature
description: Design the rules of a game, make it more fun or give a reason to play again, then make it feel good. 20 mechanics with how to choose one, the loops (what a player earns, spends and keeps, upgrades, an economy, progress over days), and 139 patterns of game feel (input, movement, impact, animation, camera, sound, fair fights, teaching, reward, interface, access), each with start values and the Nullblood part that gives it, and a review method. Use it when you plan or make a new game in games/, change its rules or how it plays or looks in motion, or review or polish a game.
---

# Rules and game feel in Nullblood

- `mechanics.md`: what the player decides. 20 mechanics, which ones fit together, and how to choose. Read it first for the rules of a game, or when nobody
  wants a second round.
- `loops.md`: what one round gives to the next: earn and spend, growth, a harder next step, what stays after the page closes. Read it when a game keeps more than a best score, or when
  people like the first minutes and then stop.
- `guide.md`: how it feels in the hand. The Second Nature guide by Sunil Pai (https://secondnature.sunilpai.dev, MIT, `LICENSE`), not changed.
- `docs/feel.md`: how to call `engine/feel`. `docs/research/feel.md`: each pattern with its priority and engine part, and
  a list of 31 yes or no questions for a review.

Where the guide and `AGENTS.md` do not agree, `AGENTS.md` is right.

## A new game

1. Write one sentence in the game's document: the feeling that the game wants. Leave out each pattern that fights it.
2. Choose the rules with `mechanics.md`: one core mechanic, one or two that support it, and the reason for each. Do this before the feel work: good feel does
   not repair a game with no decision in it.
3. Does anything stay after a round, other than a best score? Then fill the plan in `loops.md`. If not, go on.
4. List the actions that a player does most. The first three get half of the work.
5. Read "How to work" in `guide.md` and the sections for these actions. Build in this order: Response, Forgiveness,
   Movement, then Impact, Camera and Sound. Play it with plain shapes before you make art.
6. Use the parts of the engine in the table. Do not write a second spring, shake, timer or camera.
7. Put each number in `fn knobs` with a clear name, and give each effect a switch. Then `nullblood.tune` changes it live.
8. Before you say that the game is ready, answer the 31 questions in `docs/research/feel.md`, section 3, with proof.

## A review

Do the eight steps of "How to work" in `guide.md`. In Nullblood, build one change at a time, each with a switch in `fn knobs`. Tell the person which knob to change.

## The part of Nullblood for each group

| Group | Use |
| --- | --- |
| Forgiveness | `feel.Coyote`, `Buffer`, `Timer`, `Latch`. `Runner` has coyote time, the jump buffer and corner correction |
| Movement | `feel.Runner` with `RunnerConfig` (height and time of the jump, cut, fall, hang time), `Thruster` for a craft |
| Response | `input.action`, `input.stick`, `input.drag`. The step is fixed at 60 Hz, and `View.draw` gets `alpha` for smooth motion |
| Impact | `Clock.world.stop` (hit stop), `slow_motion`, `Shake`, `Flash`, `engine/fx` for particles |
| Animation | `Spring1` to `Spring3`, `SpringAngle`, `Squash`, `Trail`, `Tween`, `Ease`, `wave` |
| Camera | `Follow`: look-ahead, dead zone, platform snap, smooth at each frame rate |
| Sound | `Audio.play` with `volume`, `pitch` and `pan`, `play_on` for sounds on the beat of the music, `rumble` for a gamepad |
| Luck | `Rand.stream` for rules, `Rand.at` for the picture, `Bag` for fair luck |
| Reward and interface | `RollUp`, the pause with its settings (`skills/nullblood/references/menu.md`), saves (`skills/nullblood/references/save.md`), and the shared title, hint and end card in `skills/nullblood/references/draw-2d.md` |

## What is different in Nullblood

- The simulation counts ticks, not seconds: `ticks = round(ms * 60 / 1000)`. The guide says seconds. A fixed step makes
  both correct at each frame rate.
- The view never changes the simulation. Shake, squash and particles belong to `View`.
- A slow motion longer than 4 frames must change the speed smoothly, and the picture must move in each frame. If not,
  it looks like lost frames. A player saw that in Spire.
- A phone is a first target: act on touch down, 44 px targets or more, no important thing under a thumb. An iPhone has
  no vibration in Safari, so do not depend on it.
- An effect must fit in the frame budget. A late frame feels worse than a missing effect.
