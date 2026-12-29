// The hash test of site/bench in Node: node truth.mjs <game.wasm> <options as JSON>.
import { readFile } from 'node:fs/promises'
import { loadGame } from '../../host/wasm.js'
import { truth } from '../../site/bench/truth.js'

const [file, options] = process.argv.slice(2)
console.log(JSON.stringify(await truth(loadGame, await readFile(file), JSON.parse(options))))
