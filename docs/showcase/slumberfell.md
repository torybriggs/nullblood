# Slumberfell

An open valley, a sleeping giant, and one long walk. This page has the feeling, the numbers, the map and the sources.
Shared things with Heartstitch: `docs/showcase/world.md`.

**The feeling in one sentence:** you see a place far away, you go there on your own feet, and the walk is as good as the place.

## The rules of the game

1. Each place shows the next one. The Sleeper is on the sky line from the first minute.
2. Three wells of gold are dry. You can wake them in any order. Then the eye opens, and you go in.
3. The land is the first enemy: height, water and breath. You can go around almost all cairns.
4. Each blow starts with ember light, a slow lift and a tone that climbs. After it, the enemy is open.
5. Few words. A name shows one time. A bar shows only when it is not full.
6. A knot heals you, saves, and wakes the enemies again. Your gold stays where you fell, one time.
7. No arrow and no map. A pale stag stands on the way to the next dark well, and it runs ahead when you come near.
8. The first jump from the cliff is safe: the cloak opens by itself until the player opens it one time.
9. What you do far away shows in a short film: gold runs to the Sleeper, and then the eye opens. One press ends a film.
10. The lost Mender left seven marks: a stake with cloth and gold thread. A person who stands at one reads one line of their way.
11. After the eye there are two ways: go inside, which opens Heartstitch, or stay in the valley.

## The numbers

All of them are knobs or constants in the file that the table names. 60 ticks are one second.

| What | Value | File |
| --- | --- | --- |
| Run, sprint | 5.6 m/s, 8.4 m/s. A sprint costs no breath | `hero.blood` |
| Start, stop | 9 ticks, 8 ticks | `hero.blood` |
| Jump | 1.3 m high, 21 ticks up, 1.45 times the gravity down | `hero.blood` |
| Climb | An edge up to 2.45 m, 30 ticks | `hero.blood` |
| Glide | Falls 2.5 m/s, goes 10.5 m/s: about 4 m forward for each meter down | `hero.blood` |
| A fall hurts, a fall ends the walk | From about 6 m, from about 17 m | `hero.blood` |
| Three strikes | Hit after 8, 8 and 16 ticks, and time stops for 6, 6 and 11 ticks. 20, 20 and 36 damage. A strike goes up to 2.8 m to close the gap to its enemy | `hero.blood` |
| A step at the last moment | Not more than 14 ticks before a blow: time is slow for 0.6 s, the breath comes back, and all strikes in the next 80 ticks are 1.6 times as strong | `world.blood` |
| After a fall | 90 ticks to the last fire | `world.blood` |
| Dodge | A roll with a direction, a hop back with none. The roll: 44 ticks, safe for 21 of them (0.35 s), the next act from tick 28, 4.0 m. The hop: 32 ticks, safe for 17. 17 breath | `dodge.blood` |
| Input buffer | 9 ticks (0.15 s) | `hero.blood` |
| Small cairn | Lift 40 ticks, blow 9, open 46. 58 health | `shard.blood` |
| The wick | A stone after 50 ticks of light, 15 damage. After five stones it is low for 170 ticks. The staff sends a stone back: 60 damage. 40 health, 18 gold | `wick.blood` |
| The Warden | Lifts of 46, 66 and 54 ticks. Open for 50, 96 and 62. 420 health. After 130 damage it falls on its knee for 150 ticks, and a hit then does 1.7 times the damage | `warden.blood` |
| Camera | 4.5 m behind, field of view 0.90. It goes back and opens at speed and in the glide. In the fight with the Warden it is 3 m farther back and over the right shoulder | `view.blood` |
| The marks | 7, on the way and off it. One line each | `levels/valley.blood`, `tale.blood` |
| The stag | Runs at 17 m from you, waits 46 m ahead, 11 m/s | `stag.blood` |
| Easier (settings) | Half the damage to you | `world.blood` |
| Growth | 60 gold, and 40 more each time, for 20 health or 20 breath | `world.blood` |
| One day | 24 hours of 92 s. The start is at 5.6 h. On the last 100 m to the shrine the hour goes to 22.5 with the steps of the hero, until well 2 wakes | `valley.blood`, `clock.blood` |

## The map

North is up. 760 m from side to side.

| Place | Where | What is there | What you see from it |
| --- | --- | --- | --- |
| BROW | South-west, 72 m high | The start | All of the valley: the Sleeper, the bridge, the shrine |
| The last fire | South | Oda, Pell, a knot | The road to the bridge and to the lake |
| The broken bridge | West | Well 1 on the lonely pier. A thin column of gold sparks shows it from the road, as at each well that sleeps. A warm wind at its foot lifts an open cloak to it. A knot stands on the beach before the wind. The old way is a run, a jump and a glide from the end of the bridge | The river, the camp, the Sleeper |
| The lily shrine | Middle, in the lake | Well 2. The lilies fold when light touches their edge, and a column makes shade. In the hand the lamp shines 24 m over the water, and 42 m when it stands. The button in the door sends the lamp to a stand behind the first column: the row in its shadow opens from the ring to the isle. A press at the well with the lamp in the hand does the same. Behind another column, a lamp less than 1.5 m beside the line moves to it. The well gives the lamp back. Then the hero can also wade through the pool and climb out | The open hand, the face |
| The open hand | East | Well 3 and the Warden, in a storm that ends when the well is awake | The way up to the eye |
| The eye | East, 38 m high | The end | All that you walked |
| The wind tower | North-west, 50 m high | Off the way: a broken tower with long red cloth that you see from the bridge. Inside is a charm: the glide costs half | The valley from the other side |
| The quiet ring | Middle, on a hill | The goal after well 1: a gate of dark stones that you see from the bridge road, from the side valley behind the first well and from the road to the hand. A knot and cairns | The Sleeper, with its eye above the stones |
| The needle | Middle, west of the quiet ring | Near the way to the ring: a steel needle of 72 m in split rock, with three gold stitches. You see it from the start, between the mountain and the Sleeper. Its thread hangs dull until well 1 is awake. Then it is a tight line of soft gold | The ring; the thread points to the lily shrine |
| The split bell | South, on the ridge above the lake road | On the way: a bronze bell of 25 m, split from the lip to the crown. The road goes through its crack. In the crack stand the hand and the face of the Sleeper. The crook of the traveller is its clapper: one deep tone in D, birds, and 1.4 s later a wave of gold light goes up through the giant | The lily shrine, the hand and the head |
| The red tree | South, on a hill | Off the way: a maple of 33 m that you see from the road at the camp and from the road to the lake. Gold and a wick | The Sleeper, the lake |

`tools/sight` makes a table and [a map](slumberfell-map.jpg) of what a person sees along the ways: red is a part with nothing ahead that is 4° high. Run it after each change of the land, the trees or a landmark.

## What I take from other games

The mark says how far I checked the source. **R**: I read the page. **S**: only the text of a search result. **F**: a fan measured it.
No talk was watched. For the glide, for a good sky line and for planted feet I found no numbers, so those values are my own.

| Source | What I take |
| --- | --- |
| Elden Ring | The giant on the sky line, a danger that you can leave, gold that waits where you fell. [Safe time of its roll: 0.43 to 0.47 s](https://eldenring.wiki.gg/wiki/Invincibility_Frames) (R, F). Ours is shorter, because our enemies are slower |
| Breath of the Wild | [Hills that hide and then show](https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399) (R, F). [Most testers followed the towers](https://gmtk.substack.com/p/how-nintendo-solved-zeldas-open-world) (R), so our land has more than one good thing in each view |
| Tears of the Kingdom | [Full sprint in 0.13 s at about 8 m/s](https://aquacluck.github.io/totk-tas-docs/player-movement/sprint.html) (R, F). It is the reason for 8.4 m/s |
| Dark Souls 3 | [A signal of 340 ms or more, and the rest is the longest part](https://www.gamedeveloper.com/game-platforms/anatomy-of-an-enemy-attack-in-dark-souls-3) (R, F). Ours start at 667 ms |
| Ghost of Tsushima | [A landmark each 30 s](https://www.gamedeveloper.com/design/a-taxonomy-of-weenies-the-landmarks-that-define-i-ghost-of-tsushima-i-) (R), [a clean screen](https://www.androidcentral.com/ghost-tsushima-creative-director-interview) (R) |
| Shadow of the Colossus | [One large enemy with a clear weight](https://glitterberri.com/extended-developer-interview/making-of-the-colossi/) (R) |
| Horizon Zero Dawn | [Plants from rules, not by hand](https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn) (R) |
| Journey | [Few words, and the cloth shows the motion](https://www.cgw.com/Publications/CGW/2012/Volume-35-Issue-4-June-July-2012/Mysterious-Journey.aspx) (R) |
| 50 camera mistakes | [The camera waits for the player](https://matellion.blogspot.com/2016/08/50-common-game-camera-mistakes-and-how.html) (R). In a fight it turns only when the player does not turn it |

## What proves it

- `games/slumberfell/world_tests.blood`: a pilot plays the game to the end, the feet do not slide, each blow of the Warden can be stepped aside, the water gives the hero back, and the save keeps its values.
- `games/slumberfell/stuck_tests.blood`: from places all over the valley, a person can go on.
- `games/slumberfell/plays/cliff.play`: a person who only walks forward from the start lands alive, in each merge.
- Nobody proved that it is fun. Only players can do that.

## Three places to try the fight

- `?seed=77`: a cairn and a wick that stand up again, a block of stone and a post of wood. Nothing hurts there.
- `?seed=79`: the same place, but the cairn and the wick fight.
- `?seed=78`: in front of the Warden.
- `?seed=76`: on the road before the split bell.
