# Guide the player without words

Contents: the order of signs, one pull in each view, the parts for each job, late help, pictures of buttons, sound, less motion, the glance test, sources.

A word on the screen is the last sign, not the first. The patterns of a lesson (safe, then risky, then mixed) are in `skills/second-nature/guide.md`,
section "Teaching". This page is about the signs: how a person sees where to go, what is dangerous, what they can use, and what changed.
Examples: `games/slumberfell/pull.blood` (3D) and `games/heartstitch/teach.blood` with `games/heartstitch/hud.blood` (2D).

## The order of signs

Use the first sign that is enough. Go down only when the glance test fails.

1. **The place.** The only safe act in this room is the new act.
2. **The view.** The way out is the brightest or the clearest shape, and nothing near it has the same light.
3. **The thing answers.** It moves, lights and sounds when the hero comes near or strikes it: also when the answer is "no".
4. **Somebody shows it.** An animal, a seed or a shadow of the hero does the act in front of the person, again and again.
5. **The button.** A picture of the real button, after a wait.
6. **Words.** For a name, a person who speaks, and the settings.

## One pull in each view

- Give each view one clear pull. Two lights of equal strength are a question, not a sign.
- All helpers show the same way. When a level gets a new way, look at each light, animal and line that shows the old one. In Slumberfell a light and a stag led a player away from the well that they saw.
- Give one color to "this helps you" and use it for nothing else. In our two games it is gold. A danger is never gold.
- Red rays on a harmless thing are a danger to the eye. We tried them on the lilies of Slumberfell, and one reader called them the danger.
- Color alone is not a sign. Add a shape or a motion: some persons do not see the color, and a small screen in the sun has none.
- People look where they move. They do not look up without a motion there, so start the sign near the hero and let it go to the goal.
- Show the goal early, hide it, and show it nearer. In a wide view use a tall thin sign over the goal: it shows from the far side.
- A light that waits ahead of the hero says "go there", also at the edge of the picture. For a goal behind or beside the player (more than 60 degrees), let it fly past the hero the true way and out of the picture. In Slumberfell a new player followed a light at the edge for 45 s, straight away from the well behind them.
- A near and clear thing takes the player from a far goal. After they use it, turn the view to the goal again.
- When the player goes the other way, put something small there. A side way with nothing says "you made an error".
- A sign for the next goal goes away near the goal. From there the thing itself shows what to do.

## The parts for each job

| Say this | With this | Example |
| --- | --- | --- |
| Go there | A light flies from the hero along the way, then rests. `fx.ribbon` and `fx.sprite` | `World.show_way`, Slumberfell |
| The goal is there | A thread of light over it, wider with the distance. `fx.ribbon` | `World.show_thread`, Slumberfell |
| You can use this | A ring on the ground and a small motion, only when the hero is near | `World.answer`, Slumberfell |
| It wants this | The thing starts the change, and it stops half way | `World.show_wish`, Slumberfell: gold runs out of a dry well |
| This way is closed until later | It gives a different answer to a strike, with the mark of the thing that opens it | The scar, Heartstitch |
| Now you can do this | A shadow with the real rules of the hero does it, from the place of the hero | `Shade`, Heartstitch |
| This changed because of you | Show cause and effect in one view. Start the effect after the cause, at the cause | The lilies, Slumberfell |
| This gives health, and has a price | The bar that gets longer, a plus, a coin and the number | `camp`, Slumberfell |

A shadow that acts must use the real rules (the same `Runner`), or it teaches a jump that is not possible. Add a test for that.

Put the state of the signs in the World and draw them in the View. A sign is then the same in a recording, and its sound comes from a fact.

## Late help

Help that grows is better than help that is always there. Measure progress, not time alone: a person who looks at the view is not lost.

- Count the ticks since the hero came nearer to the goal. Start to help at 12 s and give full help at 35 s: in the test of the first two minutes, 25 s was too late.
- Count the falls at one place. Three falls give full help immediately.
- More help is the same sign, more often and stronger. It is not a second sign.
- Progress sets it back to the first strength. Do not show the count to the person.

These numbers are ours and no test with persons supports them. Make each one a knob (`docs/feel.md`).

## Pictures of buttons

The engine draws keys, gamepad buttons and a call on a touch button. Show the device that the person used last:
`w.pad = input.on_pad(w.pad)` and `w.mouse = input.on_mouse(w.mouse, [.KeyJ, .KeyK])` in each tick, and `w.glass` after a touch. The list has the keys that do
the work of the mouse buttons: only these end the mouse, because the other hand stays on the keys. `Help.mouse` is the text of the menu for a mouse.

```blood draw
let (time, show) = (w.t.to_f32() * nullblood.DT, 1.0f32)
// name, x, y, size, round, down (0 to 1), show
p.c.key("J", 200.0, 300.0, 16.0, false, nullblood.r2d.press_beat(time), show)          // a key: press it now and then
p.c.key("down", 240.0, 300.0, 16.0, false, nullblood.r2d.press_beat(time, true), show) // hold it
p.c.key("X", 280.0, 300.0, 16.0, true)                                             // a button of a gamepad
p.c.mouse(true, 320.0, 300.0, 16.0, nullblood.r2d.press_beat(time), show)              // the right button of a mouse. false: the left one
p.c.call(700.0, 300.0, 34.0, time)                                                 // a ring that beats around a touch button
```

- Wait before the picture: 2.5 s near a thing in Slumberfell. A person who knows the act does not see it.
- Take it away for ever after the person did the act one time.
- On the glass, mark the real button. Do not draw a second one in the middle of the screen.
- Put the mark of the act beside the key: an arrow up for a jump, a line for a dash. A letter alone says what to press, not why.
- Do not put a bar that fills beside a key: six of six readers said "hold it". A heart with a plus said "health" to three of three.

## Sound

- Put the sound at the place of the sign, so that the ears show the side: `docs/audio/README.md`.
- Give each kind of sign one sound, and keep it short and quiet: it comes again and again.
- Near the goal the sound can come more often. The light must then do it too.
- A phone is often silent. Each sound has a picture, and each picture that is important out of the view has a sound.

## Less motion

A person can ask for less motion (`skills/nullblood/references/save.md`). The sign must stay, only the motion goes:
a flight becomes a row of lights that comes and goes, a trail becomes points, and a beat becomes a constant light. Look at both.

## The glance test

It shows what a view says by itself. It does not replace a person who plays.

**First let a new player play.** Give a new agent only still pictures and the controls (`tools/session`: `do`, `look`), with no words about the game. It says where it goes and why.
It finds what we do not see: in Slumberfell a rock with no way up, and two lights that showed two ways. After a new way exists, look at each thing that shows the old one. `tools/sight` maps what a person sees along the ways of Slumberfell.

1. Write the key first: for each important view, one line with the right answer. Do not change it after the first answer.
2. Add a knob that hides all words. Take each view with the words off, as three pictures 0.75 s apart, because many signs are motions.
3. Use the same place and the same moment before and after your change. For "what changed", give two pictures with one view.
4. Ask at least three readers who know nothing of the game: where do you go, what is dangerous, what can you use, what changed. They have no
   context: a new agent in an empty folder, or a person.
5. Give the answers of both sets, mixed, to a scorer who does not know which set is which.
6. Report each line, also the lines that got worse. Repair the view, not the question.

## Sources

Read by us:

- [Level design basics, Unity](https://unity.com/blog/level-design-basics): the view of the way at the start, lines at a choice, a goal that shows, hides and comes nearer.
- [Blockmesh tips, 80 Level](https://80.lv/articles/blockmesh-tips-from-david-shaver/) and [Invisible intuition](https://www.slideshare.net/slideshow/dshaverinvisibleintuitiondirectorscutpptx/258716962): frames, openings that pull, and how to say "not here".
- [Six elements of visual guidance](https://gamedeveloper.com/design/6-elements-of-visual-guidance): a break in a pattern gets the eye.
- [Notes on the world of Breath of the Wild](https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399): large, middle and small shapes hide and show goals.
- [Inside: teaching through level design](https://www.gamedeveloper.com/design/inside-teaching-through-level-design): an animal shows the act.
- [Keys and doors in BioShock](https://gamedeveloper.com/design/a-key-tip-about-keys-and-doors-from-i-bioshock-s-i-lead-level-designer): the lock before the key, with cause and effect in one view.
- [Spatial sound in RoboRaid](https://learn.microsoft.com/windows/mixed-reality/case-study-using-spatial-sound-in-roboraid): the sound starts where the enemy comes in.
- [Xbox accessibility guideline 103](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103): each important signal needs a second sense.
- [Iwata asks: New Super Mario Bros. Wii](https://iwataasks.nintendo.com/interviews/wii/nsmb/0/5) and [Making Crash Bandicoot, part 6](https://all-things-andy-gavin.com/2011/02/07/making-crash-bandicoot-part-6/): help after many lost turns, and the player decides.
- [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
