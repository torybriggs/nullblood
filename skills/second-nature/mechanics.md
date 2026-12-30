# Mechanics: rules that make interesting choices

`guide.md` tells how a game feels in the hand. This page tells what the player decides. Read this page first, when you plan the rules of a game or when
a game feels good but nobody wants a second round. Then read the guide for the feel.

The idea of these 20 comes from "Game Mechanics That Make Games Fun" by @gognaa (https://x.com/gognaa/status/2137959034422776174).
The words, the choices and the parts of Nullblood are ours, and some start values come from there. "Guide:" names a pattern in `guide.md` that has the rest: read it there.

## Choose

Take one core mechanic and one or two that support it. Twenty in one game is a fault: each one more makes the others weaker, and the player must learn it.

1. Write the feeling in one sentence. Find its line in the table.
2. Write the decision of the core in one sentence: "Do I ... now, or do I ...?" If the answer is always the same, it is not a decision. Change the rule.
3. Add a support only if it makes that decision harder or clearer. Write the reason beside it. Write also what you left out.
4. Try it with grey shapes. For a core with a bet (1, 2, 3, 10), write two bots (`skills/nullblood/references/test-and-debug.md`, "Bots"), a careful one and a brave
   one, on 20 seeds. The brave one must get more on its good runs and fail more often. If one bot is better on all seeds, the choice is probably false.

| The game wants | Core | Support | Leave out |
| --- | --- | --- | --- |
| Greed and nerves | 2 Bank or go on | 10 Closing space, 1 Brave way | 13 Comeback |
| Flow and speed | 4 Combo | 5 Perfect moment, 16 Ghost | 7 One of three: it stops the hands |
| One perfect act | 5 Perfect moment | 4 Combo, 16 Ghost | 17 Rare reward: luck hides the skill |
| A clever plan | 9 Counters, or 20 Rules that meet | 3 One store, two uses | 5 Perfect moment |
| "This run is mine" | 7 One of three | 8 Pairs, 17 Rare reward | 16 Ghost: each run is different |
| To be hunted | 10 Closing space | 12 Short power, 11 Peak and rest | 18 Hidden short way |
| To explore | 19 Tool that opens the world | 18 Hidden short way | 10 Closing space |
| To beat a friend | 9 Counters | 13 Comeback, 10 Closing space | 17 Rare reward |
| Calm | None of these: one good verb and a place. In Lamplighter nothing can fail | 11 Peak and rest | 4 Combo, 10 Closing space |

**Three are manners, not mechanics:** 6 Clear warning, 14 True distance and 15 Fast retry. A game with danger and an end needs them. They do not count as a support.

**They help each other:** a clear warning is the sign for the perfect moment. The rest after a peak is the time to choose one of three. Pairs need a choice first.
A ghost shows that a short way exists. A brave way can fill the one store.

**They fight:** a combo timer says "hurry" and an open bank says "think": use one, or let the end of the combo be the bank. A ghost needs the same course each time.
Luck and help from a comeback make a best score worth less. A closing space punishes a player who looks around.

**The aim is a player who wants another round, not a player who cannot stop.** Never sell chance for money: that is gambling. Never show a false "so close". Give each run an end where it is easy to stop.

## Bets
### 1. The brave way
Decides: the slow safe way, or the fast way with danger and more reward. Guide: Risk pays, Optional harder path.
New here: both ways are in view before the player must choose, and the reward stands in the danger, not after it. Start with 3 times the reward.
Mistake: with too much reward, the safe way has no use. The two bots above show it.
Gilt: the lamps are at the edges of the path, and each one makes the drop hotter and faster.

### 2. Bank or go on
Decides: keep what I have, or risk all of it for one more step.
Build: a loose sum grows with each success, and faster each time. One act makes it safe. A fault takes all of it. Show the loose sum near the hero.
Start with: a sum that grows 1.5 times for each step, and a risk that grows too: 1 in 10, then 1 in 5, then 1 in 3. To go on is fair while the chance of success × 1.5
is more than 1, so here up to 1 in 3. With an equal risk at each step, one answer is always right. Guide, for a softer loss: Loss you can win back.
Mistake: the bank costs nothing, or the game does it for the player. Give it a price: a place, a second, a stop.
Nullblood: two `u32` in `World`, and `nullblood.feel.RollUp` when the sum moves. Heartstitch: loose gold falls with the hero. A rest at a knot sews it in, but then the foes stand up again.

### 3. One store, two uses
Decides: stay alive, or win sooner, from the same store. Guide: Choices with a cost.
Build: the store fills from good play, never from a wait: else the best play is to hide. Show the price before the act.
Start with: room for two uses, and two or three good acts to pay for one. A player has enough for both only rarely.
Mistake: one use is always right. In the runs of the bots, each use must take a third or more of all that they spend.
Heartstitch: 10 gold gives a bead of life back, or the same gold grows the hero for ever at a knot.

## Skill of the hand
### 4. Combo
Decides: the near easy target now, or the better one before the time ends.
Build: each success adds a step and fills a timer. At zero the steps are gone. The same act two times adds no step and no time.
Start with: 120 ticks, and 4 times at most. Mistake: one easy act keeps it alive for ever. Guide: Rising pitch for streaks.
Nullblood: `nullblood.feel.Timer`: `start(120)` on a success, and `tick` only while `w.clock.world.steps`, so a hit stop takes no time from the player.
Knell counts hits in a row and has no timer: 8 hits raise the factor, up to 4. Gilt has a second store beside its chain: a lamp adds heat, heat is speed, and a slow drop loses it.

### 5. The perfect moment
Decides: act now and be safe, or wait for the exact tick. Guide: Simple to do, hard to do perfectly. It has the windows.
New here: let the exact act do a different thing, not only a larger number. Start with 3 times the effect if it is a number.
Mistake: no sign to time it on. The sign must be seen and heard, because a phone is often silent.
Nullblood: compare ticks in `World`, with the window in `fn knobs`. The flash and the sound come from an event.
Knell: 2 ticks early or late sends a lance that clears the stars behind. Spire: the slab keeps its full size. Slumberfell: a step in the last 14 ticks before a blow slows time and gives breath back.

### 6. The clear warning (manners)
Decides: which answer fits this sign, and is there time for one more hit? Guide: Readable telegraphs, No attacks from off screen.
New here: the third part, the opening. After the attack the enemy is open for two hits of the player: one is safe, the second is brave.
Mistake: two attacks with the same start before the player knows both.
Nullblood: an enum for the state and a tick count, as in Heartstitch: `Walk`, `Ready` for 38 ticks, `Rush`, then `Stun` or `Rest`.

## Building a run
### 7. One of three
Decides: which of three good things fits the run that I have. Guide: Choices with a cost, Powers that change what you do.
New here: the world waits while the player thinks. Offer it in a rest, after each wave. Ignore a press for the first 20 ticks: the last tap of the fight must not choose.
Mistake: one of them is right in each run, or all three only change a number.
Nullblood: a phase in `World`, not the pause of the engine: the pick must be in a recording. For each offer, a new `nullblood.feel.Bag.new(n)` with
3 to 64 things, and three `draw` calls: they are all different. Keep one `nullblood.feel.Rand.stream` for all offers, so one more enemy does not change them.

### 8. Pairs that explode
Decides: the best thing now, or the thing that fits what I have.
Build: each upgrade has one or two tags (cold, loud, gold). A third of them ask for a tag. Most pairs add, and a few multiply.
Start with: 12 upgrades, 4 tags, and 3 pairs that are far too strong.
Mistake: all pairs are equal, so no find is a surprise. Repair only a pair that wins with no more play.
Nullblood: tags are bits of a `u32`, and one function gives the effect of the full set. A test in a loop looks at all pairs: which do nothing, and which have no end?

### 9. Counters
Decides: which of my tools for this enemy, and what do I change when two types come together? Guide: Enemies that ask different questions.
New here: a circle of three. Each of three types wins against one and loses to one, so no tool is best. The shape says it, not only the color.
Start with: the right tool is twice as fast. The wrong tool still works. Mistake: the tool decides all, and the hand decides nothing.

### 10. The closing space
Decides: go now, or take one more thing before the edge comes.
Build: a wide start, then steps to a small end. Show the next edge before it moves. The edge hurts, and it hurts more each time.
Start with: 5 steps. The warning is the time from the worst place to safety, and 60 ticks more.
Mistake: most runs end at the edge itself. It is there to bring the player to the danger. Count the causes of the end over 20 seeds.
Aurochs: after 700 m the night is never more than 120 m behind, and each detour for a herd costs a part of that. Spire: the errors of the player make the next slab smaller.

## The curve of a run
### 11. Peak and rest
Decides: how to use the rest: heal, choose, look, or start the next peak early. Guide: Tension and release.
New here: values for a short game. For a run of 90 s: three times 20 s up and 5 s down, then 15 s to the highest peak. Let the player end the rest: it is then a choice.
Mistake: the rest is only a wait.
Nullblood: one number for the pressure in `World`. The enemies, the light and `Audio.intensity` read it. Knell rests 48 ticks between verses.

### 12. Short power
Decides: use it now, or keep it for a worse moment. Guide: Moments of excess power.
New here: let the player hold it, and turn the roles: the hunters run away. One in a run of 90 s. Warn in the last 180 ticks.
Mistake: it comes before the player felt the danger. Nullblood: `left` of a `nullblood.feel.Timer` gives the time and the warning.

### 13. Comeback
Decides: a large risk when I am behind, or a small one when I lead. Guide: Rubber banding with taste. For one player: Adaptive pressure.
New here: the help is a thing that the player sees and must use well. It never adds to the score itself, and it gets smaller as the gap does.
Mistake: hidden help. The leader feels it as a fault of the game. Nullblood: calculate it in `step` of `nullblood.duel.Duel`, from `World` only, so both devices agree.
Claim has a softer form, a prize for both: the idol rises at about the same distance from the two players, so the one who is behind can also win its flood.

## One more round
These four are about the next round. `loops.md` has what a player earns, spends and keeps from one round or day to the next.

### 14. The true distance (manners)
Decides: one more run, or stop here?
Build: on the end card one line with three marks: this run, the best run, the goal. The retry is below it.
Use the farthest point of the run: the way, the damage to the boss, the verse. Mistake: a false "almost". The result that you show is the result in `World`. If the player was at 40 %, show 40 % and the mark of their best.
Nullblood: `nullblood.keep_most` for the best (a `u32`, so keep a part of the way in thousandths), `nullblood.r2d.Result` for the card with `note` for the distance. You draw the line yourself.

### 15. Fast retry (manners)
Decides: the same course again to learn it, or a new one. Guide: Instant retry, Say why you failed.
New here: the same seed for a game about skill, a new seed for a game about variety. Ignore a press for 40 ticks at most, as Kite does: the last tap of the run must not skip the card. Then take each press.
Mistake: the lesson starts again. Kite keeps `learned` in the next run. Nullblood: write `again` of `nullblood.Sim`: a new `World` with `best` in it. Call it also from the end card.

### 16. The ghost
Decides: follow my best line, or try a new one here. Guide: See yourself improve.
New here: the ghost is the best run of this player on this course. It has no contact with them. Show the difference in time at marks, not in each tick.
Mistake: the only ghost is the best player of all. Most people never see it again after the start.
Nullblood: the engine has no ready ghost. The same seed and input give the same run, so save the inputs and run a second simulation, as `games/afterglow/tape.blood` does.
If that costs too much, save the place each 3 ticks. Keep it with `counts` of `nullblood.Save`. A change of the rules makes old inputs wrong: put them under `version`.

### 17. The rare reward
Decides: open one more, or go. Guide: Surprise on top of the expected, Luck that feels lucky.
New here: each one gives something, and the large one changes how the run plays, not only the score. Else luck decides the record.
Start with: 1 in 20, and 60 ticks before it opens. A press skips them. Mistake: a box with nothing in it.
Nullblood: `nullblood.feel.Bag.new(20)` in `World`, where item 0 is the large one. Then the longest wait is 39 draws, with no more code.

## The world
### 18. The hidden short way
Decides: the way that I know, or the gap that I saw. Guide: Secrets that pay for curiosity, Shortcuts that fold the map.
New here: to find it is half, and to use it needs skill. It saves 10 to 15 % of the time.
Mistake: the clue is too weak. If a new player does not look at it in five runs, make it larger. Nullblood: one bot for each way. The difference in ticks is what it saves.

### 19. The tool that opens the world
Decides: where do I go back first? Guide: Lock and key, then return.
New here: the tool is a verb that the player uses all the time, and the closed places are only one use of it. Start with three places, the first less than a minute away.
Mistake: outside these places the tool has no value.
Nullblood: `dash_speed` and `wall_slide` of `nullblood.feel.RunnerConfig` are 0 until the hero finds them. Heartstitch: the dash goes through a scar in the way, and also through foes.

### 20. Rules that meet
Decides: which of my three ideas do I try? Guide: Consistent rules, Keep the happy accidents.
Build: each rule is between two kinds of things and is true in each place: heat lights oil, water sets gold. The hero obeys them too. Start with 4 kinds, each with rules for two others.
Mistake: a repair for each way that you did not plan. Repair only a way that makes the rest of the game useless.
Nullblood: one table with a row for each rule, as `games/smelt/matter.blood`. `tools/hunt` plays with random input and finds the state that breaks.
