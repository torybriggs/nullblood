# Slumberfell: the motion of the enemies

The hero has the page [slumberfell-motion.md](slumberfell-motion.md), and the stag has [slumberfell-deer.md](slumberfell-deer.md).

## The enemies: three shapes for each one

Each enemy has a shape at rest, one before a blow, and one in the blow. A person must know them as black figures, with no light in the stones.
The rules give the ticks, and the shapes only follow them. The shapes are in `games/slumberfell/stances.blood` (cairn, wick) and `games/slumberfell/great_pose.blood` (Warden).
`tools/motion slumberfell.shard.blow` shows the cairn from the side and from the front.

| | At rest | Before the blow | The blow |
| --- | --- | --- | --- |
| Small cairn | Low on four legs, the shell flat on its back and the claws on the ground | A dip of 6 ticks, then its full height in 9 ticks: the claws of one arm are up beside the head, the body leans back, and the shell stays closed | Long and low: the arm is in front, and the shell is open to both sides. The fist stays in the ground, and the first pull is too weak |
| Wick | A bud: ten splinters close over the head | The bud opens as a star, and one bright splinter stands up behind the head | The tip comes down, the bud closes and goes 0.7 m to the front with the throw |
| Warden, fist | The arms hang | One foot goes back, and the fist goes up behind the head | The other foot goes to the front, and the fist crosses the full picture |
| Warden, column | The arms hang | Both arms go over the head, and the head looks down at the person | The full body falls behind the column |
| Warden, foot | The arms hang | One leg and both arms go up | It stamps, and the hips go down 0.7 m |

What each large motion has:

- **A small move the other way first** (6 to 11 ticks). Without it, the lift starts from nothing.
- **A hold.** The shape stays for the longest part of the warning, so a person can read it.
- **A last pull** in the final 11 to 16 ticks, with a small tremble. It says "now".
- **A fast blow.** It gets faster until the contact, and it uses 6 to 9 ticks.
- **Weight after it.** The body goes a little too far and comes back (`settle`).

The Warden on its knee is the reward of the fight. A leg gives way and the chest jerks up (6 ticks). It falls for 11 ticks, and gets faster. At tick 17 the knee meets the ground:
dust goes out in a ring, the picture shakes, and the chest gives light to the ground. The face looks at the person, between the two arms. It breathes, and it stands up from tick 116.

Near a small enemy the camera goes 0.3 rad around the hero and to one side (`Follow.brawl`). Before that, the hero stood in front of the warning on a phone.

## The joints between the shapes, and the feet

A shape can be good and the change into it bad. Each new mood started from the shape at rest, so an enemy that was hit in its warning jumped to rest first.
Now each mood starts from the last picture (`ShardPose`, `GreatPose.from`), and the shape goes over in 9 ticks.
**A hit is faster: 3 ticks, and 65 percent of it is in the tick of the contact.** The stop of the hit shows that picture, so a slow change makes a blow soft.

The feet turned with the body. Now a foot that stands stays at its place in the world (`Tread`):

- In a walk one foot has half of a round in the air, and it lands where the body will be in the middle of its time on the ground.
- In a turn on the spot, the foot that is farther from its place makes a step, and then the other one. The body leans over the foot that stands.
- In the blow of the cairn one foot leaps to the front, and it lands with the hit. The other one stays and pushes.
- A leg of the Warden is stiff. It turns at the hip and points at its foot. A step takes 20 ticks, and 8 in the sweep.
- After the contact the fist of the sweep goes on through the air. The column and the foot stop at the ground.

Measured with `tools/motion` on the M3 Max. "Jump" is the largest change of the way in one tick:

| Motion | Before | After |
| --- | --- | --- |
| `shard.hit`: a blow in its warning | the arm jumps 194 cm | 111 cm, and that is the contact |
| `shard.late`: a blow in its rest | the head jumps 166 cm | 125 cm, and that is the contact |
| `shard.turn`: a turn on the spot, then to the side | a foot slides 167 cm | 7 cm |
| `shard.blow`: walk, warning, blow, rest | a foot slides 281 cm | 4 cm |
| `warden.sweep`: the sweep of an angry Warden | the fist jumps 313 cm at the end of the rest; a foot slides 671 cm | 246 cm, and that is the contact; 0 cm |
| `warden.end`: its end while it stands | an arm jumps 308 cm | 19 cm |
| `warden.turn` | a foot slides 153 cm | 0 cm |

The way of the head from the picture before the contact, in cm. The first number is the contact, and then each tick after the stop:

| | Contact | 1 | 2 | 3 | 4 | Largest |
| --- | --- | --- | --- | --- | --- | --- |
| A blow in its warning, before | 27 | 145 | 180 | 206 | 221 | 221 in tick 4 |
| after | 35 | 146 | 177 | 203 | 217 | 217 in tick 4 |
| A blow in its rest, before | 170 | 267 | 300 | 324 | 340 | 348 in tick 6 |
| after | 127 | 256 | 298 | 322 | 339 | 346 in tick 6 |

In the three blows of the Warden each foot is on the ground at the contact. In the stamp the body carries the right foot, and the left foot stays.
A side blow turns the front of a cairn along the blow. A figure that fell has no velocity, so it lies still between two ticks.

The stage drives the enemies with the numbers of the rules and not with the rules themselves. No rule reads these files, so no result of a fight can change.
There is no footage for the enemies: the order of the feet is the trot that they had. A step on the spot makes no sound yet.

## The forms of the stone

`games/slumberfell/models/forms.blood` has the forms, and each one is flat faces with worn, lighter edges:

- `plate`: long, with a ridge, and it ends in a point. The shell, the ribs, the beak and the legs of the cairn are plates.
- `broken`: a block that lost four large corners. The fist, the head and the legs of the Warden are these.
- `Mason.claw`: three stones in a row that bend, and the last one is a point.
- `Mason.flame`: ember in the form of a plate, for a gap between plates. A block of ember looked like a painted sign.

The ember of a small cairn is one thin crack: white gold in the middle line, dark red at the edge. The way across the ember is in its UV, so it costs no triangle.

The cairn has the same eight parts as before, so no rule and no size of a hit changed. A foot part has two legs, one in front and one at the back on the other side: it trots.
`tools/model slumberfell.models.shard` shows 3 334 triangles and 13 draws for all parts, and the Warden has 9 100.

A blow goes through the Warden (`Pose.takes`): the chest goes with it, the head comes after, and the arms swing out. On its knee this is larger.
In a fight with a small enemy the grass between the two lies flat (`Impact.grass`).

A fist or a column between the camera and the hero opens in a soft pattern (`veil_of` in `great.blood`, `fn open` of a look in `engine/r3d/shape.blood`), so the player
sees the next blow. The blow lands as whole stone, and the arm opens from tick 5 to tick 16 after it. Its shadow stays.

Measured on an M3 Max, Chrome, quality 1, 669 × 743 at scale 3, `?seed=77`, alone on the GPU, three runs each in turns, before the forms and with them:
2.14, 2.02, 1.99 ms and 2.06, 2.01, 2.02 ms (median of all passes). The difference is below the noise. One shard and one wick were near. Four enemies are not measured.

## The first ledge

A hero who runs over the first ledge and opens the cloak late made the camera swing down: the arm had land behind it, so the camera went up and looked down
(`WAYS` in `engine/phys/chase.blood`), and then a short arm raised it once more (`Follow.above`). Now these two do not start in the air. The arm goes over the edge
with 0.9 m of free room, and a soft tilt keeps the hero in the picture. The test "over the first ledge the camera stays level" has the numbers.

At a large rock the arm comes in fast: at 3 of 12 rocks its first tick is 0.92 to 0.98 m. A person can see that. It stays so, because a slower arm hides the hero
behind the rock (`NEARER` in `engine/phys/chase.blood`). In the woods the largest step is 0.06 m.

## A shard at rest

A heap of pale stones in the dark grass looked like dry leaves. Now a coal breathes in it (`coal` in `games/slumberfell/cairns.blood`), and a thin red light with a few
sparks is over it. When the shard wakes, the coal flares up for half a second (`Weather.glow`). The light of the dale is the same.

## The phone

With touch, the bar of the Warden is beside the bars of the hero, and below them if the screen is too narrow (`games/slumberfell/words.blood`).
A fir near the eye gets light from the ground, so its branches are not black from below (`under` in `engine/land/forest.blood`).
The stones of a broken Warden open between the camera and the hero, as its arms do in the fight (`RUBBLE` in `games/slumberfell/great.blood`).

## The full walk

The bot (`Pilot {}`, seed 1) goes to the end of the game with three wells in 19,850 ticks, native and in the web build (2026-12-28, 20:25, commit 8c9b2491 with
the dale). A change of a motion changes the walk, so record it again: `tools/bot slumberfell 'Pilot {}'`.

Still weak at phone size: the gold thread is a thick white line when it passes near the camera, and grass in shadow near the road is almost black. No person has
played this version yet.
