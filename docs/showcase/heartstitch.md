# Heartstitch: plan and numbers

**The feeling in one sentence:** *you are small, exact and fast in something very old and very large, and each thing that you touch with the needle answers.*

Patterns that fight this feeling stay out: no combo counter, no screen full of numbers, no long text, no camera that moves by itself in a fight.

## What we take from others

An AI agent read these pages on 2026-12-28. (s): it read only a search summary. Nobody watched a video. Maker = from the people who made the game, fan = measured or written by others.

| Source | What we take |
| --- | --- |
| [Celeste, Player.cs](https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs) (maker) | Coyote time 6 ticks, half gravity at the top, the corner of a roof moves the head, a dash of 9 ticks with a freeze of 3, a wall jump holds the control for about 10 ticks |
| [Celeste and forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html) (maker) | The wall jump works a little away from the wall. Forgive early and late presses. Do not tell the player |
| [Quick Slash, wiki](https://hollowknight.wiki/w/Quick_Slash) (fan, s) | One stroke each 25 ticks is slow and heavy, 15 is fast. We take 17 |
| [Combat](https://hollowknight.wiki/w/Combat_(Hollow_Knight)), [Focus](https://hollowknight.wiki/w/Focus) (fan, s) | The down stroke bounces on enemies and on thorns. Healing makes you stand still for about 1 s: a risk that you choose |
| [How the devs mapped it](https://www.gamedeveloper.com/design/how-the-i-hollow-knight-i-devs-mapped-out-their-metroidvania-) (maker) | Start from places that make you curious, not from a grid of rooms |
| [Unity on Hollow Knight](https://unity.com/case-study/hollow-knight) | Flat pictures in many depths, and soft clear shapes as light |
| [Silksong, PC Gamer](https://www.pcgamer.com/games/action/team-cherry-explains-silksong-is-more-lethal-because-players-are-too-hornet-is-inherently-faster-and-more-skillful-than-the-knight-the-base-level-enemy-had-to-be-more-complicated-more-intelligent/) (maker, s) | A faster hero needs enemies with more than one idea |
| [Animating Ori, notes of the talk](https://zyzyz.github.io/en/2018/01/GDC2015-Animating-Ori) (notes) | One clear value for the hero against a rich picture |
| [Metroid Dread tips](https://www.nintendo.com.au/news-and-articles/metroid-dread-report-vol-9-handy-tips-for-newcomers) (maker, s) | A flash comes before each attack. The hero never has to stop to act |
| [The Lost Crown, access](https://developer.microsoft.com/en-us/games/articles/2025/03/prince-of-persia-the-lost-crown-accessibility/) (maker) | The map marks the ways that you could not pass. An easier setting at any time |
| [World design, GMTK](https://gmtk.substack.com/p/the-world-design-of-hollow-knight) (fan) | Show the lock long before the key. A rest place completes the map |

From Salt and Sanctuary: weight in each hit, a dark mood, and a risk that you choose. No page was read for it.

**Not found:** hit stop, mercy time and dash times of Hollow Knight, numbers of Silksong, Ori and Dread. Our numbers for these are our own first values.

## The idea that joins all parts: one verb, one resource

- **The needle does all.** You strike an enemy, a knot, a seal, a shrine, a weak wall. There is no "use" button. Down in the air bounces. **Hold down on the ground** and the hero kneels and sews: that heals. So a phone needs only jump, strike and dash.
- **Gold is one number.** Each hit gives a little, each enemy leaves some. Ten gold heal one bead. At a knot all loose gold goes into you, and each full measure makes you stronger. If you fall, the gold stays there, one time. So each heal and each step away from a knot is a choice.

## Numbers

1 unit = 1 tile. 60 ticks = 1 s. Each number is a knob.

| Part | Start value |
| --- | --- |
| Body | 0.6 × 1.35. The picture is 1.6 high |
| Run | 8.2 u/s, 5 ticks to full, 4 to still, turn × 2.2 |
| Jump | 3.4 u high, 20 ticks up, fall × 1.9, 21 u/s at most, hang at the top, tap = small hop |
| Forgiveness | 6 ticks after a ledge, 7 before the ground, 8 for a strike, 0.3 at a roof corner, wall jump 0.15 u away and 6 ticks late |
| Strike | The hit is in the press tick. 5 ticks active, next stroke after 17. Reach 1.75. Ground and air |
| Bounce | The down stroke gives 2.4 u of height, and gives the dash back |
| Dash | 19 u/s for 10 ticks (3.2 u), rest 26, one in the air. No gravity. Foes, shards and stone hands go through you. Thorns do not |
| Gloamlily | The down stroke throws you 4.4 u up, and gives the dash back. Each one before a landing rings a higher note |
| Wall | Slide 3.2 u/s. Jump off with 8.6 u/s for 8 ticks, then the player steers again |
| Hit stop | Hit 4, last hit 9, hurt 12. Shake and sparks go on |
| Hurt | One bead, knock 8 u/s for 11 ticks, mercy 70 ticks |
| Fall | At most 75 ticks from the last bead to the control at the knot |
| Attack of a small foe | Its start shows for 38 ticks. It begins only when the foe is less than 6 u to the side, so it is in the smallest picture |
| Heal | 45 ticks on the knee, 10 gold, one bead |
| Camera | 10.5 u high on its side, 13 u wide upright. Looks ahead 12 %, takes a new height only on the ground. The hero is above the thumbs |

## The rooms

The giant is one world with no load and no cut. Each room is a frame for the camera. The mouth of one room is the start of the next one.

```
                                    [Spine]──[Valve ◉]──[Heart ☠]
                                       │ climb
 [Eye ●●]────[Ribs]────[Sternum ◉]──┘ ══dash══[Lung]────[Barb ✦ climb]
     │ one way up          │
  [Thread ✦ dash]──[Wells]──[Throat]
                      │ weak floor
                  [Cistern ●]
```

◉ knot · ✦ skill · ☠ boss · ● hidden bead · ══ a scar that only the dash can go through

1. **Eye → Ribs → Sternum.** You learn to fall, run, jump and strike. The Sternum shows you a scar to the right and a shaft above, before you can pass one of them.
2. **Down: Throat → Wells → Thread.** Buds, darts and thorns. The dash is at the end, and the way up to the Eye needs it.
3. **Right: Lung → Barb.** Wide gaps for the dash. The Barb is a pit, and its skill is the only way out of it.
4. **Up: Spine → Valve → Heart.** All skills together, a last rest, then the heap `cairn`. The last stitch wakes the Sleeper.

**Each room teaches one thing.** You meet it first where a fault costs little. A later room asks for it again.

| Room | It teaches | How | Who asks again |
| --- | --- | --- | --- |
| Eye | Jump, then strike | A nugget stands on the first ledge above the hero. A wall with cracks hides a bead | Wells: a weak floor |
| Ribs | A foe shows its attack first | One cleft on flat ground, then a pit with thorns, then a cleft on a small ledge | Sternum |
| Sternum | A knot takes the gold and gives life | The first knot is in the middle. A scar and a high shaft show two ways that are not open yet | Valve |
| Throat | A shard can go back | Buds stand on the ledges and spit at you while you come down | Spine, Heart |
| Wells | The needle carries you | Lilies stand over the pools. The low way is also safe | Lung |
| Thread | The dash | The pit behind the shrine is too wide without it. Then each step up needs it | Lung |
| Cistern | A secret pays | It is below the weak floor of the wells. It has a bead and gold, and no foe | Eye: the high corner |
| Lung | Dash, bounce, dash | A bounce on a lily gives the dash back over the thorns | Heart |
| Barb | The climb | The pit has one way out, and the shrine gives the skill for it | Spine |
| Spine | Look up before you climb | Buds hang on the walls of the shaft, and a splint waits on each turn | Heart |
| Valve | Stop, and get ready | A knot, and no foe | |
| Heart | All of it | Jump over a wave and a low hand. Stay low below a high hand. Strike when the chest opens | |

| Skill | Opens a way | In a fight |
| --- | --- | --- |
| Dash (thread) | Scars, wide gaps, the way up from the thread | Goes through an attack with no damage |
| Wall climb (barb) | The pit, the spine, the corner of the eye | Holds you above the ground wave of the heap |

**A room is a level text** (`games/heartstitch/levels/`, the format of `nullblood.level`), so a person can open it in the editor: `/heartstitch/?edit=sternum`. The places count from the lower left corner of the room.
Seed 101 to 112 starts in one room with the skills that it needs: `/heartstitch/?seed=108` is the Lung.

**Proof that nobody gets stuck** (`reach_tests.blood`). From each place where the hero can stand, a test plays runs, jumps, dashes and climbs with the real `Runner`. For each set of skills it proves that the first knot, or the shrine with the next skill, is in reach from each place. With all skills, each thing in the giant is in reach. The pilot finds its way with the same map, so an edited room needs no new script.

**The easier setting** is the row "Easier" of the settings, in the pause menu and on the title: three more beads, a heal for 5 gold, more mercy after a hit, and a fall costs no gold.

**The heap** has 72 life. A hit in its open chest takes 2, or 3 with 100 gold in the seams. A hit on a hand takes 1. The order of its attacks never changes: slam, sweep, slam, rain.

| Attack | Its start | The answer |
| --- | --- | --- |
| Slam | A hand hangs over you for half a second | Go away from it, then jump over the wave |
| Low sweep | The hand lies on the ground and pulls back | Jump |
| High sweep (each second sweep) | The hand waits at the height of your head | Stay on the ground |
| Rain | Both hands strike the roof | Walk between the stones. One always comes where you were |

Below half of its life there are three slams, and the sweep comes back at the other height. The chest is open for 92 ticks, then for 76.
Two pilots measure the danger (`pilot_tests.blood`). The good one loses 1 bead and needs 4613 ticks (77 s) from the valve to the last hit. The late one sees the heap 250 ms late: it loses 15 beads and gets the heap from 72 to 32. A person did not play it yet.

**The map** (E, Tab, Y, or a tap on the beads) shows the rooms that you saw, and a hint of each next one. The world stands while it is open.

**The menu** is the menu of the engine. "Start again" goes back to the last knot and loses nothing. After the last stitch it gives a new giant. The title also gives a new giant, with a second tap to confirm.

## Open points from the test of 2026-12-28

A fresh agent played 98 s of 0a6bff2e: touch, `phone`, no save, no hints. It saw six still pictures for each turn, no motion and no sound. It is not a person.

| Time | Where | What happened | State |
| --- | --- | --- | --- |
| 79 to 94 s | The first lily | It looked like a floor. Six falls, six beads. A flyer attacked in the same place. A part comes from the test script: the stick goes to its middle between two parts | The flyer has a new place. The lily has the look of a bud: no flat top, sharp petals, gold in its mouth |
| 59 to 64 s | The first bone in the Throat | Free air in front, but a slanted rock stopped the head at x 103.65 | The rock is higher |
| 50 to 54 s | The first knot | Empty beads and 63 gold. The player hit the sign as a guess, and one stroke took all the gold | The knot shows its trade before the stroke |

**The lily again, as a bud (693ee81f).** A new agent played 29 s from the first lily (seed 105). It took the bud for a closed flower, "a prize or a creature", and never for a floor. One fall and one bead at the first pit, against six and six. It crossed at 5 s with a plain jump. It threw itself up from the second lily at 5.5 s, after the picture of the buttons. Two things changed besides the look: the flyer is away, and in this script the stick stays pushed between two parts. So the look alone does not explain the difference. Open: at 12 s a flyer and a shard came together, and the player did not know which one hit them.

**Next round: a new backdrop costs one long frame.** `heap` measured it in Node on the Mac. When the view changes, `Vista.step` paints a full `Backdrop` in one frame: 4.4 to 4.65 MB and 2.3 to 4.7 ms, against 0.10 ms for a normal frame. It occurs 8 to 9 times in a minute of play. Nobody measured it on a phone. Paint the next backdrop before the change, or in parts over some frames. Then make the limit of Heartstitch in `LIMITS` of `tools/harness/heap.mjs` smaller (45 MB in a minute), or remove the line.

## The knot and the first stroke down (2026-12-29)

- **The knot shows its trade before the stroke** (`Picture.offer`). A knot takes all the gold and fills all beads, and one new bead comes at 40 and at 180 gold. So coins go from the number to the knot, and over it stand the beads that come back. The new bead has a ring: the gold in the giant with the gold of the hero.
- **A lily answers a stroke down for the 16 ticks of its picture.** Foes, shards and thorns keep the 5 ticks. In one jump over the first lily the hero bounced at 13 press ticks before, and at 25 now: from the top of the jump to the thorns.
- **The hanging rock in the Throat is 0.6 higher.** The gap below it was 1.1, and the hero is 1.35 high.

**The blind player** (a new agent, touch, 89 s from the Ribs, no hint, the stick stays pushed between two parts). At the knot, before the stroke: "the ring takes my gold and gives me one more health dot". It gave 51 gold and got the sixth bead at 24 s. The first lily: three tries, two falls, and the bounce at the third. That stroke came 4 ticks before the lily, so the old rule also had it: only the sweep shows that the stroke is easier.

Open: the player still believed that the lily can hold them ("it holds me or bounces me over"). A cleft, a flyer and a bud together after the first lily killed them at 73 s. No sign showed the way at the bottom of the Throat.
