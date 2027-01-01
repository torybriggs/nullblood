# Finish and ship a game

1. `tools/check`, then `tools/test <game>`. Both pass. Then `tools/screen <game>` and `tools/hunt <game>`: repair each true fault, and write the others in your report.
2. Do the list "A game is ready when each line is true" in `../SKILL.md`. Write the open points in your report.
3. **The still.** `tools/build <game>`, then `tools/still <game>`. The page shows it while the shaders compile.
4. **The clip.** Record a good run: `tools/play <game> --script games/<game>/plays/win.play --video .build/run.mp4`. Then `tools/clip <game> .build/run.mp4 <second>`. When the look of a showcase game changes, put its play in `site/clips.json` and use `tools/pictures <game>`: it makes the stills, the clip, the README picture and the gallery pictures again.
   It makes six silent seconds and a poster in `site/media/`. Look at both. They show the play, not the title.
5. **The card.** Add `id`, `name`, `verb` and `pitch` to `games` in `site/games.json`. The `id` is the folder. For the words of `pitch`, read "Words" in `docs/brand.md`. A small scene goes to `lab`. `off` has the games that wait for their return to the page: move the line to bring one back.
   A game with no card is not in the gallery. It keeps its `package.blood`, so `tools/prove` builds and tests it.
6. **The review.** A model that did not write the game reads the rules and looks at the captures. Give it the files, not your opinion.
7. Commit on your branch, in small steps. `git add` the media too.
8. **The proof.** `tools/prove` checks, tests, builds and plays all games, and compiles their shaders. Several agents in worktrees of one repository merge with
   `tools/merge <branch>`: it runs the proof in a worktree of its own, and `main` changes only after a pass. Branches that wait are proved together. After `REFUSED`, merge `main` into your branch, repair, and try again.
9. **The page.** `tools/publish` builds the gallery, and `tools/serve 5230` shows it. Open `/<game>/` one time.
10. **The report** to the person that you work for: how to open the game, two or three captures, a clip, how to play it, what is weak, and what you did not verify.

A copy for a web server: `tools/publish`, then `tools/pack`, and `tools/gpu --share tools/pack-check` tests it in Chrome and Safari. The person that you work for decides if it goes on a server: `docs/publish.md`.
The games in this copy have no function names, so a report of a fault says `function 812`. Keep `.build/pack/names/` with the copy: `tools/names <game> < report.txt` gives the names.
