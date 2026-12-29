# The deer of Slumberfell: what the references say

See them: `tools/motion slumberfell.deer_gallop --real`. All motions: `deer_graze`, `deer_walk`, `deer_fright`, `deer_gallop`, `deer_leap`.

## Sources

| Source | License | For |
| --- | --- | --- |
| Muybridge, *Animal Locomotion*, plate 686, "Fallow deer, buck and doe, galloping", 1887. Wikimedia Commons, `Fallow deer, buck and doe, galloping (rbm-QP301M8-1887-686).jpg` | public domain | the gallop |
| The same work, plate 682, "Fallow deer, buck, trotting, and galloping" | public domain | the tail, the head in a faster gallop |
| `creatures.jpg` of the art direction, the lowest row | ours | the shapes: the mouth in the grass, the high neck, the leap |

The lead of Slumberfell looked at free clips of red deer in a park for the walk and for the look up. Their numbers are below.

## The gallop: ten pictures for one stride

Plate 686 has 12 pictures of a white buck from the side. Picture 11 is again nearly picture 1, so one stride is ten pictures.
Part 0 of the stride is the picture in which the first hind foot lands (picture 10). The number for a meter comes from the height of the back.

| Part | Picture | The feet | Pitch, nose up | Neck above the horizon |
| --- | --- | --- | --- | --- |
| 0.0 | 10 | the first hind foot lands, both front legs are folded | -3° | 57° |
| 0.1 | 1 | both hind feet carry, below the hips | 2° | 75° |
| 0.2 | 2 | they push, one front knee goes out | 9° | 70° |
| 0.3 | 3 | the hind legs are long behind the body, one front leg is straight | 9° to 4° | 62° |
| 0.4 | 4 | that front foot lands, the hind feet leave | 0° | 52° |
| 0.5 | 5 | the front leg is below the shoulder, the other one reaches | -8° | 46° |
| 0.6 | 6 | the other front foot lands | -10° | 42° |
| 0.7 | 7 | it carries, the hind legs hang and come forward | -12° | 44° |
| 0.8 | 8 | it leaves, the hind legs are below the belly | -10° | 49° |
| 0.9 | 9 | all four feet are together below the body: the only flight of a slow gallop | -6° | 54° |

What this says:

- The shoulders stay at one height. The rump goes up and down: about 0.3 m. The picture of a gallop is a rump that swings, not a body that jumps.
- The head stays level and nearly at one height. The neck takes all of the pitch.
- A front leg that carries is straight. A front leg in the air is folded: the hoof is at 0.3 m, below the elbow.
- The back is round when the feet come together, and long when the hind legs push.
- At a higher speed each foot is on the ground for a shorter part, and a second flight comes after the push of the hind legs.

These numbers are the tables in `games/slumberfell/models/deer_pose.blood` and the paths of the feet in `games/slumberfell/deer_move.blood`.

## The leap

A leap is the same stride with a longer flight after the push. The body lifts its front in the push (13° more), the front legs stay folded until the middle of the flight, and the hind legs trail.
Then the body tips over, and the front feet land one after the other. A leap of 0.7 m has 0.6 s in the air. Not each stride is a leap, and there is no rhythm that a person can count.

## The fright

The deer stands for 17 ticks (0.28 s). First the head goes up. Then, for 9 ticks, the hind legs load and the body turns to the way out. The first stride is a leap.

## The walk and the look up

- Left hind, left front, right hind, right front. One stride is about 1.0 s. The front hoof lifts about 8 to 11 cm and folds early.
- To look up, the neck moves first, then the nose: 1.5 s. A front foot that was ahead for the grass makes a small step back.

## The stop

A deer that stops does not wait with crossed legs. Below 1.6 m/s each foot goes to its place below the body with a step of 0.2 to 0.3 s. A foot that is more than 0.38 m from its place does not wait for the others.
At a walk the body turns with at most 2 rad/s, and in a run with at most 6 rad/s.

## The herd

Five does, `games/slumberfell/herd.blood`. Each one has its own size, its own time to eat and to look up, and its own distance at which it sees a person.

- The fright starts at the nearest doe: at 18 m from a person who runs, at 11 m from a person who walks. It goes through the herd with 0.9 ticks for each meter, and a part by chance. In one run the wave had 10, 28, 29, 34 and 39 ticks.
- They run across the picture, not straight away, so a person sees them from the side.
- They look for an open meadow. Trees make a place poorer, not impossible.
- They stop, stand, and look back for 2.5 to 7 s. Then they eat again.

## The coat

`cloth_look.blood` draws it from the place on the body, with no texture and no pipeline of its own. The back is dark. The belly, the throat and the inner side of the legs are pale. The shins are darker than the thighs. The stag and the does use the same code with their own colours.

## The price

GPU time of one frame on this Mac, alone with the lock, 382 x 580 at scale 2, quality 1, with and without the figures in the same build, two rounds in turns:

| Place | Without | With | Price |
| --- | --- | --- | --- |
| Five does about 22 m away | 1.76, 1.69 ms | 1.88, 1.82 ms | 0.12, 0.13 ms |
| Oda and Pell at the camp | 1.59, 1.46 ms | 1.64, 1.53 ms | 0.05, 0.07 ms |

The skin pass is about half of the price of the does, and most of the price of Oda and Pell. The processor had other work (load 25 to 39), so the times of the processor are not given.

## What is not verified

The price of the herd at less than 22 m, and on a phone. In some strides the thigh of the far back leg shows in front of the near one, as a small round shape on the belly. Its front is pale now, so it is hard to see from the camera of the game. From near it is still there.

The speed of the buck in the plate has no number, so the time of a stride comes from the clips. Nobody has compared the walk with a plate from the side.
