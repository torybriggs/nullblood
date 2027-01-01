# Nullblood

![The Nullblood sign, and a drop of blood that is half wireframe and half gold](site/preview.png)

Nullblood is a 2D and 3D game engine for the browser, written in [Blood](https://blood-lang.org). It compiles to WebAssembly, draws with WebGPU, and comes with 10 games you can play and take apart.

AI agents wrote almost all of it: the engine, the games, the tests and most of these docs. That's also who it's built for. An agent can write a game here, play it from a script, look at any frame, and find the exact step where something broke. You can do all of that by hand too.

The docs are at [torybriggs.dev/nullblood/docs](https://torybriggs.dev/nullblood/docs/). They start with a small game that you make yourself, one change at a time.

![Six of the games: Slumberfell, Heartstitch, Afterglow, Lantern Yard, Aurochs and Smelt](docs/games.jpg)

> [!WARNING]
> This is an early version. Names and file formats still change without notice, and so does Blood itself. Please don't build anything on it that you can't afford to fix later.

## Get started

Paste this into your coding agent:

```text
Set up Nullblood from https://github.com/torybriggs/nullblood and read its skill.
```

Or do it yourself in a terminal:

```sh
git clone https://github.com/torybriggs/nullblood.git && cd nullblood
tools/setup
tools/start gilt
```

`tools/setup` tells you what's missing, then installs it: LLVM from Homebrew (the big one, about 2 GB on disk), Blood 0.0.26 in `~/.blood`, and one npm package. On Linux you install LLVM yourself: `tools/setup` prints the command for apt, dnf or pacman and stops, and you run it again afterwards. It never uses sudo, and if you already have another version of Blood, that stays your default. Run `tools/setup --look` to see the list without installing anything. `tools/start` builds a game and opens it in your browser. Leave it running while you work: when you save a file, the page updates. Swap `gilt` for any other folder in `games/`. Besides the 10 games, it holds smaller examples such as `kite` and `claim`, and test scenes, which mostly start with `lab`.

| You need | Notes |
| --- | --- |
| A Mac with Apple silicon, or Linux | We've run the tools on Ubuntu 24.04, Debian 13, Fedora 45 and Arch. They don't run on Windows |
| [Node](https://nodejs.org) 24 or later, and [Homebrew](https://brew.sh) on a Mac | `tools/setup` stops and tells you if one is missing |
| Google Chrome | Only for the tests and the screenshots. You can play in Safari 26 too |

**If you're the agent:** clone the repository and run `tools/setup`. Then read [AGENTS.md](AGENTS.md) and [skills/nullblood/SKILL.md](skills/nullblood/SKILL.md), which start with what to do next.

To see if everything works, run the main check. It takes under a minute and ends with `ok: check`.

```sh
tools/check
```

`tools/publish` builds all the games, plus the gallery page. To play on your phone you need HTTPS, because WebGPU won't start without it. [docs/devices.md](docs/devices.md) shows how.

## The skills

A skill is a set of guides that a coding agent reads before it starts a job. This repository has two. Agents that look in `.claude/skills` or `.agents/skills` find them on their own, and [AGENTS.md](AGENTS.md) says which page to read for each job. The guides are plain Markdown, if you want to read them yourself.

| You want | Read |
| --- | --- |
| A game, from the first idea to a finished page | [nullblood](skills/nullblood/SKILL.md), the main skill. It has the steps and a list of what "ready" means. Its [32 guides](skills/nullblood/references) go into drawing, input, physics, saves and more |
| Rules that make people want another round | [Mechanics](skills/second-nature/mechanics.md): 20 ideas for the rules, how to choose, and which ones clash |
| Upgrades, money and progress worth coming back to | [Loops](skills/second-nature/loops.md): what a player earns, spends and keeps, and how to spot an economy that doesn't work |
| Jumps, hits and a camera that feel right | [Second Nature](skills/second-nature/guide.md), a guide by [Sunil Pai](https://secondnature.sunilpai.dev) (MIT) with 139 patterns. [engine/feel](engine/feel) has the engine parts that go with it |
| A run or a sword swing that doesn't look stiff | [Motion](skills/nullblood/references/motion.md): compare it with a clip of a real person, moment by moment |
| A 3D character that matches its drawings | [Likeness](skills/nullblood/references/likeness.md): the same grid over the drawings and the model, from eight sides |
| Sound, when the agent can't hear it | [Sound](skills/nullblood/references/sound.md): set each sound beside a recording of the real thing |
| Proof that the game can be won, and where it breaks | [Tests](skills/nullblood/references/test-and-debug.md): scripts and bots that play it |
| To bring over a game from another engine | [Porting](skills/nullblood/references/port.md) |

## Make a game with an agent

Open this folder in your coding agent and ask for something:

```text
Use the nullblood skill. Make a 2D game called hop: a frog jumps from leaf to leaf
across a river, and you play it with one thumb. It's done when every line of the
"ready" list in the skill is true.
```

## Make a game yourself

`tools/new` copies a starter: a small finished game with a title screen, a score, an end screen, sound and tests. Add `3d` for the 3D one.

```sh
tools/new hop
tools/start hop
```

The rules are in `world.blood` and the drawing is in `view.blood`. Change something and watch the page. Then test it. The pictures from this command land in `.build/hop/`:

```sh
tools/test hop --shots 0,30
```

Files in `plays/` hold the input for a run, step by step. They work as tests, and you can also watch one as a sheet of pictures:

```sh
tools/play hop --script games/hop/plays/win.play --shots every:10 --sheet .build/hop.png
```

To keep the game in a repository of your own, private or public, follow [Keep your own game](docs/own-game.md). It also shows how to get a newer version of the engine later.

## What you get

- 2D and 3D drawing with lights and shadows, plus physics, music and sound.
- Platelet, the particle system: [fire, smoke, sparks, rain and snow](skills/nullblood/references/effects.md) that are ready to use, up to 1,048,576 particles at once, and a 2D version for coins and confetti.
- Tincture, the shaders and special effects: [frost, a hologram or a hit flash on one object](skills/nullblood/references/guises.md), [glass and ice](skills/nullblood/references/glass.md), [the same kind of thing for sprites](skills/nullblood/references/sprite-guises.md), and [shock waves, water and old TVs for the whole screen](skills/nullblood/references/screen-effects.md).
- Touch, keyboard, mouse and gamepad input, saves, and settings such as reduced motion.
- Runs that repeat exactly. The same seed and the same input always give the same game, so a test can play to the end, and you can rewind.

## Known limits

- We've tested Chrome and Safari on a Mac, and Safari on one modern iPhone. Nobody on the project has tried Windows, Android or Firefox.
- We tested the tools on Linux in virtual machines on a Mac: Ubuntu, Debian and Fedora on arm64, and Debian and Arch on x86-64 through Rosetta. Only the Ubuntu one had Chrome, and it drew without a graphics card. We've run the games on a real Linux PC, but not the setup or the tools. The Safari tests and the build of the desktop apps need a Mac, and they tell you so.
- Without WebGPU you get a message instead of a game.
- We haven't measured heat or battery use on the phone.
- The Mac and Linux desktop builds in [native](native/README.md) are newer and less tested than the browser version.

[docs/targets.md](docs/targets.md) has the speed goals and how we measure them. The results are in `bench/results/`.

## Find your way around

- [Game guide](skills/nullblood/SKILL.md): how to do each thing a game needs
- [The docs folder](docs/README.md): the engine, its design, and the pages for people who work on it
- [Architecture](docs/architecture.md): what lives where, and why

Want to help? Read [CONTRIBUTING.md](CONTRIBUTING.md) first. For security problems, see [SECURITY.md](.github/SECURITY.md).

## The name

Rh-null is a human blood type so rare that people call it golden blood. In code, null means there's nothing there. Blood, the language, doesn't have it.

## License

[MIT](LICENSE). A few fonts, sounds, models and pieces of code come from other people, and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists them all.
