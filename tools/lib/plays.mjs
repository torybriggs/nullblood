// Puts the stored plays of the games in one JSON file for site/bench: node tools/lib/plays.mjs > dist/bench/plays.json
// `site/bench/moments.json` says which play a game uses and which ticks the page measures.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { script } from '../harness/script.mjs'
import { root } from './files.mjs'

const moments = JSON.parse(readFileSync(join(root, 'site/bench/moments.json'), 'utf8'))
const plays = {}
for (const [game, moment] of Object.entries(moments)) {
  if (!existsSync(join(root, 'games', game))) continue
  // Positions are fractions of the screen of the play. The page puts in its own size.
  // `input` is a short script for a game with no stored play. `rides` has more plays, for a test of more places.
  const { input, rides, ...rest } = moment
  const events = (source) => script(source, undefined, game).events
  const file = (play) => join(root, 'games', game, 'plays', `${play}.play`)
  plays[game] = { ...rest, events: events(input ?? file(moment.play)), ...(rides && { rides: Object.fromEntries(rides.map((play) => [play, events(file(play))])) }) }
}
console.log(JSON.stringify(plays))
