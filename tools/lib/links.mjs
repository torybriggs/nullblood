// The addresses from before 2026-12-29 lead to the new ones: `/wold/?seed=1#a` opens `/slumberfell/?seed=1#a`. A server never sees the part
// after `#`, so each old address is a small page. The public copy never had these addresses, so it has none of these pages.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './files.mjs'
import { OLD } from './old.mjs'

const { show } = JSON.parse(readFileSync(join(root, 'site/games.json')))

const page = (id, name) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${name}</title>
<script>location.replace('../${id}/' + location.search + location.hash)</script>
<style>body { background: #0B0A10 } a { color: #C9C4D6; font: 18px system-ui }</style>
<a href="../${id}/">${name}</a>
`

/** Writes the old addresses of the games that are in `folder`. An old build there goes away. */
export function oldLinks(folder) {
  for (const { id, name } of show) {
    if (!OLD[id] || !existsSync(join(folder, id, 'index.html'))) continue
    const at = join(folder, OLD[id])
    rmSync(at, { recursive: true, force: true })
    mkdirSync(at)
    writeFileSync(join(at, 'index.html'), page(id, name))
  }
}
