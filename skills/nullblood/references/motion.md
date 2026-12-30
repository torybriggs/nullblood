# Motion

Contents: the loop, `tools/motion`, the stage of a game, find a reference, the form of a note, twelve things that make a motion look alive, keys in code, from one motion to the next, limits.

A motion from memory looks like a machine. A motion from a reference, compared picture by picture, looks like a person. So do not write a key before you have a note.

## The loop

1. **Find a reference** of a real body that does this motion. Look at it picture by picture.
2. **Write the note**: the phases as parts of the whole, and what each part of the body does in each phase.
3. **Make the keys** from the note: 4 to 8 poses with their times.
4. **Compare**: `tools/motion slumberfell.strike1 --ref clip.webm@1.20-1.85 --before`. Look at the picture.
5. **Name what is wrong** in words that you can change: "the hips start 2 ticks after the arm" and not "it looks stiff". Use the twelve things below.
6. **Repair the worst one**, and compare again. The fault is often in the time and in the cloth, not in the shape of a pose. Three to six rounds for a motion is normal. A round is less than a minute.
7. At the end look at the clip (`--slow`), and at the real figure (`--real`). Then look at it in the game with its camera: a motion that reads from the side can disappear from behind.

## `tools/motion`

```sh
tools/motion --list                                  # all motions of all games
tools/motion slumberfell.run                                # build, then one strip: .build/motion/slumberfell.run.png
tools/motion slumberfell.strike1 --built                    # no build: 1 s. It shows the last build of `tools/motion`, not of `tools/build`, and says so when a source is newer
tools/motion slumberfell.strike1 --before                   # rows of the last different result below: did it become better?
tools/motion slumberfell.strike1 --ref clip.webm@1.20-1.85  # the same moments of a clip above. A folder of pictures works too: with --shots and as many pictures, one for each tick
tools/motion slumberfell.strike1 --shots 0,3,5,6,7,8,10,14,20  # these ticks. Without it, a strike gets more pictures near its hit
tools/motion slumberfell.strike1 --slow                     # and a clip: one time at real speed, then at a quarter
tools/motion slumberfell.strike1 --real                     # and rows with the real figure from the GPU. After a change, do not add --built: it shows the old figure
tools/motion slumberfell.strike1 --real --ref FOLDER --pair # only the real person and the real figure: the picture for a person who decides
```

The game runs its real rules and its real pose code, so the strip shows what the player sees. How to read it:

| In the strip | It shows |
| --- | --- |
| Orange, blue | The right side, the left side |
| The path of a held thing, one dot for each tick | Far dots are fast. Near dots are slow. A corner in the line is a fault |
| An orange cell with HIT | The ticks in which the strike can hit |
| The red line and the red mark | The centre of the body, and the place on the ground below it |
| The black bar | The feet that carry. No bar: the body is in the air |
| The last cell | The paths of the hips, the head, the hands and the feet around the body |

The lines below it are facts, not opinions. A number can be right and the motion bad, but these are always faults:

- **Foot slip** above 2 cm in a contact: the foot slides on the ground.
- **REVERSED**: a knee bends to the wrong side of its hinge.
- **STRAIGHT** for many ticks: a leg or an arm like a stick. A leg is nearly straight for a moment only: when it pushes off.
- **A jump** of a joint that no hit explains: the pose changed without a way between. 10 cm in one tick is a lot for a foot, and a strike has 50 cm at the tip of a staff.
- **The speed of the tip** is not highest at the hit, or it is still high after it.
- **No foot on the floor** in most ticks while the body moves: a line with `!`. The slip is then 0 or small, because it counts only feet on the floor. The feet are too high, or the body glides.
- **Ticks in the air** while the body stands: the feet float. In a roll this number has no value: the back carries, and the tool knows only feet.

## The stage of a game

`games/<game>/motions.blood` has two functions. `motions` is the list. `motion` runs the rules on a flat floor and films each tick. Copy `games/slumberfell/motions.blood`.

```blood items
pub fn motions() -> Vec<nullblood.act.Take> {
    [
        nullblood.act.Take { name: "run", from: 60, ticks: 90, cycle: true }  // a cycle: the tool finds one round
        nullblood.act.Take { name: "wave", from: 0, ticks: 50 }
    ]
}

pub fn motion(name: str, mut film: nullblood.act.Film) {
    let man = nullblood.act.Actor.new(1, math.Vec3.ZERO)
    for t in 0u32..150 {
        let speed: f32 = if name == "run" { 5.0 } else { 0.0 }
        let at = math.Vec3.new(0.0, 0.0, speed * t.to_f32() * nullblood.DT)
        let _ = man.tick(nullblood.act.Motion { at, velocity: math.Vec3.new(0.0, 0.0, speed), grounded: true }) { _ => 0.0 }
        if name == "wave" && t == 0 { man.act(.Wave, 40) }
        man.film(t.to_f32() * nullblood.DT, mut film)
        // film.mark("hit") in the ticks of a hit. film.bone("sword", hand, tip, 0.02, 0.01) for a thing in the hand.
    }
}
```

`nullblood.act.Actor` has `film`. For your own body call `film.frame(at, front)`, then `film.bone` for each part with the radius at both ends, and `film.foot` for each sole.
The names are `hips chest neck head nose` and `arm fore hand thigh shin boot` with `.l` or `.r`. Points are in metres, y is up, and the floor is at y = 0.
A 2D figure has z = 0 everywhere, and then there is no front row. If it draws 12 pictures a second, film one picture for 5 ticks: the strip must show what the player sees.
For `--real`, add `pub struct Real` with `Real.open(mut scene, name)` and `Real.show(mut real, mut scene, tick)`.

## Find a reference

- Use free footage of real people only: Wikimedia Commons, archive.org, the plates of Muybridge (*Animal Locomotion*, 1887, public domain). Read the license on the page of each file.
- Do not download from YouTube. Do not use the pictures or the motions of another game.
- The footage and its pictures stay in `.build/` or in your scratch folder. Only the note goes into the repository: numbers and words, with the link and the license.
- Best is a view from the side, a camera that stands, the full body, and 25 pictures a second or more. A strike takes 0.2 s: at 25 pictures a second that is 5 pictures. Slow motion is better, but then find the real speed.
- `ffmpeg -ss 1.2 -to 1.9 -i clip.webm -vf fps=25,scale=320:-2,tile=8x3 sheet.png` shows a part of a clip as one picture. Look at it, find the first and the last moment, and give these seconds to `--ref`.
- A plate of Muybridge: search Commons for `rbm-QP301M8-1887` and a word such as `running` or `striking`. Cut it into one file for each picture, in order (`ffmpeg -i plate.jpg -vf crop=W:H:X:Y 01.jpg`), and give the folder to `--ref`.
- A cycle starts when the left foot lands. Start the folder at a landing too, with one full round: both steps. If the plate has one step, put its pictures in twice.
- The figure must look to the right. `--flip` turns a reference that looks to the left.
- Read numbers and not only shapes: for each picture the height of the hips, each foot from the hips, the lean of the chest, and the bend of each joint. A grid helps: add `drawgrid=w=60:h=60`. These numbers are your first keys.

## The form of a note

Put it in `docs/motions.md`, one part for each motion. The run there is an example.

```text
## Strike with a staff, from the right
Best source: `name` 12.40-13.10 s (side view, 25 pictures a second). Also `other` 3.1-3.9 s (front).
The whole is 0.70 s. The hit is at 0.38.
- 0.00-0.25 wind-up: the weight goes to the back foot, the hips turn away 30 degrees, then the chest 50. The staff comes last.
- 0.25-0.38 strike: the front foot lands FIRST, then the hips turn, then the chest, then the arms. The elbow opens at the end.
- 0.38-0.50 follow-through: the staff goes on 60 degrees past the target. The chest stops, the head has not moved from the target.
- 0.50-1.00 back: the hips come up, the staff swings low, the back foot closes.
- Never still: the head goes down 4 cm in the strike. The free hand goes back when the right one goes out.
Sources: link, author, license.
```

Write the ORDER of the parts and the time between them. That is what a memory of a motion does not have. Write angles and centimetres, not "a little".

## Twelve things that make a motion look alive

| | Look for this in the strip | It is wrong when |
| --- | --- | --- |
| 1. **Weight** | The hips go down when a foot lands and up when it pushes. The red mark is above the foot that carries | The hips move on a straight line, or the body stands far from its foot |
| 2. **Anticipation** | A smaller motion the other way before the large one: down before a jump, back before a strike | The first picture already goes to the goal |
| 3. **Order** | The hips lead, then the chest, the arm, the hand and the tip, 1 to 3 ticks apart | All parts start in one picture and stop in one picture |
| 4. **Overlap** | Hair, a cloak or a free arm arrives after the body and swings past | The cloth stops with the body |
| 5. **Follow-through** | After the hit the staff goes on, and then the body takes it back | The motion ends at the hit |
| 6. **Arcs** | The dots of a hand and of a tip make a round line | The line has corners or is straight |
| 7. **Spacing** | Near dots at the start, far dots at the hit | The dots are all equally far |
| 8. **A hold** | One pose of the wind-up and one after the hit are there long enough to read: 3 to 6 ticks, still with a small drift | Each pose is equally long, or a hold is frozen |
| 9. **Contrast in time** | A slow wind-up, a fast strike, a slow way back | Three equal parts |
| 10. **The other side** | The free arm and the other hip work against the strike or the leg | One arm moves on a body that stands still |
| 11. **The look** | The eyes and the head go to the goal first, and stay there while the chest turns | The head is fixed to the chest |
| 12. **A clear shape** | As a black shape, the most important pose still says what it is | The arm and the staff are in front of the chest |

For a game there is a thirteenth: the answer to the button is in the first 2 or 3 ticks. Make the wind-up short and strong, and put the time in the way back, where the player can cancel it.

## Keys in code

`nullblood.feel.blend` gives the time of a motion that is made of key poses. The figure owns the poses.

```blood items
struct Pose { hips: math.Vec3 = math.Vec3.ZERO, twist: f32 = 0.0, hand: math.Vec3 = math.Vec3.ZERO }
fn Pose.add(mut p: Pose, key: Pose, weight: f32) {
    p.hips = p.hips.add(key.hips.scale(weight))
    p.twist += key.twist * weight
    p.hand = p.hand.add(key.hand.scale(weight))
}

struct Key { beat: nullblood.feel.Beat, pose: Pose }
const STRIKE: [Key; 4] = [
    Key { beat: nullblood.feel.Beat { at: 0.0 }, pose: Pose {} }
    Key { beat: nullblood.feel.Beat { at: 0.30, way: .Stop }, pose: Pose { twist: -0.9, hand: math.Vec3 { x: -0.5, y: 1.4, z: -0.2 } } }
    Key { beat: nullblood.feel.Beat { at: 0.42, way: .Hit }, pose: Pose { twist: 0.6, hand: math.Vec3 { x: 0.1, y: 1.1, z: 0.6 } } }
    Key { beat: nullblood.feel.Beat { at: 1.0 }, pose: Pose {} }
]

fn pose_at(t: f32) -> Pose {
    let sum = Pose {}
    let blend = nullblood.feel.blend(STRIKE.len, t, false) { i => STRIKE[i].beat }
    for i in 0..4 { sum.add(STRIKE[blend.key[i]].pose, blend.weight[i]) }
    sum
}
```

- `.Flow` goes through a key and the speed does not jump. `.Stop` rests there. `.Hit` arrives fast and stops hard. `.Hold` stays until the next key, as a drawing in a sprite.
- **Order and overlap**: call `blend` again with a smaller time for a later part: `t` for the hips, `t - 0.03` for the chest, `t - 0.06` for the hand.
- **A cycle**: `loops` is true, and `t` is the distance on the ground divided by the length of two steps. Then the feet do not slide. Do not write the first key again at 1.
- **Walk to run**: add the walk with weight `1 - k` and the run with weight `k` into one sum, with one phase for both.

## From one motion to the next

A player never sees one motion alone. Each motion can be good, and the fight still looks like a list of moves: the fault is between them. Measure it, because the eye sees only that something is wrong.

**1. One take with all changes.** Give the rules a list of buttons, and film the whole of it as the take `flow`. A list for a fight: run, stop, run, strike, strike, roll, strike, run, roll, jump, land and strike. Press the button at the worst moment too: a foot in the air, the end of a strike, the tick of a landing. `FLOW` in `games/slumberfell/motions.blood` is such a list.

**2. Mark it.** The tool looks for these words:

```blood items
/// In `motion`, after the figure of the tick. `act` is the word for what the body does now, and `last` for the tick before.
fn mark_change(mut film: nullblood.act.Film, pressed: bool, act: str, last: str) {
    if pressed { film.mark("press") }
    if act != last { film.mark("to $act") }
}
```

**3. Read the line of each change.** `tools/motion <game>.flow` prints:

```text
tick 122 to strike 1, 0 ticks after the button: staff 18.4 cm (+3), hand.l 15.2 cm (+3)
```

The number is the largest change of speed of the part in one tick, from one tick before the change to three ticks after it. `(+3)` is the tick in which it occurs. A part that goes on as before has 0, however fast it is. Below 6 cm the line says `smooth`.
Do not run `tools/check` at the same time: both write to `web/`.

**4. Compare with these limits.** They come from Slumberfell: a body of 1.8 m, 60 ticks a second. In its film, 36 to 70 cm looked like a jump, and less than 26 cm did not.

| Part | Good | A fault |
| --- | --- | --- |
| Hand, head, foot | Below 26 cm. Most are 10 to 20 | Above 26 cm |
| A foot that lands | Up to 31 cm: the ground stops it | The same number with no ground below it |
| Hips | What the rules do to the speed of the body: a roll starts with 18 cm | More than the rules do |
| Tip of a long staff | Up to 50 cm in a turn of the body | A jump while the hands are calm |
| Knee, elbow | They follow the hand and the foot. Look at the picture | It goes to the other side of the joint |
| Foot on the ground | Slip below 2 cm | It slides at the start of the new motion. A slip of 20 cm in 2 ticks is a foot that swings too low |
| The answer to the button | A part is 8 cm from its old way after 3 ticks | The new motion is smooth and late |

The last row is as important as the first one. A slow fade makes each number small, and the game feels like mud. So fade fast, and start from the speed that the body has.

**5. Change the motion.** The new motion starts at once, in its own time. Only the difference to the old pose fades out, and it starts with the old speed:

```blood items
struct Body { act: u32 = 0, since: f32 = 9.0, shown: Pose = Pose {}, before: Pose = Pose {}, hips: nullblood.feel.Rest = nullblood.feel.Rest {}, hand: nullblood.feel.Rest = nullblood.feel.Rest {} }

/// One tick of the picture. `goal` is the pose of the motion `act` in this tick.
fn Body.step(mut b: Body, act: u32, goal: Pose, long: f32) {
    if act != b.act {
        b.hips = nullblood.feel.Rest.new(b.shown.hips, b.before.hips, goal.hips, nullblood.DT)
        b.hand = nullblood.feel.Rest.new(b.shown.hand, b.before.hand, goal.hand, nullblood.DT)
        b.act = act
        b.since = 0.0
    }
    b.since += nullblood.DT
    let pose = goal
    pose.hips = goal.hips.add(b.hips.at(b.since, long))
    pose.hand = goal.hand.add(b.hand.at(b.since, long))
    b.before = b.shown
    b.shown = pose
}
```

`long` in Slumberfell, in seconds: to a strike 0.11, to a jump 0.13, to a roll or a hurt 0.15, to a stop 0.17, to a run 0.30, from one knee to a run 0.24, to a guard 0.46. The act that the player asked for is the fast one.
The same strike again is a new act too: compare also the tick of the act, not only its name.

**6. When a number is still high**, find the cause. A longer fade is almost never the repair.

- **A spring fades the old pose.** Its largest step is the first one. Use `Rest`.
- **A foot in the air gets a new goal.** Start its new way with the speed that it has.
- **A foot stands on its toe, and the new motion puts it flat.** Keep the toes in place and lower the heel.
- **The rules brake and then push.** Print the speed of the body. A strike out of a run keeps the run, and the foot in front lands below the body.
- **A fade in a fade is not smooth.** The second hand follows the grip of a staff: fade that hand, not the grip.
- **The rules turn the body in one tick.** The picture goes after it in some ticks.
- **The first key of the new motion is far away.** Give it a key that starts from the old one: a strike out of a roll starts low, on one knee.
- **The whole body turns.** A hand far from the hips travels far. Tuck the chin and bend the arms before the fast part of the turn, and the same turn moves them less.

**7. Keep it.** Two tests, so that the next change of a motion does not bring the jump back:

```blood items
/// How much the speed of a point changes in one tick.
fn jerk(older: math.Vec3, old: math.Vec3, now: math.Vec3) -> f32 { older.add(now).sub(old.scale(2.0)).length() }
fn run_pose(time: f32) -> Pose { Pose { hand: math.Vec3.new(0.25, 1.1, 0.30 * (time * 14.0).sin()) } }

test "a strike out of a run has no jump, and three ticks show the button" {
    // The button at each moment of the step.
    for press in 30u32..57 {
        let (body, runs) = (Body {}, Body {})
        let (old, older) = (math.Vec3.ZERO, math.Vec3.ZERO)
        for t in 0u32..70 {
            let time = t.to_f32() * nullblood.DT
            runs.step(0, run_pose(time), 0.3)
            if t < press { body.step(0, run_pose(time), 0.3) } else { body.step(1, pose_at((t - press).to_f32() * nullblood.DT / 0.7), 0.11) }
            let now = body.shown.hand
            if t >= press && t < press + 4 { assert jerk(older, old, now) < 0.26 }
            if t == press + 2 { assert now.distance(runs.shown.hand) > 0.08 }
            older = old
            old = now
        }
    }
}
```

In a game the test runs the rules and the real pose code, as `games/slumberfell/flow_tests.blood` does. At the end look at the clip at real speed: the numbers find a jump, and not a dull motion.

## Limits

- The tool shows a flat floor. Look at a slope, a stair and a turn in the game.
- The stop of the time at a hit belongs to the world, so the strip does not have it.
- The numbers do not know what is beautiful. Look at the picture each time.
