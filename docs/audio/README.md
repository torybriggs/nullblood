# Audio

The simulation makes events. The view turns them into sound in `hear`, which runs after each tick. The compiler stops `hear` from changing the simulation.

```blood
fn hear(mut p: Picture, w: World, mut audio: nullblood.audio.Audio) {
    audio.music(nullblood.audio.Song.drive())          // the same song again has no effect
    audio.intensity(w.danger)                      // 0 to 1
    audio.listen(p.eye, p.ahead, math.Vec3.Y)      // the ear for play_at
    while w.events.next(mut p.heard) is .Some(e) {     // `heard` is an `nullblood.feel.Reader`
        match e.what {
            .Jump => audio.play(nullblood.audio.jump())
            .Hit { at, force } => audio.play_at(nullblood.audio.impact(.Metal, force), at, 1.0, 1.0, 0.0)
            .Coin(n) => audio.play_on(.Sixteenth, nullblood.audio.pickup(n), 0.8, 1.0, -0.3)
        }
    }
}
```

| Call | Use |
| --- | --- |
| `play(sound, volume, pitch, pan)` | One sound now. The last three are optional. |
| `play_at(sound, place, volume, pitch, occluded)` | A sound in the world, in metres. Distance and walls lower the level and the high frequencies. |
| `note(sound, volume, pitch, pan)` | A note of music that the game writes itself, on its ticks. The music volume of the player changes it, and a loud hit pushes it down. Use it, not `play`, for each score in `hear`. |
| `play_on(grid, sound, volume, pitch, pan)` | A sound on the next `.Bar`, `.Beat`, `.Eighth` or `.Sixteenth` of the music. |
| `start(sound, ...)` gives a `Loop`; `tune`, `tune_at`, `stop(loop, fade)` | Wind, engines, beams. |
| `music(song)`, `intensity(x)` | Adaptive music. |
| `Song { pluck: .Guitar, .. }` | The instrument of the arpeggio: `.Keys` (default), `.Guitar`, `.Iron`, `.Saw`, `.Glass`. |
| `room(Room.field())` | The reverb of the space: `field`, `forest`, `shadow` (below a very large thing), `hall`, `cave`, `grotto`, `hollow`, or your own `Room`. `walls` is the level of the first reflections, `tail` the level after them, and `wait` how far the walls are. |
| `levels(master, music)` | The mix of the game. The volumes of the player (`nullblood.Settings`) multiply it in the synth. |

## Make a sound

A `Sound` is a list of 32 `Layer` values at most. It uses no heap memory, so a game can make one in each frame. All fields have defaults (`engine/audio/sound.blood`). Ready sounds in `nullblood.audio`: `jump()`, `land(speed)`, `step(ground)`, `impact(material, size)`, `pickup(chain)`, `whoosh(speed)`, `explosion(size)`, `laser()`, `zap()`, `tick()`, `confirm()`, `lose()`, `wind()`, `room_tone()`. Their code is in `engine/audio/library.blood`: start from it. Use four or more layers: a low body, a resonant middle (`.Modal`), a short noise contact, and a tail (`.Grains` or filtered noise). A single oscillator sounds thin.

Two fields of a `Sound` lower other things. `duck` lowers the music and the loops for a hit that must feel large, and they come back softly in about a second. `hush` lowers the other effects for a danger that the player must hear: for 0.25 s from its start, and they come back in about 0.3 s more: [The warning that nothing hides](../../skills/nullblood/references/sound.md#the-warning-that-nothing-hides).

## Sound files

A recording, a voice or a song from `games/<game>/assets/` plays through the same mix: place, filter, reverb, `room`, ducking and the volumes of the player.

```blood
let rain = audio.file("rain.m4a", 1.0, 21.0)            // loop from second 1 to second 21; without numbers: the full file
let l = audio.start(rain.wide(), 0.6)                   // a loop in stereo; `tune`, `tune_at` and `stop` work as always
audio.play_at(rain.part(21.75, 11.4), far, 1.1)         // 11.4 seconds of the same file, one time, at a place
audio.play(audio.file("door.wav").sound(), 0.8)         // the full file, one time
audio.music(nullblood.audio.Song.of(song, 63.0))            // a song on the bus of the music, at 63 beats a minute
```

- Call `audio.file` in `hear`, as often as you want: only the first call for a name does something. Ask for all files in the first tick.
  They come after the first touch of the player, one after the other, in the order of your calls: ask for the blows first and for the music last. A single sound waits 0.5 s for its file and is then lost. A loop and a song wait until it is there.
- Use `.m4a` (AAC) for long sounds: 80 kbit/s is good. Use `.wav` (16 bit) for short ones. Use letters, numbers, `-`, `_` and `.` in the name.
- `audio.free(file)` gives the memory of a file back. A sound that plays it fades out in 0.03 s, with no click. Call `audio.file` again to get it again.
- `audio.ready(file)` is true when all of the file is here, so a sound of it starts at once. It is false while the sound is off, for example before the first touch.
  Use it to select a sound. Never let the game wait for it.
- The memory is 5.5 MB for each minute and channel, until `free` or the end of the page. The synth does not stream from the network. So keep a song below
  3 minutes, and all files of a game below about 6 minutes.
- **A loop with no seam:** put one more second of the loop before `loop_from` and a little after `loop_to`. Then the silence that an encoder adds has no effect.
  A song loop needs full bars. `games/labrain/make_sounds.py` does both.
- A `Song` can have a file and `chords`: then the instruments of the synth play over the recording.
- The layer of a file has all fields: `let s = door.sound()`, then `s.layers.all[0].filter = .Low`.
- **License:** only sounds that we made, or CC0. Write the source in `assets/LICENSE.md`.
- `tools/listen --game` plays the files too. It reads 16-bit WAV. For the other formats a Mac needs nothing more, and Linux needs `ffmpeg`.
- A file has a pitch: `detune` is in cents. `from` and `to` are seconds of the file, so the pitch does not change which part plays. `hold` and `decay` shape it.
- Example: `games/labrain`. On a slow network, `tools/gpu node bench/audio/slow.mjs <game> 1.5` gives the time of each file and the longest picture. A game with no file downloads no file code of its own.

## A recording and the synth in one sound

A real blow has parts that the synth does not have: the splinter, the grit, and a new detail each time. A recording has no exact time and no
weight. So use both as layers of one `Sound`. `games/slumberfell/sound_strike.blood` is the example.

1. Find recordings with the license CC0. Read the license on the page of the source. Keep the files out of the repository.
2. Write one line for each take in `games/<game>/assets/cuts.txt`: `<set> <file> [from=s] [to=s] [gain=dB] [note=MIDI] [af=filters]`. Use 4 takes or more in a set.
3. `tools/cuts <game> <folder of the recordings>` trims them, gives them one level, and writes `assets/cuts.m4a` and `sound_cuts.blood`.
   With a line `bank <name>`, the takes after it go into `assets/<name>.m4a`. Files load one after the other, in the order in which the game asks for them. So put the
   steps and the strikes in a small first bank, and the rest in a second one. The takes of one set are in one bank, and the table says in which.
4. Write each source, author and page in `assets/LICENSE.md`.
5. For wind, water or a crowd, write a line `loop <name> <file> from=s to=s [fade=s] [gain=dB] [af=filters]`. The end goes over into the start in `fade`
   seconds, so the loop has no seam. It becomes `assets/<name>.m4a` in stereo, and the program prints the `audio.file(...)` call with its two numbers.

```blood
let f = audio.file("cuts.m4a")
let knock = f.take(CUT_KNOCK, blows)                    // take number `blows`: a counter, so the same take does not come two times in sequence
audio.play(nullblood.audio.Sound {
    layers: nullblood.audio.Layers.of([
        nullblood.audio.Layer { gain: 0.9, detune: -200.0, ..knock }                                       // the real wood
        nullblood.audio.Layer { freq: 190.0, freq_end: 74.0, freq_time: 0.02, decay: 0.2, gain: 0.8 }      // the weight
        nullblood.audio.Layer { gain: 0.3, delay: 0.1, ..f.take(CUT_CHIPS, blows) }                        // what falls after the stop
    ])
    duck: 0.37                                          // the music goes down by 4 dB for a moment
})
```

- `Cut.peak` is the time from the start of the take to its loudest moment. Start a take `peak` seconds before the contact, and the ear finds it on time.
  With `detune`, this time is `peak / 2^(cents / 1200)`.
- The file comes after the first touch. When it is late, only the layers of the synth play. So a sound needs one layer of the synth.
- Use numbers of takes that differ between the sets (5 knocks, 6 rocks). Then the same pair comes back only after 30 blows.

## Music with real players

`audio.band()` gives strings, a flute, horns, short cellos, timpani and low drums, as recordings of single notes. The game writes its own notes with
`audio.note` on its ticks, as with the synth. Each instrument takes the nearest recording, two semitones away at most, and tunes it.

```blood
let b = audio.band()
audio.note(b.strings([50.0f32, 57.0, 62.0, 65.0], 3.7, 0.4), 0.6)      // cello, two violas, violins
audio.note(b.flute(74.0, 1.4, 0.5), 0.8)
audio.note(b.low_drum(bar, 0.3), 0.6)                                  // below 0.5 it is soft and far
```

- The other names are `bow(.Bass | .Cello | .Viola | .Violin, midi, seconds, force)`, `horns`, `short`, `kettle` and `hand_drum`: `tools/api Band`.
- The file is `engine/audio/band.m4a`, 0.89 MB. `tools/build` puts it only into a game that calls `.band()` or a `sleeper_` function, or that needs such a game. It needs 14 MB of memory.
- It loads after the first touch, so it never holds the first picture. Until it is there, the synth plays the same notes: `File.or(recording, synth)`.
- `audio.phrase()` says that a phrase of the tune starts. The players take the place of the synth only there. The `sleeper_` functions call it.
- `tools/cuts --band <folder>` makes the file from `engine/audio/band.txt`. The source is VSCO 2 Community Edition of Versilian Studios, CC0 1.0. Its license
  was read in its repository on 2026-12-28: `https://github.com/sgossner/VSCO-2-CE`.
- A recorded note swells and is not one level. So hear a new part with `tools/listen --game ... --saved settings.sound=0`, and look at its loudness for each bar.

## Compare it with the real thing

```sh
tools/listen explosion --ref recordings/door.wav --out .build/x.png
tools/listen run.wav --from 12.3 --ref recordings/door.wav --ref-from 0.4 --seconds 1 --out .build/x.png
```

The picture has our sound on the left and the recording on the right: the wave, the spectrum, and the level of the low, the middle and the high part.
The table has the attack, the time of the fall, and the part of each band. It takes 2 s. Look at these in sequence:

1. **The attack.** A blow gets to its top in less than 5 ms.
2. **The fall.** The high part falls first and the low part last. When all bands fall at the same time, it sounds like a machine.
3. **The change.** `--times 4`: four blows must not have the same picture.
4. **The space before and after.** A blow with silence before it is louder than a loud blow.
5. **The low part on a phone.** A phone speaker gives almost nothing below 400 Hz: `skills/nullblood/references/sound.md`, "A small speaker".

The numbers find a fault. They do not say that a sound is good: a person must hear it.

## Hear it without a speaker

```sh
tools/build labaudio
tools/listen impact-metal --amount 0.8 --times 3 --out .build/x.wav   # WAV, spectrogram PNG, numbers
tools/listen music --song 2 --intensity 0@0,1@12 --seconds 24
tools/listen --game knell --play '4000 auto=1'                         # the sound of a real run
tools/listen all                                                       # a table
tools/listen --script docs/audio/reel.txt --out docs/audio/reel.wav    # the reel: most sounds and the three songs
node bench/audio/live.mjs; node bench/audio/cost.mjs                   # the audio thread in Chrome, the cost in Node
```

## How it works

- `Audio` writes a command buffer. The page sends it to the audio thread. That thread runs `synth.wasm`, the same module for each game, and calls the exports in `host/synth/audio.blood`.
- For a file, the synth asks by name (`nullblood_audio_wanted`). The page decodes it and gives 16-bit samples in parts of 32,768 frames (`nullblood_audio_give`).
- So nothing renders ahead on the page. A slow frame delays new sounds, but it cannot stop the sounds that play. `node bench/audio/live.mjs` measures this.
- After a slow frame, the sounds of the late ticks keep their distance in time.
- Audio starts at the first touch, click or key. State (loops, music, room) from before that is kept. The sounds of that first touch wait for the start (0.7 s at most). Earlier single sounds are lost.
- The page asks for the audio session `playback`, so the silent switch of an iPhone does not stop the sound.
- In the background the audio stops. At the return it starts again, or at the next touch if iOS refuses.
- `await nullblood.audio.measure()` gives the numbers of the audio thread. `load` is its CPU use in percent. The session record of `tools/serve` has them too.

## The shared sound of the demos

`engine/audio/bells.blood` has the bell family in D minor pentatonic. `pentatonic(step)` gives the note: 0 is D4, 5 is D5, -5 is D3.

| Sound | Use |
| --- | --- |
| `bell(midi, force, shine)` | A strike, an idol, a reward. `shine` 1 adds the octave. |
| `toll(midi, force, shine)` | One bell that rings many times. The body is always D3, and only a short upper note follows `midi`. |
| `win()` | The win cue of each demo: D4, A4, D5. |
| `star_burst(midi)`, `mend()` | A small break in glass, a small repair. |
| `drone(midi)`, `pulse(midi, force)`, `pluck(midi, force)`, `chord(notes, seconds)`, `brush(force)` | Parts of a score that follows the ticks of the game. `games/knell/voice.blood` is the example. |
| `SLEEPER_TUNE`, `SLEEPER_BASS`, `SLEEPER_CHORDS`, `heart(force)` | The song that Heartstitch and Slumberfell have in common: 8 bars of 4 seconds, with a heart beat on each bar. Only an end plays bar 8. |
| `sleeper_fight`, `sleeper_home`, `sleeper_rest` of `Audio` | The same song as a fight (each 15 ticks), at a good end and at a rest place (each 30 ticks). The first argument counts the calls. For `sleeper_home` it is 0 at the start of the end. |
| `Audio.sleeper_way(half, part, singer, full)` | The song on the way, for the band: call it each 30 ticks. `singer` is the flute, the high flute or the cellos. |
| `guitar(midi, force)`, `horn(midi, seconds)`, `glass(midi, force, low)`, `drum(force)`, `knock(force)` | Instruments of the synth. Some play in place of the band until its file is there. |
| `thud()`, `bell_crack()`, `bell_break()` | A miss, damage, the end. |
