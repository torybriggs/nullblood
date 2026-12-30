// The words of Blood code for the pages: tools/docs colors them when it builds, so a page needs no script for it.
// Only three things are different from the rest: a word of the language, a value that a person can change, and a comment.
import { safe } from './markdown.mjs'

const WORDS = 'fn struct enum trait impl service layer bundle type test prop namespace pub priv mut move view linear shareable extern default dyn if else match loop while for in continue return break try catch defer errdefer provide let const requires ensures needs fails where from is assert fail quote self Self'
const PARTS = [
  ['text', /\br(?<hash>#*)"[\s\S]*?"\k<hash>|"""[\s\S]*?"""|[bc]?"(?:\\.|[^"\\\n])*"|'(?:\\(?:x[\da-fA-F]{2}|u\{[^}]*\}|.)|[^\\'\n])'/],
  ['note', /\/\/.*/],
  ['number', /\b(?:0[xXoObB][\da-fA-F_]+(?:[ui]\d+)?|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?_?(?:[uif]\d+)?)\b|\b(?:true|false)\b/],
  ['name', /@#?[A-Za-z_][\w.]*|r#\w+|[A-Za-z_]\w*/],
]
const ALL = new RegExp(PARTS.map(([name, { source }]) => `(?<${name}>${source})`).join('|'), 'g')
const words = new Set(WORDS.split(' '))

/** The parts of the code, in order: `[kind, text]`. Together they are the code. `move` after a point is a name, not a word of the language. */
export function parts(code) {
  const out = []
  let at = 0
  for (const m of code.matchAll(ALL)) {
    if (m.index > at) out.push(['', code.slice(at, m.index)])
    const kind = Object.entries(m.groups).find(([name, text]) => name !== 'hash' && text !== undefined)[0]
    out.push([kind !== 'name' ? kind : words.has(m[0]) && code[m.index - 1] !== '.' ? 'word' : '', m[0]])
    at = m.index + m[0].length
  }
  out.push(['', code.slice(at)])
  return out
}

const TAGS = { word: 'b', text: 'i', number: 'i', note: 'em' }
/** One HTML text for each line. A part that has more than one line starts again on each. */
export const blood = (code) => parts(code).map(([kind, text]) => text.split('\n').map((t) => t && kind ? `<${TAGS[kind]}>${safe(t)}</${TAGS[kind]}>` : safe(t)).join('\n')).join('').split('\n')
