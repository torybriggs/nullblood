# Likeness: a model that must look like its concept

Contents: when, what it gives, the angle, the concept, the marks, the loop, what the squares do not show, the colors, views that do not agree, when to stop, common faults.

The method: draw the concept from eight sides, put the same squares over the concept and the model, and change the model until each landmark is in the same square.
It comes from Evan Furniss (@EvanFurniss, https://x.com/EvanFurniss/status/2137652826583322942), who used 8 to 10 hours of agent work for one character.

## When

| You have | Do |
| --- | --- |
| A face or a body that the player sees near, and a concept that a person likes | This method |
| A prop, a building, a stone | `model.md`, "The loop". Four sides are sufficient |
| A person who is small on the screen, or one of many | `characters.md`: `Cast`, and a simpler style. The player does not see 5 mm |
| Folds, hair or a face with fine forms, and a person who can shape them | Blender (`model.md`). `tools/blender x.glb --ref FOLDER` compares in the same way |
| No concept, only an idea | Make the concept first. Without a target the squares say nothing |

## What it gives

**The concept from eight sides, and the comparison after each build, do most of the work. The grid adds the correct profile.**

We tested it one time. Two agents repaired the same bad head, a doll with balls for eyes, from the same concept, with 12 builds each. One had this tool. The other one put the concept and the model side by side, with no squares.

- In about 20 minutes or less both dolls became a head that you believe. So make the concept from eight sides also if you do not use the squares.
- Two judges that did not know the method both chose the one from this tool, and both were only "medium" sure.
- The outline was better: 2.8 % different from the side, and 5.7 % for the other head after a move. That head stood 18 mm too far back, and its agent did not see it.
- **It was not faster**: 20 minutes, and 14 for the other agent. The large forms were right after two builds. The eyes and the lips took the rest, and the squares did not help there.
- The face was not clearly better: the judges did not agree about the eyes, and both liked the ears of the other head more.

So use it for the places and the proportions, and stop with it early. Use the time for the face, by eye.

## The angle

**Do not trust the angle of a concept picture.** Image tools often turn a head too little: in our first test the picture "45" was drawn from about 27 degrees, and "315" from about 330.
A model at 45 degrees can never match such a picture, and each repair for it makes the front and the side worse. So mark three landmarks or more in each diagonal view.
`tools/model` finds the real angle from them, says it, and turns the model to the same angle.

## The concept

Any image tool can make it. Ask for one figure from eight sides: 0 is the front, at 90 the nose points to the left edge, at 180 you see the back, at 270 the nose points to the right edge.

- Four views in one picture agree better with each other than eight pictures. Give the first picture to the tool when it makes the second one.
- A body stands in an A pose: the arms a little away from the body, the feet a little apart, nothing in front of anything. No cloak and no tool in the hand: make them later.
- A face needs its own pictures of the head and the shoulders. In a picture of the full body it has too few pixels.
- "No perspective, a camera with a very long lens at the height of the eyes. The same height of the crown, the eyes and the chin in all views. Even light from the camera."
- "A flat, plain, light gray background. No floor, no shadow, no text, no lines. Free space around each figure." The tool finds the outline from this background.
- "Large clear planes, few small details, no loose hair." A form that you cannot build is not a good target.
- Describe the person with your own words: age, form of the nose, the chin, the hair, the clothes. No name of an artist, a studio, a game or a real person.

Give the files their angles as names and put them in one folder: `0-45-90-135.png` for four views in a row, or `0.png`, `90.png`. Only the front and one side are sufficient for a start.
A concept is a working file: keep it out of the game, and note where it comes from.

## The marks

`smith` is here the name of your model. `tools/model smith --ref FOLDER` first makes the concept with a ruler in pixels. Read the places of the landmarks there, and write `marks.json` in the folder:

```json
{
  "heights": { "crown": 1.75, "chin": 1.5 },
  "0":  { "chin": [200, 590], "nose": [200, 477], "eye": [244, 433], "ear": [302, 470], "ear_right": [98, 470] },
  "45": { "nose": [495, 478], "eye": [545, 433], "ear": [659, 470] },
  "90": { "nose": [788, 478], "eye": [843, 433], "ear": [970, 468] }
}
```

- `heights` gives the scale: two landmarks and their heights in the model, in meters. Decide them one time and do not change them. If you change the scale to make a number better, the squares lie.
  Of these two marks only the row counts. For the front of the chin, mark another point, such as `jaw`.
- The outline gives `crown` (its top) and `sole` (its foot) with no mark. So a full body needs only `{ "heights": { "crown": 1.75, "sole": 0 } }` for a start. A head needs `chin`: mark it in each picture file that shows it.
- Mark points that you can find again: the tip of the nose, the center of the eye, the end of the mouth, the center of the ear, a shoulder, an elbow, a knee. A name is for the left side of the figure, and `ear_right` is the same thing at the right side.
- The middle of the outline is x = 0 in the front view and z = 0 in the side view. `"axis": 199` in a view gives another pixel for it.
  A knot of hair or a thing on the back moves this middle away from the middle of the head. So take z from the report, not from your idea of where the head is.
- `"flip": true` in a view turns a picture that looks the wrong way.

The tool then gives each landmark in meters. **Write these numbers into the model.** This is faster than to move a nose until it looks right.

## The loop

1. `tools/model smith --ref FOLDER` makes `.build/model/smith-turn/all.png` and one large picture for each angle, such as `90.png`: the concept, then the model with the outline of the concept over it. A ring is a landmark, at the same place in both.
2. If the report says `The whole model stands 18 mm too far back`, move all of it and build again. Before that, each square is wrong and you repair a nose that is right.
   Then repair in this order: the large masses (skull, jaw, neck, shoulders), the places of the landmarks, the outline, then the forms inside it (lids, lips, the planes of the cheek), and the colors last.
3. Open `90.png` and `0.png` large. Write the three largest differences with their squares: "the nose ends in E10, and in the concept in D10". Repair them together, and build one time.
4. Look at the diagonal views each second or third time. They show the cheek and the brow, which the front and the side hide.
5. When the outline is near, use `--part 1.48-1.7`: only what is between these heights, larger. Without it a face with shoulders has about 300 pixels.
6. Look at the pictures with no lines each time: the next section. Repair a form that is wrong before you move a landmark by 3 mm.

What the report says:

- `outline 6.4 % different`: how much of the outline between the two heights is not the same, and in which squares the model has too much or too little.
  It is only for the outline. A model with a good outline can have a bad face, so this number does not decide that a face is good.
- `row 10  y 1.590   x -0.095 (-0.090) to 0.094 (0.090)   z ...`: the edges of the concept at this height in meters, and of the model in brackets. Write the first numbers into the model.
- `0 and 180 of the concept: 3.4 % different from each other`: the same number for the concept and itself. Below about half of it, a better number means nothing.
  A diagonal view has no such number. If the front and the side are good and 45 stays at 14 %, the concept does not agree with itself there. Do not repair the model for it.

## What the squares do not show

The outline and the rings show where a thing is. They do not show its form. In our first test each eye was near its ring, and it was a white ball that stood out of the head.
After each build open the picture with no lines for each view of the face: `0-plain.png`, `90-plain.png`, and `45-plain.png` if you have that view. Look at these things one by one, first in the concept and then in the model:

- **The eye.** How much white do you see? The upper lid covers a part of the iris, and the lower lid touches it. In the side view the eye is behind the brow and behind the bridge of the nose, and only a wedge of it shows.
- **The brow and the socket.** The eye lies in a shadow. If it has no shadow, the socket is too flat.
- **The nose.** The sides of its bridge, the wings, and the dark underside.
- **The mouth.** The dark line between the lips, its ends, and the form below the lower lip.
- **The planes.** Where the cheek turns from the front to the side, and where the jaw turns below. The light changes there.
- **The edges between two materials.** The line of the hair, the rim of a collar: a clean, thick edge, or a thin and torn one.
- **The look as a whole.** Is it the same age, the same mood, the same person? Say it in one sentence for the concept and one for the model.

## The colors

- Paint the brows, the lips, the line of the hair and the soft shadow below the cheek with surface code in the space of the model: `m.code` (`model.md`, and `shaders.md` for the code). In our test this gave more likeness than any change of the form.
- Dark skin with a low roughness gets a gray veil from the sky. A roughness of about 0.9 keeps its color.
- The tool lights the model with a sun from one side, and the concept has even light. So compare the colors on the sides that the sun reaches, and then look at the model in the light of the game.

## Views that do not agree

An image tool does not draw one object from eight sides. It draws eight pictures that look alike.

- The front and the side decide. The front gives x and the height, the side gives z and the height.
- `45 is really drawn from about 26.5 degrees (20.5 to 34.5)`: see "The angle". The two last numbers say how sure it is with a fault of about 1.5 pixels in your marks. It needs landmarks that the front and the side also have. `"from": 27` in a view gives the angle by hand.
- `The views differ by 10 mm for "nose"`: look at the marks first. If they are right, obey the front and the side, and use the other view only for the form.
- If the front and the side do not agree about a height, make the pictures again. It costs a minute, and a model that obeys two pictures at the same time costs hours.

## When to stop

- Stop with the outline when each landmark is in its square and the number is near the one of the concept itself.
- Stop when two rounds change less than you see at the distance of the player. Look at the game, not at the squares.
- If three rounds do not repair a part, the way to build it is wrong. Use another shape for it, or a Blender file.
- Then a person looks at it. A likeness is a judgement, and no number here gives it.

## Common faults

| You see | Cause |
| --- | --- |
| `has 3 figures side by side, and its name says 4` | Two figures touch, or the background is not plain. Cut the picture, or make it again |
| The orange outline has pieces of the background, or it has holes | The background has a floor, a shadow or a color of the figure |
| The model is too small in all squares | `heights` are not the heights of the model: the chin is not at 1.5 m |
| `270 looks the same way as 90` | The picture looks the wrong way: `"flip": true` |
| `The landmarks of 135 do not decide its angle` | Too few marks, or marks near each other. Do not repair the model for this view |
| The nose is right in 90 and wrong in 45 | The angle of 45 is wrong: give it more landmarks |
| All squares are right, and the face is dead | The forms inside: the lid over the eye, the shadow below the brow, the line between the lips. See `characters.md` for a face that moves |
