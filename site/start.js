// The start block: two tabs, and a button that copies. Without this script, both texts are on the page.
{
  const ways = [...document.querySelectorAll('.way')]
  const make = (name, props, attributes = {}) => {
    const node = Object.assign(document.createElement(name), props)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    return node
  }

  const tabs = ways.map((way) => make('button', { type: 'button', id: `${way.id}-tab`, textContent: way.querySelector('h3').textContent }, { role: 'tab', 'aria-controls': way.id }))
  const open = (index) => {
    for (const [i, tab] of tabs.entries()) {
      tab.setAttribute('aria-selected', i === index)
      tab.tabIndex = i === index ? 0 : -1
      ways[i].classList.toggle('shut', i !== index)
    }
  }
  const list = make('div', { className: 'tabs' }, { role: 'tablist', 'aria-label': 'Two ways to start' })
  list.append(...tabs)
  list.addEventListener('click', ({ target }) => { if (tabs.includes(target)) open(tabs.indexOf(target)) })
  list.addEventListener('keydown', (event) => {
    const at = tabs.indexOf(document.activeElement), last = tabs.length - 1
    const next = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    open(next)
    tabs[next].focus()
  })

  /** The browser can refuse the copy, and it has none without https. Then the text is selected, so that the person copies it. */
  const copy = async (field) => {
    const text = [...field.querySelectorAll('code')].map((line) => line.textContent).join('\n')
    const done = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    if (!done) getSelection().selectAllChildren(field)
    return done
  }
  for (const [i, way] of ways.entries()) {
    way.setAttribute('role', 'tabpanel')
    way.setAttribute('aria-labelledby', tabs[i].id)
    way.querySelector('h3').remove() // The tab has this word now.
    const button = make('button', { type: 'button', className: 'copy', textContent: 'Copy' }, { 'aria-label': way.dataset.copy }), said = make('span', { className: 'said' }, { role: 'status' })
    let timer
    button.addEventListener('click', async () => {
      const done = await copy(way.querySelector('.field'))
      button.classList.toggle('done', done === true)
      button.classList.toggle('refused', !done)
      button.textContent = said.textContent = done ? 'Copied' : 'Select the text to copy it'
      clearTimeout(timer)
      timer = setTimeout(() => { button.classList.remove('done', 'refused'); button.textContent = 'Copy'; said.textContent = '' }, done ? 2000 : 6000)
    })
    way.append(button, said)
  }
  ways[0].parentElement.prepend(list)
  open(0)

  const bars = document.querySelector('.take .code'), { path, width } = barcode('NULLBLOOD')
  bars.setAttribute('viewBox', `0 0 ${width} 1`)
  bars.innerHTML = `<path d="${path}"/>`
}
