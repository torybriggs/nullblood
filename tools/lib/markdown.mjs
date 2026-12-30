// The Markdown of our documents to HTML, for tools/docs. It knows the forms that our documents use: headings, paragraphs, lists,
// tables, code, quotes, lines, links, pictures and bold text. HTML in a document is text, so `<game>` stays readable.
// A form that it does not know is a fault with the line, not a wrong page.

export const safe = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const raw = (text) => text.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
/** The same names as on GitHub, so a link to a part works in both places. */
export const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
export const plain = (text) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '')

const FENCE = /^( *)(```+)(.*)$/, ITEM = /^( *)([-*]|\d+\.) +(.*)$/, HEADING = /^(#{1,4}) +(.*)$/, RULE = /^---+$/, LABEL = /^[A-Z][a-z]+(?: [a-z]+)?: /

/** `link(address)` and `picture(address, words)` give the HTML of the page for an address of the document, and `code(kind, text)` a block. */
export function markdown(text, { link, picture, code }) {
  const heads = [], seen = new Map()

  function inline(line) {
    const kept = [] // Code first, because its characters are only text. NUL is in no document.
    const keep = (html) => `\0${kept.push(html) - 1}\0`
    const back = (html) => html.replace(/\0(\d+)\0/g, (_, n) => back(kept[n]))
    const out = safe(line.replace(/(`+)(.+?)\1(?!`)/g, (_, __, body) => keep(`<code>${safe(body.trim())}</code>`)).replace(/\\([\\`*_[\]|<>])/g, (_, c) => keep(safe(c)))
      .replace(/(?<=[\p{L}\p{N}\0])'(?=\p{L})/gu, '’').replace(/"([^"]+)"/g, '“$1”'))
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, words, to) => keep(picture(raw(to), raw(back(words).replace(/<[^>]*>/g, ''))))) // The words of a picture are an attribute.
      .replace(/\[((?:[^[\]]|\[[^\]]*\])+)\]\(([^)\s]+)\)/g, (_, words, to) => `${keep(`<a href="${safe(link(raw(to)))}">`)}${words}</a>`)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(?<![\w*])\*([^\s*](?:[^*]*[^\s*])?)\*(?![\w*])/g, '<em>$1</em>')
      .replace(/(?<![\w"/=])(https?:\/\/[^\s)<,]*[^\s)<,.;:])/g, (_, to) => keep(`<a href="${to}">${to}</a>`))
    return back(out)
  }

  /** A `|` in code or after `\` does not end a cell. */
  const cells = (row) => row.trim().replace(/^\||\|$/g, '').replace(/`[^`]*`|\\\|/g, (c) => c === '\\|' ? '\0' : c.replace(/\\?\|/g, '\0')).split('|').map((c) => c.trim().replaceAll('\0', '|'))

  function table(rows) {
    const [head, line, ...body] = rows.map(cells)
    if (!line?.every((c) => /^:?-+:?$/.test(c))) throw Error(`a table without a line below its head: ${rows[0]}`)
    for (const row of body) if (row.length !== head.length) throw Error(`a row with ${row.length} cells in a table of ${head.length}: ${row.join(' | ')}`)
    const side = (i) => /^-+:$/.test(line[i]) ? ' class="right"' : ''
    const make = (row, tag) => `<tr>${row.map((c, i) => `<${tag}${side(i)}>${inline(c)}</${tag}>`).join('')}</tr>`
    return `<div class="wide" tabindex="0"><table>${head.some(Boolean) ? `<thead>${make(head, 'th')}</thead>` : ''}<tbody>${body.map((r) => make(r, 'td')).join('')}</tbody></table></div>`
  }

  function list(lines) {
    const ordered = /\d/.test(ITEM.exec(lines[0])[2]), items = []
    let loose = false
    for (const line of lines) {
      const item = ITEM.exec(line)
      if (item && !item[1]) items.push({ indent: line.length - item[3].length, todo: item[3].startsWith('[ ] '), lines: [item[3].replace(/^\[ \] /, '')] })
      else items.at(-1).lines.push(line)
    }
    const html = items.map(({ indent, lines }) => {
      // A line that goes on in the text can have a smaller indent than the text of its item.
      const inner = blocks(lines.map((l, i) => i ? l.replace(new RegExp(`^ {0,${indent}}`), '') : l))
      if (inner.filter((b) => b.startsWith('<p>')).length > 1) loose = true
      return inner
    })
    const first = ordered ? parseInt(lines[0]) : 1
    const done = html.map((inner, i) => `<li${items[i].todo ? ' class="todo"' : ''}>${inner.map((b) => !loose && b.startsWith('<p>') ? b.slice(3, -4) : b).join('\n')}</li>`)
    return `<${ordered ? 'ol' : 'ul'}${first === 1 ? '' : ` start="${first}"`}>${done.join('\n')}</${ordered ? 'ol' : 'ul'}>`
  }

  /** The lines of a paragraph are one text. But three lines or more with a name, such as `Build: ...`, are a list of facts: each one keeps its line. */
  function paragraph(lines) {
    if (!LABEL.test(lines[0]) || lines.filter((l) => LABEL.test(l)).length < 3) return `<p>${inline(lines.join(' '))}</p>`
    // The next name starts a line, or it stands after the end of a sentence, and never in code.
    const facts = lines.join('\n').split(/(?<=\n|[.?!] )(?=[A-Z][a-z]+(?: [a-z]+)?: (?:[^`]*`[^`]*`)*[^`]*$)/)
    return `<p>${facts.map((fact) => inline(fact.trim().replaceAll('\n', ' ').replace(/^.+?:/, '**$&**'))).join('<br>\n')}</p>`
  }

  function blocks(lines) {
    const out = []
    for (let i = 0; i < lines.length;) {
      const line = lines[i], from = i
      const until = (end) => { do i++; while (i < lines.length && !end(lines[i])); return lines.slice(from, i) }
      let m
      if (!line.trim()) i++
      else if (m = FENCE.exec(line)) {
        const body = until((l) => l.trim() === m[2]).slice(1)
        if (i++ === lines.length) throw Error(`code without an end: ${line}`)
        out.push(code(m[3].trim(), body.map((l) => l.startsWith(m[1]) ? l.slice(m[1].length) : l.trimStart()).join('\n')))
      } else if (m = HEADING.exec(line)) {
        i++
        const id = slug(plain(m[2])), n = seen.get(id) ?? 0
        seen.set(id, n + 1)
        const head = { level: m[1].length, id: n ? `${id}-${n}` : id, text: plain(m[2]) }
        heads.push(head)
        out.push(`<h${head.level} id="${head.id}">${inline(m[2])}</h${head.level}>`)
      } else if (RULE.test(line)) { i++; out.push('<hr>') }
      else if (line.startsWith('|')) out.push(table(until((l) => !l.startsWith('|'))))
      else if (line.startsWith('>')) out.push(`<blockquote>${blocks(until((l) => !l.startsWith('>')).map((l) => l.replace(/^> ?/, ''))).join('\n')}</blockquote>`)
      else if ((m = ITEM.exec(line)) && !m[1]) {
        // An empty line ends the list, if the next text is not a part of an item or one more item.
        const more = (k) => { while (k < lines.length && !lines[k].trim()) k++; return k < lines.length && (/^ {2,}\S/.test(lines[k]) || (ITEM.test(lines[k]) && /\d/.test(m[2]) === /\d/.test(ITEM.exec(lines[k])[2]))) }
        let fence = false
        out.push(list(until((l) => {
          if (FENCE.test(l) && /^ /.test(l)) fence = !fence
          return !fence && ((!l.trim() && !more(i)) || HEADING.test(l) || (FENCE.test(l) && !/^ /.test(l)) || l.startsWith('|'))
        })))
      } else if (/^ {4,}\S/.test(line)) throw Error(`code by an indent: use a fence: ${line}`)
      else out.push(paragraph(until((l) => !l.trim() || HEADING.test(l) || FENCE.test(l) || l.startsWith('|') || l.startsWith('>') || (ITEM.test(l) && !/^ /.test(l) && !/^\d*[2-9]\./.test(l))).map((l) => l.trim())))
    }
    return out
  }

  const html = blocks(text.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n')).join('\n')
  if (/\0/.test(html)) throw Error('a kept part is lost')
  return { html, heads }
}
