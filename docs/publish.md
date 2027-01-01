# Put the public copy on a static host

The owner of the project decides if, when and where, and logs in. A coding agent can make the copy and test it, and it does not upload.
The Cloudflare steps come from its documents, read on 2026-12-29. On that day we ran the upload for this project: Workers with static assets,
in a folder of our own domain. The site is live. We did not run the steps for a `workers.dev` address, for Cloudflare Access, or to go back and remove.

## Decide first

- **Public or not.** Each person with the address can open the page. Cloudflare Access can limit it.
- **The address.** Cloudflare gives `<name>.<account>.workers.dev`. Both parts are public. Look at the name of the account before the
  first upload, because it can be the name of a person: **Workers & Pages**, **Your subdomain**, **Change**. An own domain hides it.
- **The license.** The engine and the games are MIT (`LICENSE`), with some parts from other people (`THIRD-PARTY-NOTICES.md`).

## Make the copy

The tools need FFmpeg, WebP and the WebKit of Playwright: `brew install ffmpeg webp` and `npx playwright-core install webkit`.

```sh
tools/publish
tools/pack --url https://NAME.ACCOUNT.workers.dev/
tools/gpu --share tools/pack-check
```

NAME is `nullblood`, or the other name that you give to the project. `--url` sets the address of the preview picture for messages, the canonical address of each page, and the link on `404.html`. The result is the folder `.build/pack/nullblood/` and the file
`.build/pack/nullblood.zip`. The limits of Cloudflare are 20,000 files for each version and 25 MiB for each file.

The games in the copy have no function names, which makes them 5 to 10% smaller. So when a game stops with a trap, its report says `function 812 at 0x3f2a1`.
`tools/pack` puts the names of this copy in `.build/pack/names/`. The next `tools/pack` replaces them, so keep a copy of that folder as long as the site is public.
`tools/names slumberfell < report.txt` then gives the names, and `--from FOLDER` reads your copy. `tools/pack --names` leaves the names in the games.

The copy sends no record and does not measure the GPU. The credits are in `LICENSE`, `THIRD-PARTY-NOTICES.md`,
`games/*/assets/LICENSE.md` and at the foot of the gallery (`site/index.html`): keep them.

## Upload

Cloudflare recommends Workers with static assets for a new site, not Pages. The settings are in `tools/cloudflare/wrangler.jsonc`.
`name` there must be the first part of the address in `--url`.

```sh
npx wrangler login
npx wrangler deploy --config tools/cloudflare/wrangler.jsonc
```

The first command opens the browser for the login. The second one uploads the folder and shows the address.
Cloudflare needs about a minute to bring the files to all its places. Before that, some can answer 404. For the next version,
make the copy again and use the second command again. Requests for files are free. A request for a clip starts the small Worker
`tools/cloudflare/clips.js`, and the free plan has 100,000 of these in each day. The limit is for the **whole account**: after it, your other
Workers stop too, until midnight UTC. One look at the full gallery starts it 20 times in Chrome and 40 times in Safari (a local test on 2026-12-29).
So about 2,500 full visits with Safari use the day.

The Worker is necessary for Safari: Cloudflare sends a full file when a browser asks for a part, and Safari then plays no video.
`host/tests/clips.test.mjs` tests its answers. On the live site it gives a part of a clip with the answer 206 (2026-12-29).

## In a folder of your own domain

The copy also works in a folder, such as `https://example.com/games/`, beside another site on the same domain. The domain must be a zone of
the same account. Our live site runs in this way.

1. Make the copy with `tools/pack --url https://example.com/games/`.
2. Add this to `tools/cloudflare/wrangler.jsonc`. `base_path` needs Wrangler 4.148 or later, and the patterns of `run_worker_first` get the folder too.

```jsonc
"account_id": "YOUR ACCOUNT", // Then a login of another account cannot upload it.
"workers_dev": false,
"preview_urls": false,
"routes": [
  { "pattern": "example.com/games", "zone_name": "example.com" },
  { "pattern": "example.com/games/*", "zone_name": "example.com" }
],
"assets": {
  "base_path": "/games",
  "run_worker_first": ["/games/site/media/*.mp4", "/games/engine/clips/*"]
  // and the other lines of "assets"
}
```

- The route with the longer path wins, so a Worker on `example.com/*` keeps all other addresses.
- A route sees the query too. So `example.com/games?a=1` is not in a route, and the other site answers. Give people the address with the last slash.
- Wrangler warns that the routes "will attempt to serve Assets on a configured path". With `base_path` the paths are correct.
- Both sites have one origin, so they share the storage of the browser. The keys of the games start with `nullblood`, and `sw.js` works only in its folder.
- To take only the site away, delete its two routes: **Workers & Pages**, the name, **Settings**, **Domains & Routes**. An upload without routes does not remove them.

## Test the public address

1. Open the gallery in Chrome, and in Safari on a Mac and an iPhone. Start Knell, make a sound, and use the link back.
2. Look at the network list: there must be no request to another host and no POST.
3. Ask for a part of a clip: `curl -sI -X GET -r 0-1 ADDRESS/site/media/slumberfell.mp4`. ADDRESS is the address of `--url`, without its last slash. The answer must be 206.
   If it is 200, the Worker does not run. Then look at the cards on the iPhone: the clips play, but not with less motion or low power.
4. Send the link to yourself in a message, and look at the preview picture.

If the address changes, make the copy again with the new `--url`.

## Headers

None are necessary. By default Cloudflare sends `max-age=0, must-revalidate`, so a new version comes at once. `no-store` did not
lower the memory of Safari in our test. A `_headers` file goes in `.build/pack/nullblood/`, but `tools/pack` makes that folder again.

## The next version

Keep the folder of the copy that is on the host now, and give it to the next one. Here it is `last-copy/`:

```sh
cp -R .build/pack/nullblood last-copy
tools/publish
tools/pack --url https://NAME.ACCOUNT.workers.dev/ --before last-copy
```

- Each style, script and program has the hash of its content in its name, and so have the folder of the host (`host.<hash>/`) and the
  folder with the files of a game (`assets.<hash>/`). So a new page never runs with an old file that a browser kept.
- A person can have a page or a game open during the upload. It still asks for the old names. `--before` keeps these files for one more version.
  Without it, such a game can miss a late picture or sound until the person loads the page again.
- The address of each page and game stays the same, and so does the progress of a player.
- Do not link to a file in `host.<hash>/` or `assets.<hash>/` from another site: its name changes.

## Without a network

After a visit to the gallery, the phone gets a full copy of the games, about 8 MB with compression, without the clips. Then the
gallery and all games work without a network. The file `sw.js` does this. It is only in this copy, not in the pages that `tools/serve` gives.

- With a network, each file comes from the server, so a new version shows at once. The phone uses its copy only when the
  network fails. A new copy counts only when each file has the correct hash. The one before goes away when no page of it is open, so there are never more than two.
- A phone with no room for the second copy keeps the first one in full, and the site works as before with a network.
- For the home screen: open the gallery in Safari, then **Share**, **Add to Home Screen**. Open it from the home screen once
  with a network: an iPhone can give it a storage of its own.
- Tested in Chrome and in the WebKit of Playwright. **Not tested on an iPhone**: the test window of Safari cannot save files.
  So test it one time: open the gallery, wait a minute, set the airplane mode, then open the gallery and a game.
- A host that changes the HTML in each answer gives a different hash. Then there is no copy, and all the rest works.
  Web Analytics of Cloudflare is no problem: it adds its script only to a page that a visitor opens, so the copy stays complete
  and a new version replaces it. We did not test the other functions of Cloudflare that change pages, for example Rocket Loader.
- With Web Analytics on, test the site with `tools/pack-check --at ADDRESS/ --web-analytics`. Without that option, its script is a fault.
- **To take the site away for good**, first upload a copy from `tools/pack --online` and keep it for some weeks. It removes
  the saved copy at the next visit. Without this step, a phone that has the copy can still open the games.

## Go back or remove

`npx wrangler rollback --config tools/cloudflare/wrangler.jsonc` goes back to the version before. In the dashboard: **Workers & Pages**, the
name, **Deployments**, the menu of an older version, **Rollback**.

To close the address and keep the project: **Settings**, **Domains & Routes**, disable `workers.dev`. Set `"workers_dev": false` in
`tools/cloudflare/wrangler.jsonc` also, or the next upload opens the address again. To delete all of it:
`npx wrangler delete --config tools/cloudflare/wrangler.jsonc`. Before you do that, read "To take the site away for good" above.

## Another host

Copy the folder to any static host, also in a subfolder. It must use HTTPS, because WebGPU needs it.
