# Knell

A 2D game in Blood on Nullblood. Tap, click or press Space when a falling star is on the arc. Each hit plays the next note of the tune. A perfect hit sends a lance up the spoke, and the lance bursts each star behind it. Five verses take 50 s. At the end your stars become a figure in the sky, and the sun burns.

```sh
tools/play knell --device phone --script '3310 auto=1' --shots 560,2300,3300   # the exact bot
games/knell/shots look phone "560,2300,3300"                                   # one row of frames
blood test games/knell
```

`auto=1` starts the exact bot. A smaller number gives a player with errors: 0.8 is good, 0.5 is a beginner.

## Files

| File | Owner of |
| --- | --- |
| `level.blood` | the phrases of each verse, and how a seed selects them |
| `plays/` | three stored runs: Space and touch must win, and `mash` must lose |
| `world.blood` | the rules, the events and the state |
| `bot.blood` | players for tests and clips |
| `picture.blood` | the view: it turns events into effects |
| `scene.blood`, `stars.blood`, `sky.blood`, `figures.blood`, `sparks.blood`, `hud.blood` | what is on the screen |
| `voice.blood` | the sound (Audio thread) |

## Numbers that differ from the first direction

| Subject | First number | Now | Reason |
| --- | --- | --- | --- |
| Spokes | 8 in a circle | 7 in a fan of 114° | A phone in portrait shows no sky at the sides |
| Hit window | ± 6 ticks | ± 9, 8, 7, 6, 6 for each verse | A beginner broke the bell too often |
| Perfect window | ± 1 tick | ± 2 ticks | ± 17 ms is below the error of most people |
| Recovery after a hit | 14 ticks | 10 ticks | The smallest gap is a half beat: 13 ticks |
| Recovery after an empty strike | 24 ticks | 30 ticks, and the second press in it starts it again | With wide windows a player who mashes passed three verses. The first press is free, because a person corrects an early strike |
| Smallest gap | 15 ticks | 13 ticks | The same reason |
| Beat | 36, 32, 30, 28, 26 | 36, 32, 30, 28, 26 | No change. Stars also fall on half beats |
| First stars | — | One crack at most until the player has 8 of the 12 stars. With fewer, the first verse starts again | A new player learns before the bell breaks |
| Picture lead | none | 2 ticks | A display and a touch layer need 2 frames or more. Not measured on the phone |
| Camera | fixed | 360 units high in play. At the win it moves back and leaves the place of the shared end card free | The bell and the hit are larger. In landscape a comet is in the picture for about 37 ticks, so its beam shows 82 ticks before it lands |
| Hit stop | the star and the picture | the picture only | The rules never stop, so each arrival is exact |

## Difficulty, measured with bots

40 seeds for each row. Each bot misses 2% of the stars without a press. All runs came to the end.

| Error (standard deviation) | Mean delay | Runs with no break | Breaks per run |
| --- | --- | --- | --- |
| 2 ticks (33 ms) | 0 | 38 of 40 | 0.05 |
| 3 ticks (50 ms) | 0 | 35 of 40 | 0.1 |
| 3 ticks (50 ms) | 2 ticks | 23 of 40 | 0.6 |
| 4 ticks (67 ms) | 0 | 10 of 40 | 1.4 |
| 4 ticks (67 ms) | 2 ticks | 8 of 40 | 2.4 |
| 5 ticks (83 ms) | 0 | 1 of 40 | 4.6 |

A player who presses again on the line after an early strike has almost the same results: 27 breaks and not 23 in 40 runs at 50 ms with a delay, 60 and not 55 at 67 ms.

A press at a fixed rate (each 2 to 28 ticks) does not pass the first verse. A test checks 8 seeds. The exception is a press each 24 ticks: it is on the beat, and it passes in 4 of 8 seeds.

A bot is not a person. No person has tested the difficulty.
