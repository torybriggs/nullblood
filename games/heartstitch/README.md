# Heartstitch

You are the last Mender, small, with one gold needle. You fall through the eye of a stone giant that sleeps, and you sew its heart. One verb does all: the needle strikes a foe, a knot, a shrine and a weak wall.

| File | What |
| --- | --- |
| `world.blood` | The order of one step, and the facts that the picture and the sound read |
| `hero.blood` | Movement, the needle, life and gold. All numbers of the feel are at the top |
| `foes.blood`, `cairn.blood` | Three foes and the boss. Each one shows its attack before it comes |
| `props.blood` | Knots, gold, shrines, weak walls, gates |
| `giant.blood`, `rooms.blood`, `levels/` | The stone, the kinds of things, and one text for each room |
| `keep.blood` | What stays on the device |
| `controls.blood` | Keys, gamepad and thumbs |
| `picture.blood`, `figures.blood`, `sparks.blood`, `hud.blood` | The camera, the effects and the words |
| `art/` | All painted parts: hero, foes, ground, things. `vista.blood` has the depth: a painting, the middle forms of `rooms.blood`, light, and the corners of `frame.blood`. `folds.blood` has the form of the deep stone and its gold, and `pillars.blood` has what carries the rocks in the air |
| `assets/`, `source/` | Paintings and stone pictures, recordings, and the programs that made the files |
| `voice.blood` | Sound for each fact, music for each place |
| `reach_tests.blood`, `pilot_tests.blood` | The proof that nobody gets stuck, and a player that finds its own way |

Plan and numbers: `docs/showcase/heartstitch.md`. The world that it shares with Slumberfell: `docs/showcase/world.md`.

- One room: seed 101 to 112 (`/heartstitch/?seed=108`). The editor: `/heartstitch/?edit=sternum` with `tools/serve <port> --edit`.
- A new play of the full way: `tools/bot heartstitch 'Pilot {}' --limit 14000 --out games/heartstitch/plays/first.play`.
