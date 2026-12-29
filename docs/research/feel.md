# Game feel for Nullblood

Source: Second Nature (`threepointone/second-nature` @ 9535fcb, MIT): 139 patterns, the agent section and the playable level. Its numbers are start values, not laws. Targets: `docs/devices.md` (iPhone touch, desktop).

**Priority:** P0 = a demo that needs it does not ship without it. P1 = demo polish. P2 = later or one genre only. skip = no engine work (a rule for game design). `f` = frames at 60 Hz. The last column is from the source.

**Primitives (section 2):** CLK clock · EVT events · INP input · WIN time windows · MOV controller · COL collision · CAM camera · ANIM spring and tween · SHK shake · FX particles · MAT object tint · SFX sound · UI · HAR harness · RNG random · game = game code.

## 1. All patterns

| Pattern | What it does | Prim | P | Numbers |
|---|---|---|---|---|
|**Forgiveness**|||||
|Coyote time|Jump just after a ledge|WIN|P0|80–120 ms (5–7 f)|
|Jump buffering|Early press jumps on landing|WIN|P0|80–130 ms|
|Action buffering|Queue the next action|INP|P0|100–250 ms|
|Head corner correction|Slide past a ceiling corner|COL|P0|3–5 px at 16 px tiles|
|Ledge catch for dashes|Lift a dash over a lip|COL|P1|≤ 25% body height|
|Generous wall-jump reach|Wall jump when near|COL|P2|2–5 px; 80 ms|
|Stored platform speed|Keep platform velocity|MOV|P2|5–8 f|
|Small hurtbox, large pickup box|Favour the player|COL|P0|hurt 60–80%; pickup 130–200%|
|Mercy invincibility|No damage just after a hit|WIN|P1|0.5–1.5 s|
|Input leniency for special moves|Accept a rough motion|INP|P2|8–12 f per direction|
|Turn grace on grids|Early turn takes the corner|MOV|P2|1/3 cell|
|Lock delay|Landed piece can still move|WIN|P2|500 ms; 15 resets|
|**Movement**|||||
|Jump from height and time|Derive gravity from the jump|MOV|P0|2.5–4 body heights; 0.30–0.45 s|
|Variable jump height|Tap hops, hold leaps|MOV|P0|cut to 40–50%|
|Faster fall than rise|Weight and precision|MOV|P0|fall gravity 1.5–2.2×; cap|
|Hang time at the top|Extra air at the peak|MOV|P0|0.5 g below 15% launch speed|
|Quick start, quicker stop|Separate accel rates|MOV|P0|start .05–.12 s; stop .04–.08 s|
|Air control|Correct a jump|MOV|P0|60–100% of ground|
|Speed that carries over|Extra speed decays slowly|MOV|P2|0.5–1.5 s|
|A burst move|Dash or roll|MOV|P1|.12–.2 s; 3–4× run; freeze ≤ 60 ms|
|Early exits|Cancel recovery|MOV|P1|after active frames|
|Snap to slopes and steps|No small falls downhill|COL|P1|step ≤ 25% body height|
|Moves that chain|Moves link into flow|game|skip|each links to ≥ 2|
|Distinct surfaces|Ice, mud, water differ|MOV|P2|friction ≥ 2× apart|
|**Response**|||||
|Answer on the next frame|Visible change at once|CLK|P0|< 100 ms; action < 50 ms|
|Fixed-step simulation|Same jump on each machine|CLK|P0|60 Hz (120 fast); cap catch-up|
|Steady frames over pretty frames|Hold the frame budget|HAR|P0|16.7 ms; watch slowest 1%|
|Anticipate on enemies, not player|Slow foes, instant player|ANIM|P1|player 0–5 f; enemy ≥ 20 f|
|Never eat an input|Refusal for a blocked press|EVT|P0|< 100 ms|
|Shaped stick response|Precise small tilts|INP|P0|dead zone .15–.25; power 1.5–2|
|Newest direction wins|Last key wins|INP|P0|no delay|
|Hold to repeat|Move, pause, repeat|INP|P1|170 ms, then 50 ms|
|Late sampling for aim|Direct mouse look|INP|P1|no smoothing|
|Few verbs, deep use|Small control set|game|skip|2–4 verbs|
|**Impact**|||||
|Hit stop|Freeze both bodies on contact|CLK|P0|light 2–4, mid 5–8, heavy 9–14 f|
|Trauma-based screen shake|Camera kick that decays|SHK|P0|+.2–.5; −1–2/s; 2% width; 1–2°|
|Hit flash|Tint the struck object|MAT|P0|2–5 f|
|Knockback and recoil|Push away from the blow|MOV|P0|0.5–1 body in .15 s; recoil 1–3 px|
|Directional particles|Sparks follow the force|FX|P0|6–20; 0.2–0.5 s|
|Muzzle flash and big bullets|Strong, readable shots|FX|P1|flash 1–2 f; bullets 1.5–2×|
|Slow motion on the decisive moment|Time scale drop, then ease|CLK|P0|20–40% speed; 0.3–0.8 s|
|Marks that stay|Decals record the fight|FX|P1|≥ 200; fade oldest|
|Deaths worth more than hits|Bigger kill response|EVT|P1|2× hit stop|
|Layered effects on one event|Eye, ear and hand together|EVT|P0|3–5 layers; minor 1; same frame|
|**Animation**|||||
|Squash and stretch|Scale drawing, not collider|ANIM|P0|≤ 20–30%; back .1–.2 s|
|Follow-through|Lagging tail or cape|ANIM|P1|3–6 points; 20–40% per f|
|Ease everything|Curves, not linear|ANIM|P0|150–300 ms|
|Lean and tilt|Rotate to acceleration|ANIM|P1|3–10°|
|Strong key poses|Hold the contact pose|ANIM|P1|3–6 f|
|Idle life|Breathe and glance|ANIM|P1|extra after 5–10 s|
|Eyes that notice|Look at near things|ANIM|P2|3–6 body lengths|
|Landings and turns that cost dust|Ground answers the feet|FX|P0|3–8 particles; 0.3 s|
|Movement in the still parts|World sways|ANIM|P1|slow, low contrast|
|**Camera**|||||
|Look ahead|Show more in front|CAM|P0|10–20% width; .5–1 s|
|Dead zone|Small steps do not scroll|CAM|P0|15–25% each direction|
|Platform snap|Jumps do not bob the view|CAM|P0|ease .2–.4 s|
|Frame-rate-safe smoothing|1 − exp(−k·dt) follow|CAM|P0|k 5–12|
|Frame the threat|Keep danger in view|CAM|P1|player weight ≥ 60%|
|Camera zones|Bounds and zoom per room|CAM|P1|blend .4–.8 s|
|Reveal shots|Show the goal first|CAM|P2|1.5–3 s; skippable|
|Speed changes the lens|Wider FOV at speed|CAM|P1|+10–15°|
|**Sound**|||||
|A sound for every verb|Instant short sounds|SFX|P0|< 200 ms; no lead silence|
|Small random changes|Vary pitch and volume|SFX|P0|±5–10%; 3–5 versions|
|Rising pitch for streaks|Scale steps per pickup|SFX|P0|reset .5–1 s; cap 1.5 octaves|
|Music that follows the action|Fade layers on the bar|SFX|P2|fade .5–2 s|
|Duck the mix|Lower music for big sounds|SFX|P1|−3 to −6 dB; .2–.5 s|
|Play by ear|Warn by sound|SFX|P1|≥ 0.5 s|
|Silence before the storm|Cut sound before a big event|SFX|P2|0.3–2 s|
|In key and in time|Tune hits to the music|SFX|P1|1/16 note; < 80 ms|
|Meaningful vibration|Haptic per event kind|EVT|P2|click 20–60; hit 100–250 ms. Not on iPhone|
|**Fair fights**|||||
|Readable telegraphs|Unique wind-up|ANIM|P1|350–800 ms|
|The first shot misses|Ambush misses first|game|skip|1–2 shots or .5 s|
|The generous last sliver|Low health holds more|game|skip|last 15% holds 30%|
|Attack tokens|Enemies take turns|game|P2|1–2 melee, 1–2 ranged|
|No attacks from off screen|Hold fire outside play area|CAM|P1|0.5 s after entry|
|Aim help|Slow and bend near targets|INP|P2|speed 50–70%; 1–3°|
|Attack magnetism|Slide to the target|MOV|P2|1.5 body; 30–60° cone|
|Luck that feels lucky|Shuffled bag|RNG|P1|guarantee at ~3× wait|
|Adaptive pressure|Ease off on failure|game|skip|±20%|
|Risk pays|Bold play heals|game|skip|—|
|Enemies that ask different questions|One job per enemy|game|skip|4–7 types|
|Rubber banding with taste|Keep races close|game|skip|±5–8% speed|
|**Teaching**|||||
|Teach by placement|Level forces the lesson|game|skip|one idea at a time|
|Safe, then risky, then mixed|Grow each idea|game|P1|4 steps, 2–5 min|
|Show before you do|Demonstrate in view|game|P1|once, main path|
|A trail of breadcrumbs|Lead with coins and light|game|P1|one pull per view|
|Landmarks|Tall unique shapes|game|skip|seen from 70% of area|
|Consistent rules|Same look, same rule|game|P1|zero exceptions|
|Late hints|Nudge after failure|UI|P2|3 fails or 60–90 s|
|Lock and key, then return|Old wall, new door|game|skip|—|
|Shortcuts that fold the map|Loop back|game|skip|1 per 10–15 min|
|Room to play|Safe practice space|game|P1|first room|
|**Mastery**|||||
|Same input, same result|Deterministic control|CLK|P0|zero variation|
|Instant retry|Reset in place|CLK|P0|< 1 s|
|Close checkpoints|Retry only the hard part|game|P1|20–60 s apart|
|Rhythm in the layout|Even press beat|game|P2|.4–.8 s; 4–8 per phrase|
|Measure levels in moves|Gaps from jump metrics|HAR|P0|easy 60, normal 75, hard 90%|
|Simple to do, hard to perfect|Wide pass, narrow perfect|WIN|P1|200 ms; 50 ms|
|Optional harder path|Risk line with reward|game|skip|1 per 30–60 s|
|Tension and release|Calm after peaks|game|skip|2–4 min up; 30–60 s down|
|See yourself improve|Best time and ghost|HAR|P2|own best first|
|Loss you can win back|Recover dropped loot|game|skip|50–100%|
|Say why you failed|Show the cause|CLK|P1|0.3–0.6 s; skippable|
|**Reward**|||||
|Nested goals|Short, mid, long goals|game|skip|seconds to hours|
|Pickups that fly to you|Magnet, burst, note|MOV|P0|1.5–3 body; ≤ 0.3 s|
|Count it up|Roll the score|UI|P1|0.4–1 s|
|Fanfare in proportion|Three celebration sizes|EVT|P1|< 0.3 s, 1 s, 3–5 s|
|Surprise on top of the expected|Random extra|RNG|skip|5–15%; not for children|
|Secrets that pay for curiosity|Hidden rewards|game|skip|1–2 per level|
|Powers that change what you do|Upgrades add verbs|game|skip|≥ 50% of upgrades|
|Moments of excess power|Short dominance|game|P2|8–15 s|
|Choices with a cost|Pick one of three|UI|P2|1 of 3|
|Visible growth|World shows progress|game|P1|each session|
|End on a high|Strong final moment|game|P1|last 10%|
|**Interface**|||||
|Playing within seconds|No logos, one press|UI|P0|< 10 s to control|
|The bar that drains twice|Show the lost amount|UI|P1|wait .3–.5 s; drain .3 s|
|State shown on the character|Glow and posture as HUD|MAT|P1|checks > 1 per 10 s|
|Silhouettes first|Read the outline|game|P0|0.5 s at thumbnail|
|Contrast by importance|Player and threats stand out|MAT|P0|3 levels|
|Show the odds and the intent|Preview the result|UI|P2|damage, range, order|
|Undo where it is kind|Step back|HAR|P2|unlimited in puzzles|
|Menus with feel|Focus and confirm motion|UI|P2|< 150 ms|
|Safe to leave|Autosave and pause|CLK|P2|save each 1–2 min|
|Skip, speed up, turn off|Skip repeats|UI|P2|hold 0.5 s|
|**Everyone can play**|||||
|Remap every control|Actions, not keys|INP|P0|all actions (UI is P2)|
|Hold or toggle|No tired hands|INP|P2|per held action|
|Never colour alone|Add shape or icon|game|P1|2 signals|
|Reduce motion and flash|Sliders to zero|EVT|P0|≤ 3 flashes/s; 0%|
|Assist options without shame|Game speed, health, skip|CLK|P2|speed 50–100% by 10|
|Captions for all sound|Text for sounds|UI|P2|≥ 4% height|
|Readable from the sofa|Large text|UI|P0|≥ 28 px at 1080p|
|**Making it good**|||||
|Fun with grey boxes|Test the core ugly first|game|P0|day 1|
|Live tuning|One table, edit while live|HAR|P0|each feel number|
|Watch, do not explain|Watch new players|game|skip|5 per round|
|Slow it down and look|Single step, hitbox draw|HAR|P0|25%; 1 tick|
|Compare by switching|A switch per pattern|HAR|P0|each effect|
|Spend polish where time goes|Count actions per minute|HAR|P1|top 3 get half|
|One feeling as the judge|One sentence per game|game|P0|1 sentence|
|Keep the happy accidents|Ask before a bug fix|game|skip|—|

## 2. Engine primitives

104 of the 139 patterns use a primitive. The other 35 are game code or design rules. In this table, P0 = the harness and the first demo (Bell Warden) need it. P1 = Lamp Run and later demos need it.

**Determinism rules**
1. The simulation (S) runs at 60 Hz. It counts windows in ticks: `ticks = round(ms·60/1000)`. It reads no wall clock and calls no host math.
2. Presentation (P) reads the state and events. It never writes simulation state. It advances from tick time, so tick N gives the same picture in each run.
3. Each time layer (world, camera, fx, ui) has a scale in 0–256. Each tick adds the scale to an accumulator. At 256 the layer steps once. The step size stays constant. The renderer blends the last two states by the accumulator fraction. The harness captures at fraction 0. **A slowdown that is longer than a full stop of 2 to 4 frames must change the speed smoothly, and the picture must move in each tick.** Motion in one of three ticks looks like 20 fps: a player saw it as lost frames in Spire. The camera always moves in each tick.
4. Hit stop is a freeze counter on each actor. Windows of a frozen actor do not count down. Input is still recorded.
5. Simulation random has one seeded stream. Cosmetic random is `hash(seed, event tick, event index)`, so render rate cannot change it.
6. The simulation never reads the viewport, CSS px or the pointer. The host sends actions and a stick vector rounded to 1/127.

| Primitive | P | Parameters and defaults | Clock |
|---|---|---|---|
|**CLK** step and time scale|P0|60 Hz; ≤ 5 catch-up steps; freeze light 3 f, heavy 10 f, kill 2× hit; slow-mo 0.3 for 500 ms (30 f), ease out 200 ms; retry 500 ms|S|
|**EVT** event → cues|P0|`{tick,type,entity,pos,dir,strength}`; one table maps type to motion, FX, MAT, SFX, SHK, haptic; shake/flash sliders 0–1 here|S emits, P plays|
|**INP** actions|P0|pressed/held/released per tick; last press tick; one queued action, 150 ms (9 f); newest direction wins; record and replay|S|
|**WIN** timed windows|P0|coyote 100 ms (6 f); jump buffer 116 ms (7 f); mercy 1 s. Death, pause and use clear them|S|
|**MOV** controller|P1|h = 3 body heights, t = 0.35 s; g = 2h/t², v₀ = 2h/t; cut 0.45; fall g 1.7×; apex g 0.5× under 15% v₀; accel 0.08 s, stop 0.06 s, turn 2× accel; air 0.8|S|
|**COL** boxes and sweeps|P1|separate solid, hurt 70%, hit 110%, pickup 160%; corner nudge 1/4 body width; step up 25%|S|
|**CAM** follow and fit|P0|fit a fixed play area in any viewport (contain); extra space shows scenery; refit on resize in 200 ms; HUD anchors to safe-area insets. k = 8; dead zone 15% x, 20% y; look-ahead 13% width over 0.7 s; y moves on land (0.3 s) or fast fall; zones blend 0.6 s|P|
|**SHK** trauma|P0|add 0.2–0.5; drain 1.8/s; offset = trauma² × noise(tick); max 2% width, 1.5°|P|
|**ANIM** spring and tween|P0|squash (0.8,1.24) take-off, land up to 25% by speed, area ≈ 1, feet pivot, back in 150 ms; tween 200 ms ease-out; lean 6°|P|
|**FX** particles and decals|P0|hit 12, dust 5, kill 20; life 0.35 s; cone along `dir`; strong drag; shrink to 0; 256-decal ring|P|
|**MAT** tint and rim|P0|flash 3 f, object only; 3 contrast levels; state glow|P|
|**SFX** synth voices|P0|pitch ±7%, volume ±2 dB, 4 versions, no repeat; ladder [0,2,4,7,9,12,14,16] semitones, reset 0.8 s; ≤ 4 voices per id; duck −4 dB 0.3 s|P|
|**UI** text and bars|P0|28 px at 1080p, ≥ 12 CSS px on the small screen; safe margin 5% plus insets; bar ghost waits 0.4 s, drains 0.3 s|P|
|**HAR** harness|P0|one tuning table with units in names; a switch per pattern; single step; state JSON; event log; box overlay; input replay|S and P|
|**TCH** touch|P0|acts on pointer down, not on click; tap anywhere = main verb; relative stick from the touch point, radius 48 px, dead zone 0.15, power 1.5, follows the thumb; targets ≥ 44 px, hit area 8 px larger than the drawing; two thumbs, each pointer id alone; under 8 px of movement is a tap, not a stick move; taps use the same coyote and buffer windows (8 px values are Nullblood choices); no hover; no scroll, zoom, selection or callout; audio starts on first touch; cancel, resize or hide releases each action|host → S|
|**RNG** random|P0|one seeded simulation stream; shuffled bag; guarantee at 3× the expected wait|S|

**Haptics:** iPhone Safari has no `navigator.vibrate` ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate)). The switch-control workaround stopped in iOS 26.5 ([ios-haptics](https://unpkg.com/ios-haptics@3.1.1/README.md)). Do not depend on haptics.

The playable level uses these values at 60 Hz with 16 px tiles: run 2 px/f, jump 4.1 px/f, gravity 0.183 px/f², fall 1.7×, cut 0.45 (when rising faster than 1.4), coyote 6 f, buffer 7 f, corner 6 px, hit stop 6 f, trauma drain 0.03/f, camera 0.055/f, look-ahead 13%. It freezes the whole step; rule 4 is better. `pkg/motion` (closed-form spring, ease), `pkg/timeline` (exact ticks) and `pkg/audio` (synth) can serve ANIM, CLK and SFX.

## 3. Review checklist

**The harness must give:** state JSON each tick (player position, velocity, grounded, scale; camera position, shake; freeze, time scale; boxes; live particle count; `won`), an event log (tick, id, pitch, channels), a seed, input replay and a screenshot of any tick.
N is the value in the tuning table. It must be in the source range. A threshold with no source range in section 1 is our choice. **Method:** capture each tick for 60 ticks after each main event. Answer yes or no. Write `n/a` with a reason. A review agent cannot feel or hear the game: a person must play it too.

1. Does a press change the state at the press tick or the next, and the picture within 3 f?
2. Does each press, permitted or refused, log a sound event within 6 ticks?
3. Does a jump work N ticks after a ledge (coyote), and fail at N+1?
4. Does a press N ticks before landing (buffer) jump on the landing tick, and fail at N+1?
5. After death or pause, are there 0 jumps with no new press?
6. Is a tap apex ≤ 60% of a hold apex, and does a released buffered press give the short hop?
7. Is the hold apex 2.5–4 body heights, reached in 18–27 ticks?
8. Is the fall time back to take-off height ≤ 90% of the rise time?
9. On the ground, does run speed reach full in ≤ 7 ticks and zero in ≤ 5 ticks?
10. Does each hit freeze 2–14 ticks (kill ≤ 28), while particles or camera still move?
11. Does the struck object, not the screen, flash for 2–5 f?
12. Does each main event start ≥ 3 channels on the same tick?
13. Do 6–20 particles (dust 3–8) show within 2 ticks and end within 30 ticks?
14. Is shake ≤ 2% of width and ≤ 2°, zero again within 60 ticks, and zero at slider 0?
15. Is squash 10–30% with `sx·sy` in 0.9–1.1, back within 12 ticks, feet within 1 px?
16. When the player is still for 1 s, does the camera move < 1 px? At full run, is the player in the middle 60%?
17. On a jump onto the same height, does the camera y move ≤ 5% of screen height?
18. Do 3 equal sound events in a row have different pitches (not for signature sounds)?
19. Is there ≤ 1 slow motion in 30 s, at 20–40% for 18–48 ticks?
20. Are there ≤ 3 full-screen flashes in each second?
21. In a greyscale, blurred frame, does the player differ from the local background by ≥ 30% luminance?
22. Is each enemy wind-up ≥ 21 ticks, and each player start-up ≤ 5 ticks?
23. Is death to control ≤ 60 ticks, and load to control < 10 s with ≤ 1 press?
24. Does the same seed and input give the same state hash every 60 ticks, at 30, 60, 120 and 144 Hz render?
25. Does the stored replay reach `won`?
26. Does a replay made only from touch events reach `won`, and one from keys or mouse?
27. Is each touch target ≥ 44 CSS px and inside the safe area, with no important item under a thumb?
28. At 382 × 580 and 1920 × 1080, is the full play area visible and all text ≥ 12 CSS px?
29. With a resize in the middle of a replay, is the state hash equal to the run without it, with no reload?
30. After pointer cancel or a resize, is each held action released?
31. Does play touch cause no scroll, zoom, selection or callout, and is no information on hover only?

## 4. Demo concepts

Art and sound are procedural. Each starts on a tap, for audio. Names are not checked. 90 minutes each assumes that the primitives exist.

### 2D: Lamp Run
- **Verb:** hop. A small glowing lamp-keeper runs by itself on night roofs and lights each lantern.
- **Controls:** one thumb or Space or mouse. Tap for a short hop, hold for a high one.
- **Fit:** the player is at 30% of the width. The small screen shows ≥ 8 tiles ahead. 16:9 shows more roofs.
- **60 s:** 4 screens, 16 lanterns. Screen 1 is safe. Then gaps, then gusts and moths, then all together. A fast chain plays a rising tune. The last lantern brings the dawn.
- **Feel:** coyote, buffer, variable jump, corner nudge, squash, dust, look-ahead, platform snap, magnet sparks, pitch ladder, growing light.
- **Proof:** a solver checks that each jump is ≤ 90% of the reach from MOV. A stored replay lights all 16 lanterns.

### 3D: Moon Garden
- **Verb:** roll. A polished brass orb rolls on floating stone paths under a low moon.
- **Controls:** drag with one thumb (relative stick), or WASD, arrows or mouse drag. The camera and the ramp jump are automatic. The camera yaw is fixed, so the stick maps to world axes.
- **Fit:** portrait moves the camera up and back, so the next shrine stays in view. 16:9 looks lower and wider.
- **60 s:** wake 6 stone shrines, take one ramp jump, open the gate. A fall returns you to the last shrine in < 1 s.
- **Feel:** ease, FOV with speed, camera spring and look-ahead, roll sound by speed, hit stop and chime on wake, dust, shake on landing.
- **Look:** HDR, metal and wet stone materials, soft shadows, bloom, fog, glowing petals. Simple physics (sphere on boxes and ramps) keeps the time for light.
- **Proof:** a path graph links start, shrines and gate. An autopilot follows its waypoints, and its recorded input reaches `won`.

### Best idea: Bell Warden (recommended)
- **Verb:** strike. One button, no aim. A warden stands below a great bell and hits falling stars back into the sky.
- **Controls:** tap anywhere with either thumb, or Space, or click.
- **Fit:** bell and ring fill a square at the centre. Portrait adds sky above, 16:9 adds sky at the sides. Arrival ticks do not change.
- **60 s:** stars fall on a musical beat, from one side, then three. A strike hits each star that is in the ring around the bell, from each side. A hit in a 200 ms window plays the next note. A 50 ms window is perfect and lights a constellation. A miss cracks the bell; three cracks restart at once. The last star of a long phrase gives slow motion. The sky keeps the drawing of your hits.
- **Feel:** hit stop, trauma shake, flash, directional sparks, squash, knockback, slow motion, telegraph by light and tone, notes in key, marks that stay, 200/50 ms windows.
- **Why:** clear in ten seconds; most impact and sound primitives; no hard collision; the hits make the music.
- **Proof:** the seed gives each arrival tick. A test checks that the gap between arrivals is more than the strike recovery. A bot that strikes at each arrival tick reaches `won`.

**Build order:** Bell Warden (proves CLK, EVT, TCH, fit, SHK, FX, SFX), Lamp Run (MOV, COL, follow camera), Moon Garden (3D renderer).

**Not verified:** no value here was tested in Nullblood. The three Blood packages were read from their READMEs only. Haptics come from web sources, not from a test. Touch values and layouts were not tried on the phone.
