# Contributing

Thanks for looking. Nullblood is a small project that changes quickly, so please open an issue before you write any code.

## Issues first

- **Found a bug?** [Open an issue](https://github.com/torybriggs/nullblood/issues/new/choose) with the commit, your browser and device, and the shortest way to make it happen.
- **Want to change something?** Describe the problem in an issue and wait for a reply. We close pull requests that don't start from an issue we've agreed on, even good ones. It saves you from building something that's about to be replaced.
- **Security problem?** Don't open an issue. Follow [SECURITY.md](.github/SECURITY.md).

Your own game doesn't have to live here. [Keep your own game](docs/own-game.md) shows how to have it in a repository of your own and still get newer versions of the engine.

## Set up

The [README](README.md#get-started) has the requirements and the commands. The tools run on a Mac with Apple silicon and on Linux.

## Make the change

[AGENTS.md](AGENTS.md) is written for coding agents, but its rules are for everyone: which page to read before you touch something, and what counts as proof. The short version:

```sh
tools/check           # types, lint, links in the docs, host tests
tools/test <game>     # every game your change can affect
tools/prove           # everything, if you touched engine/, host/ or tools/
```

`tools/prove` takes a while and keeps your computer busy. If players can see the change, look at it yourself and put a picture in the pull request.

Keep the change small and about one thing. If you copy anything from elsewhere, even a texture, put its source and license next to the file and in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Working with an AI agent

That's fine, and it's how most of this was made. You're still the author, though. Read what it wrote, run the checks yourself, and be ready to explain the change. Please don't let an agent open issues or answer reviews on its own.

## License

Your contribution is released under the [MIT License](LICENSE), like the rest of the project.
