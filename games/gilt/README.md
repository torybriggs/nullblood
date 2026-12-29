# Gilt

A drop of living gold rolls through a dead temple. All that it touches becomes gold. Wake six idols and roll through the gate: then the sun comes up.

## Play

Drag anywhere (a stick with a radius of 48 px), or use the arrow keys or WASD. A tap or a finger that rests also rolls the drop, but slowly. The stick is relative to the view. The view turns to the path by itself. `R` starts again. After a win, tap to start again.

- **Lamps.** A lamp lights only if the drop rolls on its side of the path. The lamps change sides, so the fast line goes from edge to edge.
- **Heat.** Each lamp makes the drop hotter. A hot drop is brighter and up to 3 m/s faster. On the flat it reaches 9 to 12 m/s, and on the long way down about 19. Time, a bump, a stop or a fall cools it. Lamps in a row without a miss climb a scale.
- **Risk.** The first two paths have a curb. The others do not, and they are only 2.0 to 3.4 m wide. The game pulls to the centre line, and more until the third idol wakes, because a new thumb drags at an angle. But a stick that is held forward falls.
- **The way.** Old gold glimmers in the joints of the path, so the path is clear when the moon is behind the camera.
- **Medals.** Gold: less than 31 s and no fall. Silver: less than 36 s. A careful run near the centre needs about 33 s. The autopilot takes 20 of 26 lamps and needs 28.4 s.

## Files

| File | Owns |
| --- | --- |
| `level.blood` | The path as strips, and the marks, idols and lamps on it |
| `drop.blood` | The sphere on the strips |
| `world.blood` | Rules, feel numbers (`Tuning`), events, state |
| `bot.blood` | The autopilot. `Bot.script` writes a replay for `tools/play` |
| `stone.blood` | The masonry shapes |
| `temple.blood` | The things on the island and in the sea |
| `gilt_map.blood` | The image that keeps where the gold is |
| `looks.blood` | WGSL surfaces: stone that becomes gold, sea, drop, halos. One shader for all, because each shader costs load time |
| `sparks.blood` | Sparks, dust, and glow in the mist |
| `camera.blood`, `hud.blood`, `sound.blood` | As the names say |
| `view.blood` | The order of a picture, and the light of night and day |

## Changes from the first plan

- The launch flies on a fixed arc, so each speed lands well.
- Lamps and heat are new. They give a reason to steer well.
- The arches have solid pillars.
- Gold is below 31 s (was 50) and silver below 36 s (was 75), because the hot drop is faster.

## Test

```sh
blood test games/gilt
blood test games/gilt -k script --show-output   # the replay of a whole run
blood test games/gilt -k finger --show-output   # the same with touch drags on phone
```
