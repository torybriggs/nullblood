# Loops: what one round gives to the next

`mechanics.md` tells what the player decides in a round. This page tells what goes on from round to round and from day to day: what the player earns, what they
spend it on, and how the game changes after that. Read it when people like the first minutes and then stop, or when a game keeps more than a best score.

The idea comes from "Your Vibe-Coded Game Looks Great. Nobody's Gonna Play It." by @jasteinerman (https://x.com/jasteinerman/status/2137911043787468819).
The three loops, the eight parts and the test without rewards come from there. The sizes, the prices, the faults and the examples are ours, and we left out what holds a player who wants to stop. "Guide:" names a pattern in `guide.md`, and a number is a mechanic in `mechanics.md`.

## How much does this game need?

There are three loops, one inside the other. **The act:** seconds, what the hands do. **The round:** minutes, with a goal and an end. **The journey:** what is still there tomorrow.
In Heartstitch the act is a strike with the needle, the round is the way from one knot to the next, and the journey is a giant with more gold in it and a hero who can climb.

| The game | It needs | Leave out |
| --- | --- | --- |
| Short rounds for a best time or a score: Gilt, Kite, Spire | The act and the round. The journey is the best result (14, 15) | Money, a shop, levels of the hero |
| Rounds that open something for the next one | All three, with one thing to earn | A second thing to earn, until the first one works |
| One long way with a save: Heartstitch, Slumberfell | All three. The round is the way from one safe place to the next | A score |
| Calm: Lamplighter | The act and a place that changes (Guide: Visible growth) | Prices, and all that a player can lose |

Take the smallest row that fits. A shop does not repair a dull act, and it hides the fault from you.

## The plan

Write these lines in the document of the game before you write more content. A line that you cannot fill is the next thing to design.

1. **The act:** one verb, and why it is good with no reward.
2. **The round:** how it starts, its goal, its end, and its length in minutes.
3. **What stays:** after a win, after a loss, and after the page closes.
4. **Earn and spend:** the table below, one row for each thing that a player collects.
5. **The choice between two rounds**, and what the player can do after it that they could not do before.
6. **What gets harder or different then.**
7. **The first, the middle and the last hour:** one sentence each. If two of them are the same sentence, the game ends at the first one. Make it shorter, or give the second one a new verb.
8. **The answer of the game:** what shows, in the same second, what the player did, what they got and what they can do with it now?
9. **The open goal:** what does a player see at the end of a round that is almost theirs, and true (14)?

**Test the act first.** Take away the score, the prizes and the sounds of reward, and let a person play for five minutes. If they stop early, repair the act with `guide.md` and do no more of this page.
A bot cannot answer this. If no person played it, say so in your report.

## Earn and spend

Start with the right side of the table: what would a player like to have? Then give it a price, and only then decide where the money comes from.

| Heartstitch | Comes from | Goes to | How it can be lost |
| --- | --- | --- | --- |
| Gold in the hand | Each hit on a foe: 1, and 4 to 6 more for the last one. A piece of gold in the wall: 12. The boss: 30 | 10 for a bead of life now, 5 in the easier setting | A fall: it waits one time on the last safe ground. The easier setting takes none |
| Gold in the seams | All gold in the hand, at a rest | Nothing: it is a sum that only grows. A bead at 40, a stronger needle at 100, a bead at 180 | Never |

- **Each thing to collect has a use, and the use is near.** With no use, take it out of the game or make it part of the picture.
- **Try two uses for one thing before you add a second thing** (3).
- **A small lack is good.** After a normal round the player can pay for one of the things that they want, not for all and not for none. Start with: the first one in the first round, and each next one after one to three rounds.
- **If the income grows, the price of a growth must grow too**, or it soon costs nothing. In Slumberfell the first one costs 60, and each next one 40 more. A price for a help that is used up, as the bead of life, can stay the same.
- **A loss gives something too:** a part of the money, a way that is open now, or a thing that the player learned. Guide: Loss you can win back.
- **The last price.** After it, does the thing still have a use? In Heartstitch, gold after 180 can only heal and stand on the end card. For a short game that is enough. In a longer game it is a dead number.

## Growth that changes the play

There are two kinds. **More:** life, damage, speed. **Other:** a verb, a place, a rule. Guide: Powers that change what you do. Mechanic 19 is the strongest form.

- More alone is a treadmill: the hero has twice the damage, the foe has twice the life, and each fight is the same as before.
- For each growth, finish this sentence: "Now the player can ..., so they ..." If the end is "win faster", it is more. Start with half of them other, as the guide says.
- In Heartstitch the dash and the climb are other, and the beads are more. In Slumberfell a knot sells only more: health or breath. There the new things come from the places, not from the hero. That carries a short game, not a long one.

## Harder after each step

The player is stronger now, so the next step asks more or offers more: a new way, a better prize for a larger risk. Try these in this order. The first ones give new decisions, and the last one gives only longer fights:

1. A new kind of danger, or two known ones together (9).
2. A new rule of the place: less light, wind, a floor that breaks.
3. A new price or bet (1, 2).
4. Less time or less space (10).
5. Larger numbers.

Then give a rest (11). Let the player go back to an early place some time later: there they feel how far they came.

## A reason to come back, and a place to stop

Good reasons: a way that they saw and could not open, a growth that is almost paid, a best result that they can beat, a place that they have not seen, a story that goes on.
Show one of them at the end of a round, in one line or one picture. Then let the player go: save by itself, and make the end a good place to stop. Guide: End on a high, Playing within seconds.

**Do not use:** a prize only for a visit each day, a row of days that breaks, a thing that dies or decays while the player is away, a wait that money makes shorter, a price that is hidden. They bring a person back because they fear a loss, not because the game is good.

## Find the faults

Let bots play before a person does (`skills/nullblood/references/test-and-debug.md`, "Bots"). Give one bot some different shopping lists: nothing, only the first thing, only the second thing, and the cheapest one each time.
Run each list on the same 20 seeds. After each round, write down the time, the falls, and what the bot earned, spent and holds.

| You see | Look for | Repair |
| --- | --- | --- |
| The sum grows from round to round, and the bot does not save for a thing | Too few uses, or too cheap | A new use. Do not cut the income first: it feels like a punishment |
| No list can pay for anything for three rounds | Too dear, or a loss takes all | A cheaper first step, or a part that stays after a loss |
| One list is faster and falls less on almost all seeds | One choice is right | Make that thing part of the start, or give the others a place where they win |
| The list with nothing has the same times and falls as the others | The growth has no effect | Growth of the other kind |
| The time and the falls are equal in round 3 and in round 10 | Nothing gets harder | The list in "Harder after each step" |
| A thing was collected and never spent, by all lists | A dead number | A use, or take it out |

A bot measures the sums. It cannot say that a person wants one more round. Only people can, on another day.

## Where it lives in Nullblood

- **All of it is in `World`:** what the player holds, what they own and what is open. A purchase is an input, so a recording has it. Its flash and its sound come from an event.
- **What stays is in `fn saves`** (`skills/nullblood/references/save.md`): `count` for money and levels, `switch` for a verb or a door, `counts` for a list. Give each number a lowest and a highest value.
- **A new round is often a new `World`, and that deletes what you do not carry.** Put all that stays in one struct, `kept: Kept`, and in `again` write `w = World { seed: w.seed, kept: w.kept }`. Then a new value cannot be forgotten. This needs a `Kept` of numbers and switches only (`@derive(Copy)`). If it has a `Vec`, make the new world first, and `std.mem.swap` the two `kept`.
- Save what the player owns, not what follows from it: Slumberfell keeps two counts of growths. `grow` makes the health and the breath from them, and `price` makes the price. So you can change a number later and old saves stay right.
- Put the prices beside each other, with names. To change one in play, make it a field of `World` that starts with the constant, and name it in `fn knobs`.
- **Tests:** a purchase with one coin too few leaves the money and the things as they were, a purchase with the exact sum leaves 0, a loss takes only what it must take, and a second `World` that reads the save owns the same things.
- **Read the code:** `games/heartstitch/props.blood` (`rest`), `games/heartstitch/keep.blood`, and `price` and `grow` in `games/slumberfell/world.blood`.
