// The two things of the documentation that need a script: the search and the copy buttons. Without it, the list of pages and the code are there.
{
  const nav = document.querySelector('#pages'), up = nav.dataset.up
  const make = (name, props = {}, attributes = {}) => {
    const node = Object.assign(document.createElement(name), props)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    return node
  }

  const field = make('input', { type: 'search', className: 'search', placeholder: 'Search the docs', autocomplete: 'off', spellcheck: false }, { 'aria-label': 'Search the docs' })
  const said = make('p', { className: 'said' }, { role: 'status' }), found = make('ul', { className: 'found', hidden: true })
  const list = [...nav.children].filter((node) => node.localName !== 'h2')
  list[0].before(field, said, found)

  let index, quiet
  const load = () => index ??= fetch(`${up}search.json`).then((answer) => answer.ok ? answer.json() : Promise.reject()).catch(() => { index = undefined; return { common: [], rows: [] } })
  field.addEventListener('focus', load, { once: true })

  /** A word in a title counts most, then a word in the name of a part, then a word in the text. All words must be there. The full question, such as a file name, goes before all. */
  const score = ([, title, part, text], words, asked) => {
    let sum = [title, part, text].some((t) => t.toLowerCase().includes(asked)) ? 9 : 0
    for (const word of words) {
      const places = [title, part, text].map((t) => t.toLowerCase()).map((t) => t.startsWith(word) || t.includes(` ${word}`) ? 2 : t.includes(word) ? 1 : 0)
      const best = Math.max(places[0] * 4, places[1] * 3, places[2])
      if (!best) return 0
      sum += best
    }
    return part ? sum : sum + 1
  }
  field.addEventListener('input', async () => {
    const text = field.value, asked = text.toLowerCase().match(/\w+/g) ?? []
    const { common, rows } = await load()
    if (field.value !== text) return // A newer search is on its way.
    const rare = asked.filter((word) => !common.includes(word)), words = rare.length ? rare : asked
    const best = (words.length ? rows : []).map((row) => [score(row, words, text.trim().toLowerCase()), row]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).slice(0, 12)
    found.replaceChildren(...best.map(([, [path, title, part]]) => {
      const [id, hash] = path.split('#'), link = make('a', { href: `${up}${id ? `${id}/` : ''}${hash ? `#${hash}` : ''}`, textContent: part || title })
      if (part) link.append(make('small', { textContent: title }))
      const item = make('li')
      item.append(link)
      return item
    }))
    if (asked.length && !best.length) found.append(make('li', { textContent: 'Nothing found. Try another word.' }))
    found.hidden = !asked.length
    for (const node of list) node.hidden = asked.length > 0
    clearTimeout(quiet)
    said.textContent = asked.length ? `${best.length} ${best.length === 1 ? 'result' : 'results'}` : ''
  })

  // A change gives its new code only: the old lines are there to find the place.
  for (const code of document.querySelectorAll('.block code')) {
    const button = make('button', { type: 'button', className: 'copied', textContent: 'Copy' }, { 'aria-label': 'Copy this code' })
    let timer
    button.addEventListener('click', async () => {
      const copy = code.cloneNode(true)
      for (const old of copy.querySelectorAll('del')) old.remove()
      const done = await navigator.clipboard?.writeText(copy.textContent.trimEnd()).then(() => true, () => false)
      if (!done) getSelection().selectAllChildren(code)
      button.textContent = done ? 'Copied' : 'Selected'
      said.textContent = done ? 'Copied' : 'Selected. Now copy it.'
      clearTimeout(timer)
      clearTimeout(quiet)
      timer = setTimeout(() => { button.textContent = 'Copy' }, 2000)
      quiet = setTimeout(() => { said.textContent = '' }, 2000)
    })
    code.closest('.block').append(button)
  }
}
