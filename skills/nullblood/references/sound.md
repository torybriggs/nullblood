# Sound: the way of work

Contents: the first steps, one sound that is alive, the level of each sound, the warning that nothing hides, a small speaker, a full run, the files on a slow network, what only a person can say.

The calls, the ready sounds (`jump`, `impact`, `pickup` and more: `tools/api audio Sound`), the files and the players of the music are in `docs/audio/README.md`. The best example is `games/slumberfell/sound_strike.blood`.

You cannot hear. So measure each thing that a number can say, write what no person has heard, and give the person one short file for each question.

## The first steps

1. Write the ten sounds that a player hears most. For each one, write what the real thing has and yours does not. Example: `docs/showcase/sound.md`. Start with the sound that comes most often.
2. Find a recording of the real thing, and put your sound beside it: `tools/listen ... --ref`. Look at the attack, the fall and the parts.
3. Use recordings for the detail, and the synth for the click, the weight and the exact time.

## One sound that is alive

- It has parts that start at different times: a push, a contact, and what falls after it. The clothes of the hero go with each move.
- It has 4 recordings or more, and the parts have different numbers of recordings. So the same pair comes back late.
- A loop is not a beat. A cloak in the wind is many single sounds at uneven times above a soft loop.
- It follows the rules of the game: a landing is as loud as the body goes down, not one sound for all heights.

## The level of each sound

Do not guess a volume from the code. A layer, a distance and a room change it. In Slumberfell two important sounds were nearly silent on a phone for a full day, and nobody saw it.

1. Put a test place in the function that plays your facts, for a short time. It plays one fact each 3 s, at its volume in the game, with the loops at 0:

```blood hear
if w.t > 600 && w.t % 180 == 0 {
    match w.t / 180 - 4 {
        0 => audio.play(nullblood.audio.impact(.Stone, 0.8), 1.0)
        1 => audio.play(nullblood.audio.step(.Grass), 0.5)
        _ => {}
    }
}
```

2. Measure all of them in one command. The first one is at 12 s:

```sh
tools/build slumberfell
tools/listen --game slumberfell --play '4300 idle' --saved settings.music=0 --each hit,step --every 3 --from 12
```

3. Put them in an order that you can defend, and change the volumes until the table has it. For a game with fights: a strike that hits, a hit on the hero, a warning, a landing, a step, the music on the way, the wind.
   A step of 3 dB is clear. A strike is 10 dB or more above a step.
4. Take the test place out. Keep the table in the docs of the game.

## The warning that nothing hides

A sound for a danger that the player must hear, such as a fuse that burns down or an enemy behind them, gets `hush`. The other effects go down in about 25 ms and stay low for 0.25 s from the start of the warning, also those that start in that time. Then they come back smoothly in about 0.3 s, also below a longer warning. The warning stays at its level. Two warnings do not lower each other.

```blood hear
let alarm = nullblood.audio.Sound {
    layers: nullblood.audio.Layers.of([
        nullblood.audio.Layer { source: .Sine, freq: 1250.0, hold: 0.08, decay: 0.1, gain: 0.7 }
        nullblood.audio.Layer { source: .Sine, freq: 1250.0, hold: 0.08, decay: 0.1, gain: 0.7, delay: 0.16 }
    ])
    hush: 0.4 // 4 dB
    duck: 0.3 // the music and the loops: 3 dB at volume 1
}
audio.play(alarm)
```

- Use it for two or three sounds of a game, and for no hit, step or shot. If each second has one, the mix goes up and down for half of the time.
- Start with 0.4 to 0.6. In a test fight with 0.6, the warning stood 15 dB above the other effects, and 8 dB without `hush`. A much larger number is a hole in the world.
- A warning often needs `duck` too: `hush` does not lower the music, and the music of a large fight hides a warning as well as the hits do.
- `hush` is the same at each volume from 0.25, and below it the push gets smaller with the distance. `duck` follows the volume of the call at all levels.
- For a danger that lasts, such as a fuse, play a short beep again and again. A long tone lowers the others only at its start.
- A reward that the player must not miss, such as a parry, gets `hush: 0.01`. No warning lowers it then, and nobody hears what it does to the others.
- First give the warning a place of its own: 1 to 3 kHz, where the ear and a phone are good and where your hits have little. `hush` helps a clear sound. It does not repair a dull one.
- A loop and a note with `hush` lower nothing.

## A small speaker

**A phone speaker gives almost nothing below 400 Hz.** So judge a sound for the phone by its part above 400 Hz. The column `phone` starts at 300 Hz and falls softly below it, so it is a little too kind. If it is more than 8 dB below the other column, a phone loses the weight of the sound, or all of it.
Add the same movement one or two octaves higher: a `.Triangle` layer from 400 to 170 Hz with some `drive` below a sine from 150 to 58 Hz.

## A full run

- Measure a walk, a fight and the loudest moment, each one with `settings.music=0`, with `settings.sound=0`, and with both. In a fight the strikes stay above the music.
- **Measure a full run before you change the master** (`audio.levels`). A walk is quiet, and a fight is not. A strike already touches the limiter. So more master makes the steps louder, but not the strike, and the strike loses its force.
  Compare three values on the same run. A full run near -20 LUFS and a boss fight near -16 LUFS are the values of the two showcase games.
- The limiter holds the samples at -1.9 dBFS, and it also looks halfway between two samples. The loudest showcase run has a true peak of -0.6 dBTP. Hard noise at full level can still go above 0. `truePeak` of `tools/listen` is the number of your game.
- A room comes from the numbers too. Play one strike in each room, and look at each 0.1 s of the fall. If two rooms differ by less than 3 dB after 0.3 s, a person cannot tell them apart.

## The files on a slow network

- Ask for the files in the order of need: steps and strikes, then the wind, then the players of the music. `bank` in `cuts.txt` makes more than one file of takes: "A recording and the synth in one sound" in `docs/audio/README.md`.
- `tools/listen --net 1.5` gives the sound of that start. The time of each file: `docs/audio/README.md`, `slow.mjs`.
- A single sound waits 0.5 s for its file and is then lost. `audio.ready(file)` tells you before you play it. `audio.free(file)` gives the memory
  back when a place with its own sound is behind the player.
- Let the wind play alone first. Then the players are here for the first note.

## What only a person can say

If it is good, if it is too much, and if it is right for the place. Give two versions at the same loudness, because the louder one always seems better. Say what changed, and do not say that it is better.
