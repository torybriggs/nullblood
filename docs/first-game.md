# Your first game

This is Pulse. A ring closes in on a disc, and you tap at the moment they meet. Catch five in a row and you win. Miss one and you're back to zero.

![Pulse, two rings in: a gold ring closes in on an orange disc](first-game/pulse.webp)

On this page you make it yourself. You start from a small game that already works and change about 30 lines. It's fine if you've never made a game, and you don't need to know Blood, the language it's written in. Everything you have to type is here. If you've seen Rust or Swift, it'll look familiar.

## What you need

- A Mac with Apple silicon, or Linux. The tools don't run on Windows.
- [Node](https://nodejs.org) 24 or later. On a Mac, [Homebrew](https://brew.sh) too.
- Chrome, or Safari 26. The tests at the end of this page need Chrome.
- About 2.5 GB of disk space, most of it for the compiler.
- Git and a text editor. On a Mac, Git comes with Homebrew.

## Get the engine running

Open a terminal and paste these three lines. On a Mac that's the app called Terminal.

```sh
git clone https://github.com/torybriggs/nullblood.git && cd nullblood
tools/setup
tools/start gilt
```

The first line downloads the engine. `tools/setup` tells you what's missing, then installs it, and it never uses sudo. On Linux it may stop and give you a command to run yourself. Run that, then `tools/setup` again.

The last line builds Gilt, one of the games that come with the engine, and opens it in your browser. If you can roll around in it, everything works. Go back to the terminal and press Ctrl+C to stop it. Stay in that folder, because every command on this page runs from there.

## Copy the starter

```sh
tools/new pulse
tools/start pulse
```

The first line makes a folder, `games/pulse`, with a tiny game in it. The second one opens that game in your browser. Tap, click or press Space, and the disc flips to the other side. After five flips it's over. As a game it's hopeless, but it already has a title, a score, an end screen, sound and a pause menu. You'll keep all of those.

![An orange disc to the right of the middle, with the score above it](first-game/starter.webp)

That's the starter after one tap.

Leave it running, and open the folder `games/pulse` in your editor. Two files matter for now:

- `world.blood` has the rules. They run 60 times a second, and each time is called a step.
- `view.blood` draws the picture and plays the sounds. It can read what's in the world but can't change it. If you try, the game won't build.

Try something small first. Find this line in `view.blood`:

```blood
p.c.circle(p.side.x, 0.0, 40.0, nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0xffaa40)))
```

`ffaa40` is the color, written the way web pages write it. Change it to `40aaff` and save. The browser picks up the change and carries on from the same moment, now with a blue disc. If you make a typo, the error shows up on the page and goes away once you've fixed it.

## Write the rule

Now for the real game, in `world.blood`. In the blocks below, take out the lines that start with a minus and put in the ones that start with a plus. Leave out the plus and minus signs themselves. The other lines are already in the file, and they show you the place. On the docs site, the Copy button gives you the finished lines. Select the matching lines in your file first, so you paste over them and not below them.

There are three changes to make here. You won't see them in the browser yet, because they only change the rules.

First, the sizes. The disc has a radius of 40, and each ring starts at 160. These are the game's own units, not pixels.

```diff games/pulse/world.blood
 /// Ticks before a press can start the next round.
 const REST: u32 = 30
+pub const DISC: f32 = 40.0
+const FAR: f32 = 160.0
```

Next, the game has to remember how big the ring is. Anything it needs to know in the next step goes in `World`, so that's where `ring` goes. The ring also gets a speed, which goes up with every point:

```diff games/pulse/world.blood
-/// The rules and all that can change the next tick. Tap or press Space to flip the disc. Five flips win.
+/// The rules and all that can change the next tick. Tap when the ring meets the disc. Five in a row wins.
 @derive(std.Json)
-pub struct World { seed: u32, t: u32 = 0, score: u32 = 0, scored_at: u32 = 0, ended: u32 = 0 }
+pub struct World { seed: u32, t: u32 = 0, score: u32 = 0, scored_at: u32 = 0, ended: u32 = 0, ring: f32 = FAR }
+
+/// How much the ring shrinks in one second.
+pub fn World.speed(w: World) -> f32 { 90.0 + 25.0 * w.score.to_f32() }
```

Last, the rule itself. It goes inside `tick`, the function that runs one step:

```diff games/pulse/world.blood
         if w.score >= GOAL {
             w.ended += 1
             if w.ended >= REST && press { w.again() }
-        } else if press {
+            return
+        }
+        w.ring -= w.speed() * nullblood.DT
+        if press && std.f32.abs(w.ring - DISC) < 12.0 {
             w.score += 1
             w.scored_at = w.t
+            w.ring = FAR
+        } else if press || w.ring < 20.0 {
+            w.score = 0
+            w.ring = FAR
         }
```

`nullblood.DT` is how long a step lasts, a sixtieth of a second. So in every step the ring shrinks a little. If you tap while it's within 12 of the disc's edge, you score. If you tap at any other time, or let the ring shrink too far, the score goes back to zero.

That 12 decides how forgiving the game is. Remember where it is, because you'll want to play with it later.

## Draw it

Save, and the browser still shows the old disc, with no ring. The new rules are running, but nothing draws them yet. That's the job of `view.blood`. The first four changes there only work together, so ignore any errors until the ring is in.

The starter moves its disc with a spring: a number that chases a target, shoots past it and settles. You can use the same spring to make the disc swell for a moment when you score. Here are the first three changes, in the order they come in the file:

```diff games/pulse/view.blood
-pub struct Picture { c: nullblood.r2d.Canvas, side: nullblood.feel.Spring1, drawn: f32 = 0.0 }
+pub struct Picture { c: nullblood.r2d.Canvas, pop: nullblood.feel.Spring1, drawn: f32 = 0.0 }
```

```diff games/pulse/view.blood
-        Picture { c: nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64)), side: nullblood.feel.Spring1 { x: -60.0, to: -60.0 } }
+        Picture { c: nullblood.r2d.Canvas.open(mut g, nullblood.r2d.Atlas.new(64)), pop: nullblood.feel.Spring1 {} }
```

```diff games/pulse/view.blood
-        p.side.to = if w.score % 2 == 0 { -60.0 } else { 60.0 }
-        p.side.step(nullblood.feel.BOUNCY, std.num.clamp(seconds - p.drawn, 0.0, 0.1))
+        p.pop.to = if w.score > 0 && w.t - w.scored_at < 6 { 16.0 } else { 0.0 }
+        p.pop.step(nullblood.feel.BOUNCY, std.num.clamp(seconds - p.drawn, 0.0, 0.1))
```

For six steps after a point, the target is 16. Then it's 0 again, and the disc wobbles back to its normal size.

Now put the disc in the middle and draw the ring around it. This block has the original orange, so if you'd rather have your own color, put it in again:

```diff games/pulse/view.blood
-        p.c.circle(p.side.x, 0.0, 45.0, nullblood.r2d.Style { fill: light, soft: 90.0, blend: .Add })
-        p.c.circle(p.side.x, 0.0, 40.0, nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0xffaa40)))
+        let disc = DISC + p.pop.x
+        p.c.circle(0.0, 0.0, disc + 5.0, nullblood.r2d.Style { fill: light, soft: 90.0, blend: .Add })
+        p.c.circle(0.0, 0.0, disc, nullblood.r2d.Style.of(nullblood.r2d.Color.hex(0xffaa40)))
+        if w.ended == 0 {
+            let ring = w.ring - alpha * w.speed() * nullblood.DT
+            p.c.ring(0.0, 0.0, ring, 5.0, nullblood.r2d.Style.of(nullblood.r2d.GOLD))
+        }
```

Some screens draw more than 60 times a second. `alpha` says how far along you are between two steps, and with it the ring moves smoothly on those screens too.

Save, and you can play it. Only the words are wrong: the title still tells people to flip. That's one line for the title, one for the end screen and one for the pause menu:

```diff games/pulse/view.blood
-            p.c.hint("TAP TO FLIP", seconds, 1.0)
+            p.c.hint("TAP WHEN THE RING LANDS", seconds, 1.0)
```

```diff games/pulse/view.blood
-            let card = nullblood.r2d.Result { name: "FIVE FLIPS", medal: .Gold, value: nullblood.r2d.points(w.score) }
+            let card = nullblood.r2d.Result { name: "FIVE IN A ROW", medal: .Gold, value: nullblood.r2d.points(w.score) }
```

```diff games/pulse/view.blood
-priv fn how() -> nullblood.ui.Help { nullblood.ui.Help { goal: "Flip the disc five times.", touch: "Tap to flip.", keys: "Space or a click: flip." } }
+priv fn how() -> nullblood.ui.Help { nullblood.ui.Help { goal: "Catch five rings in a row.", touch: "Tap when the ring meets the disc.", keys: "Space or a click, on time." } }
```

Save and play. That's Pulse. When you miss, the title comes back, because the starter shows it whenever the score is zero. The sound was there from the start too: a note for every point, each one higher than the last.

## Let a bot win it

The starter comes with a test in which a bot plays the game. Leave the game running, open a second terminal, go to the `nullblood` folder there, and run:

```sh
tools/test pulse
```

It fails, and it should: the bot still taps to a fixed beat, which was enough to win the old game. The test prints a lot, but you only need the end. In `world_tests.blood`, make the bot watch the ring instead:

```diff games/pulse/world_tests.blood
-    fn input(mut _bot: Self, _w: World, tick: u32, mut controls: nullblood.Input) { controls.key(.Space, tick % 20 < 4) }
+    fn input(mut _bot: Self, w: World, _tick: u32, mut controls: nullblood.Input) { controls.key(.Space, w.ring < DISC + 2.0) }
```

The folder `games/pulse/plays` also has two recordings of the old game, and the test plays those as well. Delete one, record the new bot over the other, and add a line that says how the run has to end:

```sh
rm games/pulse/plays/again.play
tools/bot pulse 'Pilot {}' --out games/pulse/plays/win.play
echo 'expect score == 5' >> games/pulse/plays/win.play
tools/test pulse
```

This time the last line says `OK`. To see what the bot did, turn its run into a picture:

```sh
tools/play pulse --device phone --script games/pulse/plays/win.play --shots 40,100,190,240 --sheet .build/pulse.png
```

![Four moments of the run on a phone: the title, one point, two points, four points](first-game/run.webp)

It's saved as `.build/pulse.png`. The numbers after `--shots` are the steps you want to see.

The same taps always give the same run, step for step. If a later change breaks the game, this test will tell you, and you can go to the exact step where it went wrong.

## Make it yours

Change some numbers in `world.blood` and see what happens. 12 is how forgiving it is, 90 is how fast the first ring shrinks, and 25 is how much faster each new one gets. `GOAL` is how many points you need.

The recording was made with the old numbers, so record it again afterwards with the `tools/bot` and `echo` lines from above. If you change `GOAL`, change the 5 in the `echo` line and the words on the end screen and in the pause menu too.

The bot has its limits too. If you change the 12 to a 3, for example, it taps too late: `tools/bot` says `NOT DONE`, and the test fails. To fix that, change the 2.0 in `world_tests.blood` to 3.5, so it taps a little earlier. Then record the run again.

Or ask for something bigger. If you use a coding agent, open the `nullblood` folder in it and paste this:

```text
Use the nullblood skill. In games/pulse, add a best score that's still there
when I come back, and make the disc crack a little on every miss.
```

Your agent works from the same guides that are on this site.

## Keep it

So far your game is only a folder inside our repository. [Keep your own game](own-game.md) shows how to save it in a repository of your own, private if you like, and how to get a newer engine later.
