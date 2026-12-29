# Security

## Report a problem

Please report it privately through [GitHub](https://github.com/torybriggs/nullblood/security/advisories/new), not in a public issue. Tell us:

- the commit, your browser and your operating system
- the smallest example that shows the problem
- what someone could do with it

This is a small project with no fixed response time. We'll answer, work on a fix with you, and agree on when to make it public. Only the newest version on `main` gets fixes.

## What we'd like to hear about

- **Games and the browser host:** a game file, level, save or link that runs code it shouldn't, or reads data from another site.
- **The local server:** `tools/serve` listens only on your own machine. With `--edit` it can write level files, and with `--live` it follows your code. Any way for a web page to use it, or to reach files outside those limits, is a bug.
- **Desktop builds:** anything that makes the programs from `native/` load or run something unexpected.
- **Build tools:** anything that lets a file in the repository run code before you'd expect it to.

## What to know before you use it

- Nobody independent has reviewed this code.
- Games run inside the browser's sandbox, and WebAssembly memory is separate from the page. We rely on both.
- Blood is young, and its memory checks have [known gaps](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md). Problems in the language or its compiler belong there.
- The build scripts run with your permissions. Read a stranger's changes before you build them.
- Playing against another device goes through a small relay in `tools/serve`. It has no accounts and no encryption of its own, so use it with people you trust.
