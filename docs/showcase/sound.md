# The sound of the showcase games: what is missing

The ten sounds that a player hears most in Slumberfell and in Heartstitch, on 2026-12-28. This list says what the real thing has and our sound does not. It comes from the code and from measurements of the renders. No person who can hear has checked it, so an ear can change the order.

"Files" says what the sound is made of now: **R** is a recording, **S** is the synth, **R+S** is both.

## Slumberfell

| Sound | Files | What the real thing has, and ours does not |
| --- | --- | --- |
| Steps | R+S | A real step has a heel and then a ball of the foot, 60 to 120 ms apart. Its weight changes in a slope, a turn and a stop, and ours does not. There are 5 heels and 6 recordings for each ground. The lamp and the pack on the body are silent. |
| Strike in the air | R+S | A blade pushes air, and the sound moves from one ear to the other. Ours stands at one place. The arms and the clothes start before the blade. We have the cloth, but no effort of the hero in a light strike. |
| Hit on a cairn | R+S | A heavy stone rings for a short time in its own tone, and small stones fall for one second. Our low part is a sine, the same for a small and a large body. The answer of the ground comes only from the reverb. |
| Wind | R+S | Real gusts travel: the trees far away come first, then the grass, then the ear. Ours changes its level with height and speed only. The recording repeats after 31 s. |
| Cloak in a glide | R+S | A large cloth in a strong wind. Ours is a coat that moves, played at an uneven beat, with low noise below it. It does not know when the hero turns. |
| Jump | R+S | A breath of a person. Ours is noise from the synth. The push of the foot and the cloth are recordings of a step and a coat, not of a jump. |
| Landing | R+S | One recording of a person who lands. Ours is two steps, a coat, a fall and a low tone that start at different times. Water is synth only. |
| Warning of an enemy | S | A warning must be clear first, and the synth is right for that. But it has no body: the stones of the arm do not move before the tone. |
| The Warden | R+S | Weight. A large mass has a slow start, a low part below 60 Hz and a long tail from the hills. The step, the blow and the knee are recordings of small stones that play slowly, so they have no real size. The fall is synth. |
| Music | R+S | Real players do not start together and do not play each note with the same force. Ours takes one of three recordings for a note, at an exact time. The same theme comes back too often. |

## Heartstitch

| Sound | Files | What the real thing has, and ours does not |
| --- | --- | --- |
| Steps | R+S | The same faults as in Slumberfell. The bone floor and the wet floor use the same six recordings in a different filter. |
| Needle in the air | R+S | A thin blade has a high whistle that goes up and down with its speed. Ours has a fixed length for all strikes. |
| Needle in stone | R+S | A needle rings after the hit, and the hand stops the ring. Ours has the note of the scale in place of the metal. This is a choice: the note helps the player to count the blows. |
| Dash | R+S | A cloth and the push of two feet. Ours has only the cloth. |
| Jump and wall kick | R+S | A breath, and the push of the foot is a normal step. |
| Landing | R+S | One recording of a person who lands. Ours is two steps, a coat and a low tone. It changes with the height of the fall. |
| Air in the giant | R+S | Water and bones at a place, near and far. Ours is one wind, one tone, and a creak each 7 s. |
| Warning of an enemy | S | The same fault as in Slumberfell: a clear tone, but no body. |
| The Cairn, the boss | R+S | A voice. The roar is synth, and it is the same at each time. |
| Music | R+S | The same faults as in Slumberfell. In the boss fight, the loop of 8 bars is short. |

## The faults that all of them share

1. **Change.** Most sounds have 3 to 7 recordings with a small change of pitch and level. A step mixes parts with different numbers of recordings, so the same pair comes back after 30 steps, but one part comes back after 5.
2. **Body.** The heroes have no breath of a person. This small sound ties all the others to one body.
3. **Low part on a telephone.** The speakers of a telephone play almost nothing below 200 Hz. The hits, the landings and the Warden have a second part that a telephone can play. The drone and the drums do not.
## The loudness of each sound

Each sound alone at its volume in the game, on 2026-12-28, with the way of `skills/nullblood/references/sound.md`: the loudest 0.4 s in LUFS. "Phone" is the part above 300 Hz.
The order is: a strike that hits, a hit on the hero, a warning, a landing, a step, the music on the way, the wind.

| Slumberfell | All | Phone | Heartstitch | All | Phone |
| --- | --- | --- | --- | --- | --- |
| Strike that hits, light | -14.2 | -16.1 | Strike that hits | -17.6 | -19.0 |
| Strike that hits, last | -9.8 | -13.2 | Last strike | -14.6 | -19.9 |
| Hit on the hero | -14.8 | -17.2 | Hit on the hero | -17.9 | -23.5 |
| Warning of a cairn, 1.6 m | -15.7 | -18.1 | Warning of a small foe | -20.8, -19.9 | -23.2, -20.1 |
| Warning of a wick, 9 m | -19.2 | -20.1 | Warning of the Cairn | -20.0, -18.5 | -22.3, -19.4 |
| Landing, small and great | -23.2, -16.1 | -26.3, -20.2 | Landing, small and great | -24.7, -19.5 | -27.2, -25.0 |
| Step | -23.2 to -27.3 | -24.7 to -29.7 | Step | -28.7 to -31.0 | -29.8 to -32.1 |
| Step of the Warden, 9 m | -17.6 | -21.8 | Slam of the Cairn | -13.6 | -16.6 |
| Blow of the Warden, near | -10.5 | -13.8 | Roar of the Cairn | -12.9 | -15.9 |

Known limits:
- The true peak goes to +0.8 dBFS in the last strike of Slumberfell and to 0.0 dBFS in a run of Heartstitch. The limiter (`engine/audio/master.blood`) holds the samples at -1.5 dBFS, but it does not see the peak between two samples.
- The strikes touch the limiter, so more master does not make them louder.
- The jump of Heartstitch is 5 dB below a step.

## What to do next, in this order

1. Both: a breath of a person for the jump, the strike and the climb.
2. Both: recordings of large stones for the Warden and the Cairn, and a voice for the Cairn.
3. Both: stones that move just before the tone of a warning.
4. Slumberfell: a recording of a large cloth in the wind for the glide.
5. Both: more recordings for the steps.
