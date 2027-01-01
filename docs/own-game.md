# Keep your own game

Your game is one folder, such as `games/pulse`, inside a copy of Nullblood. You keep that whole copy in a repository of your own, and update the engine in it whenever you like. This page uses `pulse`, the game from [Your first game](first-game.md). Put in the name of yours.

## Save it

In the `nullblood` folder, run:

```sh
git remote rename origin engine
git add games/pulse
git commit -m "Pulse, my first game"
```

The first line is only needed once. From now on Git calls our repository `engine`, which leaves the name `origin` free for yours.

If Git asks who you are, run the two `git config` lines it shows you, with your own name and email, and then commit again. Both end up in every commit, so if the repository is going to be public, use an email address you don't mind showing.

Whenever you have something worth keeping, run the same `git add` and `git commit` again, with a few words about what changed. If you also changed a file outside your game's folder, add that one by name too. Each commit is a version you can go back to.

If `git status` also lists `site/games.json`, an older `tools/new` added your game there. It doesn't need to be in that file yet. Look with `git diff site/games.json`: if your game is the only change, undo it with `git restore site/games.json`, and otherwise take out just that entry. If it's in a commit already, leave it: it does no harm.

You can stop here if the game only has to live on your computer. To keep it online as well, make a new, empty repository on GitHub, private if you like. Don't let GitHub add a README or a license. Then connect the two:

```sh
git remote add origin https://github.com/YOUR-NAME/pulse.git
git push -u origin HEAD
```

`HEAD` is the branch you're on, whatever its name is.

If Git asks for a password, GitHub wants a token there, not the password of your account. The easiest way around that is GitHub's own tool, [`gh`](https://cli.github.com): `gh auth login` signs you in once. Then run `git push -u origin HEAD` again. Once that has worked, a plain `git push` sends your newer commits.

Don't use the Fork button if you want your game to be private. GitHub keeps every fork of a public repository public.

## Get a newer engine

Commit your own work first. This shows what's new since your last update, and which names have changed:

```sh
git fetch engine
git log ..engine/main
```

If the list fills the screen, press Q to leave it. If Git doesn't know `engine`, look at `git remote -v`. If `origin` is our repository, rename it as in "Save it". If it's yours, as in a fresh clone on another computer, run `git remote add engine https://github.com/torybriggs/nullblood.git`. Then try again.

This brings it in:

```sh
git merge --no-edit engine/main
```

If Git says `CONFLICT`, stop there. [What's yours and what's ours](#whats-yours-and-whats-ours) says what to do for each file. Or go back to where you were with `git merge --abort`. If there was no conflict, check your game with the new engine:

```sh
tools/setup
tools/check
tools/test pulse
```

You're done when `tools/check` says `ok: check` and `tools/test` ends with `OK`.

`tools/setup` fetches a newer version of Blood if the engine needs one. `tools/check` finds code of yours that no longer fits. That will happen now and then: the engine is young, and when we rename something, the old name stops working. It can't check the commands in your own notes and scripts, so look there yourself. `tools/test` plays your recordings again. If you had to fix something, commit it the same way as before.

If you'd rather wait with the update, you can go back to where you were. Do it before you commit anything else. It throws away every change to a saved file that isn't in a commit, including any fixes you've made since the merge:

```sh
git reset --hard ORIG_HEAD
```

That works even if the update came with a newer Blood. The older one stays on your computer, and `workspace.blood` says which of the two a copy of the engine uses. There's one exception: if you've made the newer Blood your default, it refuses to work on the older engine. Then put the older version in front of each command, like `BLOOD_TOOLCHAIN=0.0.26 tools/check`. The first build after an update takes a little longer, because Blood doesn't share its stored results between versions.

If you work with an agent, you can also ask for all of this:

```text
Get the newest engine for my game, the way this page describes:
https://github.com/torybriggs/nullblood/blob/main/docs/own-game.md
If something breaks, fix it in games/pulse and leave the engine as it is.
```

## What's yours and what's ours

Nothing in an update touches the folder of your game, as long as none of ours has the same name. So keep everything there that you can: the code, the pictures, a `README.md`, a license if you share it, and an `AGENTS.md` with the rules for your agent.

A few files are shared, and an update can change them too:

- `site/games.json` gets a card for your game when it's [ready for the gallery](../skills/nullblood/references/ship.md). If Git reports a conflict there, open the file, keep both cards and delete the lines that start with `<<<<<<<`, `=======` and `>>>>>>>`.
- `package.lock` changes if you add another Blood package to your game. In a conflict, take the engine's version and let Blood add yours again: `git checkout --theirs package.lock`, then `tools/setup`, which gets the Blood that the new engine needs, then `~/.blood/bin/blood pkg lock`.
- You can change the engine too. Put that in a commit of its own. If we later change the same lines, that's the part you'll have to sort out. If it's a bug, please [tell us](../CONTRIBUTING.md) instead, and you'll get the fix with an update.

After a conflict, run `git add` with the name of each file you sorted out. Once they're all done, `git commit --no-edit` finishes the update, and you can go on with `tools/setup` and the checks.

Putting your game online? `tools/pack` takes the function names out of it, so keep the folder `.build/pack/names/` from that build. If a player sends you an error, [`tools/names`](publish.md#make-the-copy) needs it to tell you where the game stopped.

Your own files keep their names. Only the copy from `tools/pack` is different: there the program, the scripts and the folder `assets/` have a code in their names, so that a browser never mixes two versions of your game. Your code doesn't change for that, and the address of the game and the progress of your players stay the same. When you upload a newer version, [`--before`](publish.md#the-next-version) also keeps the files that a game someone is playing may still need.

Leave our games where they are, even if you never open them. The guides and the tests use them, so `tools/check` fails without them, and every update that changes one would give you a conflict. They take 23 MB, and `tools/test pulse` doesn't build them.

## Why you keep the whole copy

It would be nicer to have only your game in the repository. Blood can already load the engine straight from Git, and the rules and tests of a game run fine that way. But the tools that build the game for the browser, play it and take pictures of it expect it to be inside the engine's folder. Until that changes, you need the whole copy.
