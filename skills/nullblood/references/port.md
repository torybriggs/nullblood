# Port a game to Nullblood

Contents: decide, the order of work, data, prove that the rules are equal, compare the picture and the speed. The source of these rules is the port of Afterglow
from TypeScript and three.js (`docs/afterglow.md`).

## Decide first

Write this in `docs/<game>.md` before you write code:

- What must be equal: the levels, the numbers of the movement, the picture, the sound. What can be new.
- What you can use. Code and data have separate licenses. Take only what the license permits, and write the source down.
- Never change the original project. Read it, or copy it to a scratch folder.
- What Nullblood does not have and the original needs (ask `tools/api`; the limits are in each page). Choose the replacement now.

## The order of work

1. **One thin slice through all parts**: one level, one enemy, the true controls, a plain picture, a play script. It must run in the first part of your time.
2. **Data**: a converter script reads the original files and writes the `.blood` file for the rules and the files for `assets/`. Test the numbers of its result: how many
   walls, enemies, pictures.
3. **Rules**, one system at a time, each with a test. Copy the numbers of the original, not your memory of them. Its rate can be different from
   60 steps a second: convert each speed and each time, or run its step inside the tick with a counter.
4. **Picture**, then **sound**, then the title, the end and the phone controls.
5. All levels, one after the other. Each one gets a full run as a play script.

Give each system its own file. More than one agent can then work at the same time, in worktrees, and one agent joins the branches.

## Prove that the rules are equal

- If the original can run without a screen, record its state at each step for fixed input (a golden run). Run the same input here and compare each number.
  With `f64` and the same order of operations the results can be equal to the last bit.
- If it cannot run, take numbers from its code: the time to cross a room, the height of a jump, the shots to win. Write each as a test.
- Each level has a bot or a play script that completes it from start to end. A later change that breaks a level then fails a test.

## Compare the picture and the speed

- Make side by side pictures of the original and the port at the same moment, from the start of the work. A player who knows the original sees a difference at once; you must see it first.
- Measure from the first slice, in Safari also. In Afterglow a slow look came late, and its repair cost more than a fast start.
- A richer picture costs time. When the port is slower, say which part is the picture and which part is the engine.
- Compare in one page and one hold of the GPU, at the same picture size (`performance.md`).
- Do not write that the port is better without the table of all measured cases, also the lost ones.
