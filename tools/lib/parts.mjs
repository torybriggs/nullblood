// The parts that more than one page of the site has. `<!-- part: start -->` in a page is the file site/parts/start.html,
// and `{{name}}` is a value: the ones of site/start.json and site/skills.json, `code` (the address of the repository) or one that the caller gives.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './files.mjs'

const { agent, terminal, needs } = JSON.parse(readFileSync(join(root, 'site/start.json')))
const safe = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
// A line of code breaks after a slash, not in a word.
const code = (line) => `<code>${safe(line).replaceAll('/', '/<wbr>')}</code>`
export const address = terminal[0].match(/https:\S+(?=\.git)/)[0]
if (!agent.includes(`${address} `)) throw Error('site/start.json: the line for an agent and the clone command have different addresses')

/** A skill: its picture, and its words as a link to the guide. A tap on the picture does not open the guide. */
const skill = ({ name, text, file, alt, picture, marks = [], tap }) => `<li>${picture ? `
      <div class="see" id="${picture.id}"><img src="${picture.src}" width="${picture.width}" height="${picture.height}" loading="lazy" alt="${safe(alt)}">${[...marks, ...tap ? [tap] : []].map((m) => `<span>${safe(m)}</span>`).join('')}</div>` : ''}
      <a href="${address}/blob/main/${file}"><h3>${safe(name)}</h3><p>${safe(text).replace(/(\d) ms/g, '$1&nbsp;ms')}</p></a>
    </li>`
const { heading, text, skills, more } = JSON.parse(readFileSync(join(root, 'site/skills.json')))
const seen = (s) => s.picture ? 0 : 1
const guides = {
  skillsHeading: safe(heading), skillsText: safe(text), skills: [...skills].sort((a, b) => seen(a) - seen(b)).map(skill).join('\n    '),
  skillsMore: `<a class="hub" href="${address}/tree/main/${more.file}">${safe(more.text)}</a>`,
}
const values = {
  ...guides,
  code: address,
  agent: code(agent), needs: safe(needs).replace(/ (\d)/g, '&nbsp;$1'), terminal: terminal.map(code).join(''),
}

/** The page with its parts and values. A name that nobody knows is a fault. */
export function fill(html, more = {}) {
  const all = { ...values, ...more }
  return html.replace(/<!-- part: (.*?) -->/g, (_, name) => readFileSync(join(root, `site/parts/${name}.html`), 'utf8').trim())
    .replace(/\{\{(.*?)\}\}/g, (_, name) => { if (!Object.hasOwn(all, name)) throw Error(`the page has no value for ${name}`); return all[name] })
}
