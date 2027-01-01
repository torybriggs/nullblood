# Documentation

If you want to make a game, start with the [game guide](../skills/nullblood/SKILL.md). It covers drawing, input, physics, sound, saves, testing and shipping, one page each. It's written as a skill for coding agents, but every page works as a normal manual.

New here? [Your first game](first-game.md) takes you from nothing to a small game you can win. [Keep your own game](own-game.md) shows how to save it in your own repository, and how to get a newer engine.

The pages here are about the engine itself.

The documentation site is made from these files. [pages.json](pages.json) lists its pages, and `tools/docs` builds them.

## Use the engine

- [The 3D scene](r3d.md): every field of a scene, with examples
- Platelet, the particle system: [the guide](../skills/nullblood/references/effects.md), and [the code](../engine/fx/README.md)
- Tincture, the shaders and special effects: [on one object](../skills/nullblood/references/guises.md), [glass](../skills/nullblood/references/glass.md), [on the whole screen](../skills/nullblood/references/screen-effects.md), [on a sprite](../skills/nullblood/references/sprite-guises.md), and [your own](../skills/nullblood/references/shaders.md)
- [Game feel](feel.md): the calls for timing, springs, camera shake and slow motion
- [Audio](audio/README.md): how sound and music work
- [Devices](devices.md): screen sizes, testing on a phone, what we've measured there
- [Publishing](publish.md): put your build on a static host

## Work on the engine

- [Architecture](architecture.md): what lives where, and the rules between the parts
- [Decisions](decisions.md): the choices behind the design, with reasons
- [Blood cookbook](blood-cookbook.md): what we learned about the language the hard way
- [Targets](targets.md): the speed goals and how to measure them
- [Brand](brand.md): the look and the words of the site

## Notes

These are records of work, useful if you touch the same area. They aren't kept up to date like the pages above.

- [Afterglow](afterglow.md): what a full port of a JavaScript game taught us
- [Motions](motions.md): notes from watching real movement
- [Research](research): Blood on WebAssembly, dense meshes, game feel, and a GPU driver problem on Linux
- [Showcase](showcase): plans and numbers for Slumberfell and Heartstitch
