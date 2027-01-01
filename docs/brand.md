# The brand of Nullblood

Read this before you change a page, a picture or a word that a visitor sees. `site/style.css` has the values. This page has the rules.

**The idea.** Blood of the type Rh-null is so rare that people call it golden blood. And [Blood, the programming language](https://blood-lang.org), has no null value. So one drop holds
both: an empty mesh, and full gold. The headline is "Games with a pulse.": short, alive, and true for the games and for the names from blood.

## The sign: the cut

A drop, divided by one straight cut. The upper left part is what a person writes: the mesh, the code. The lower right part is what comes out: gold, the world.

- The two paths are in `site/index.html` (`.logo`). `host/sign.js` has them for scripts, and `host/index.html` for the load screen.
  `tools/icons` makes the icons and the preview picture. The large drop is a real 3D scene of the engine: `games/drop`.
- On the gallery the drop is live. Its opening tells the story: nothing, then the mesh, then the gold. A finger turns it, and a tap makes a ripple.
  Its pictures are in `games/drop/assets/`. They show with less motion, without WebGPU, and if the drop is not ready in 0.9 s.
- On night, wine and pictures: upper part skin, lower part gold. On white: upper part blood, lower part night.
- The smallest width is 14 px. Leave free space of a quarter of its width on each side.
- It moves in one way: the two parts go away from the cut and come together again. That means "wait".

## The cut in pictures

One line of 45 degrees divides a picture of a game. **Upper left is what is written: the mesh. Lower right is what comes out: the world.** Never the other way around.

- **The mesh is real.** `tools/mesh <game>` repeats the draw calls of the game and draws the edges of the same triangles, from the same camera, at the same tick.
  Do not paint a mesh, and do not use one from another program. The number on the picture is the number of triangles in the drawing. `--without` leaves out plants,
  and then they do not count. `--light` makes a line as bright as the light on its surface, so a dense face shows its form.
- The line goes through the most important thing in the picture, so a person sees one object in two states. `cut` in `site/clips.json` is its place.
- Lines are skin on night. In the gold part of a page they are print on gold, like ink. The line between the two sides is white on a label, gold on a picture that you can drag,
  and the ground itself in the gold part.
- It moves in one way: along the horizontal, in 0.9 s, with `transform` only. The mesh goes away, and then the clip plays. At the end of the clip it comes and goes one time with no
  pause: it hides the jump to the start. In a row, the cut on the right goes 0.8 s after the one on the left.
- With less motion, or when the browser refuses a clip, the mesh has only the upper left corner.
- **Few places**: the live pieces, the jump in the label of the skills, the four large labels, the part about how AI builds the games, and pairs of pictures on `site/engine/`. Not on small labels, headings, bar codes, the footer or the page with
  the speed tests. If all things have the cut, no thing is special.

## The live pieces

Five things on the gallery are real 3D scenes of the engine that answer a finger, and one is a 2D scene. They are in two programs, and `mount` in `games/drop/assets/mount.js` puts one on a page.

- **The drop** (`games/drop`) is the sign, at the start of the page. At the end of the page it comes back, full of gold.
- **The head** (`games/head`) is the sleeping giant of Slumberfell, from the same distance field as in the game. The page makes its mesh when a
  visitor comes near. The cut goes through the finger, and gold holds the broken stone together.
- **The jump** (`games/leap`) is in the label of the skills. One tap starts the same small jump two times: a plain box, and a drop with the patterns of `skills/second-nature`.
  It is a flat picture that shows a guide, so the rules below about the object and the words are not for it. Make its still with `tools/shot leap --built --shots 60 --size 840x460 --draw 40`: its springs need the frames before.
- **The swarm** (`games/clot`) is in the section of Platelet: the null sign, a closed ring with the slash through it, made of platelets. A finger tears a gap, and they close it.
- **The vial** (`games/vial`) is in the section of Tincture: one object that gets a new finish at each tap. The sections are wide and tall on purpose, so they do not look like two equal boxes.
- **Two programs.** `games/live` has the drop, the head and the jump. It loads with the page, so nothing with `nullblood.r3d` goes in it: the drop must be ready in 0.9 s.
  `games/systems` has the swarm and the vial, with the 3D scene, the particles and the effects. It loads only after the opening of the drop and when a visitor comes near, and never for a browser that saves data.
- These two have an opaque picture with the color of their section at the border: night, and wine. The page hides the last difference with a mask.
- A piece does at least three of these: it is a real object, it answers a finger, it tells the idea (nothing, the mesh, then the gold), it proves what the engine can do.
- The cut stays on the object. One side is always a mesh, and one side is always the world.
- It has no words, and it takes no tap or scroll from the page. It draws only while a part of it is on the screen, and it gives its memory back when it is far away.
- Its still shows with less motion, with a browser that saves data (not the first drop), without WebGPU, and if the piece is not ready in 0.9 s. After a change of a piece, make the still again with `games/drop/still.mjs`.
- Limits for each piece: 2 ms of GPU time on the Mac, no late frame while it starts, 150 KB more to download. For `games/systems` the goal is 400 KB (gzip) for both pieces together, because the engine is in it a second time.

## The label of the skills

`site/skills.json` has the words, and `tools/lib/parts.mjs` makes the cells. Each cell is a link to its guide. A skill has a picture only if the picture shows what the skill does, and it is our own: no concept, no decoration.
The two models of the smith have the same camera and light. The run comes from `tools/motion ... --page`.

## The documentation

`tools/docs` makes the pages from the Markdown of the repository. A reader stays long, so these pages are quiet: one white sheet, night only for the bar and the code.

- No label and no cut on these pages, only the sign in the bar. Gold is the way to the next page.
- In code, a word of the language is heavy, a value that a person can change is gold, and a comment is `#E5C9BF`. No other colors.
- In a change, the new lines have a light ground and a plus. The old lines are pale, and the copy button leaves them out.
- The text comes first, then the picture. Each table and each block of code scrolls in its own box, never the page. All of it works without JavaScript, except the search and the copy buttons.

## The word

`null` is thin (weight 300) and `blood` is heavy (900). Face: Anybody, width 118%, small letters, no space. In a sentence, write Nullblood.

## The label

Each game is a label of a blood bag. White paper, black lines of 2 px, and always in this order: picture, name, type (3D or 2D, in red), genre (in red), one sentence,
bar code, and the gold field with the action. The bar code is a real Code 128 of the name (`site/barcode.js`). The engine has the largest label.
Use a label for a thing that a person can take: a game, a scene, four numbers, the engine. Do not put normal text in one.
The page shows few games, so each picture must be good at a large size: one clear subject, with light on it. The lives or the score of a game can stay. The instructions of a demo cannot. `site/clips.json` has the moment of each clip.
With `clean`, the clip has no words and numbers. With `crop`, it is nearer.

The label **Now make yours** (`site/parts/start.html`, `.kit`) gives the engine itself. It is on the gallery and on the page about the engine, always on gold. It is one file, and `site/start.json` has its commands.
The address of the repository comes from there too. It has a black line around it, because its gold field would go into the gold ground.

## Colors

| Name | Value | Use |
| --- | --- | --- |
| night | `#1E0509` | The ground of the pages and of the load screen |
| wine | `#7A0F1E` | The light behind the live pieces, and the flat ground of the section of Tincture. The focus line on white |
| blood | `#C4122F` | The ground of the large labels, the type on a label, our bar in a chart |
| gold | `#FFC24A` | What a person can press. The ground of the part about how AI builds the games |
| skin | `#FFF1E8` | Text on dark |
| print | `#0C0C0C` | Text and lines on white and on gold |
| paper | `#FFFFFF` | Labels, lists and charts |

- A page changes its ground from part to part: night, blood, wine, white, gold. Do not put a border or a shadow around a part.
- For small text, use only these pairs: skin or gold on night and wine, white on blood, print on white and gold, blood or wine on white.
  Gold on blood has a contrast of 3.8, which is too low.
- **Red is only the brand. In a game, gold is good and ember red `#E2503A` is danger.** So the pages can be red, but the host, the menus and the editor are not.
- Color never says a thing alone. A bar that misses its target also has stripes and the word "over".

## Faces

- **Anybody** for the name, the headlines and the labels. A headline: width 112%, weight 750. A label: width 62%, weight 900, capitals.
- **Instrument Sans** for all other text, 16 px or larger. Notes in a small label can have 14 px.
- Both are in `site/fonts/` with the license OFL. The pages load nothing from another host. The host of a game uses the face of the system, because it must start at once.

## Words

This is for the site, the README and each other text that a visitor reads. It is natural English, not the plain style of our documents and commits.

**How it sounds.** A person who made these games shows them to a friend. Relaxed and exact, a little dry, proud of a detail, open about what does not work.
Use contractions, idioms, and sentences of different lengths. Read the page aloud from top to bottom: each line can be good alone while all of them have the same rhythm.

| Not this | This |
| --- | --- |
| Small demos to try. | Demos to poke at. |
| The software that draws our games, moves them and plays their sound | It draws the games, handles the physics and makes the noise. |
| 99 of 100 pictures took this long or less | 99 out of 100 frames took no longer than this |
| This address is not secure, so the browser cannot draw the games. Open the page with https. | This address isn’t secure, so the browser won’t run the games. In the address bar, change http to https. |

**Habits that sound like a machine.** Two short sentences in each line, one after the other. Three things in each list. "Not just X, but Y." "No X, no Y, just Z." A question with its own answer.
A clever last line. Long dashes. Text that says how honest it is. Words such as dive in, seamless, unleash, crafted, powered by, experience and journey. Excitement with no fact behind it.

**Rules**

- **Each heading, sentence and button must make sense to a person who sees the page for the first time.** They do not know our games, Blood, WebGPU or our words.
  A joke is good only if the plain meaning is clear without it. Do not explain a word that each visitor knows, such as "game".
- **A card says what a game is made of, not what the player does.** `genre` is the normal name of the genre, 18 characters or less. `pitch` has the two to four engine features that make this game
  what it is, 90 characters or less, so it fits on the label of the app. Each feature is in the code of that game and on at normal quality. What fits ten cards says nothing: choose what is special.
  Use the normal name of a feature, or plain words if few people know it: "light that bounces off the walls", not "GI". A demo has the feature first, then what a tap does.
- Each page links to [Blood](https://blood-lang.org) one time in its text, at the first mention, and one time in its footer. The words say that it is a programming language.
  No such link in a game, on a game card or on the drop. Do not say that the Blood project made or approves Nullblood, and do not use its logo.
- AI agents built the engine and the games. Say so, and never let a line suggest that a person wrote them by hand.
- A button says what happens: "Play Slumberfell", "About the engine". Not "Get started" or "Learn more".
- A number has a source and its machine. A weak result stays on the page. Never "best", "first", "AAA" or "blazing fast".
- Do not give the name of another game. The names of rivals are only in a measurement.
  The title of a source keeps its true name, also when it has the name of a game.
- Say "a modern iPhone", not the model.
- Use they/them for people.

## Names of the large systems

Two systems have a name of their own, because a visitor can remember them and a page can show them. Both come from the idea of the brand: blood, gold, a label.

| Name | What it is | Why this name |
| --- | --- | --- |
| **Platelet** | The particle system | Platelets are the smallest cells in blood, and one small drop has some hundred thousand of them |
| **Tincture** | Shaders and special effects | In heraldry, a tincture is what covers a shield: a color, a metal such as gold, or a pattern. It is also a small bottle with a label |

- The first time on each page, say what it is: "Platelet, the particle system". A heading with the name alone says nothing to a new visitor.
- The names are for people: the site, the README and the headings of the guide. The code keeps its plain words (`nullblood.fx`, `Puff`, `look`), and a search for "particles" or "shader" must find the guide.
- In the gallery the name is heavy and its explanation is thin, as in the word mark.
- No other part gets a name without a reason of the same weight. If each part has a name, no name helps.
- The rules for words and pictures of this page apply: no blood that drips, and each number has a source and its machine.

## Do not

- Do not fill the sign with one color, turn it, or close the cut.
- No blood that drips or splashes, no needle and no hospital cross. It is a label and a mineral, not a horror film.
- No gradient in a word, no glass, no glow around a button.
- No picture of a game that the game does not draw.
