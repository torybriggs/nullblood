// Builds the page from `data`, which tools/gallery makes from site/games.json. A new game needs one entry there.

const $ = (selector) => document.querySelector(selector)
const el = (name, props) => Object.assign(document.createElement(name), props)
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const visible = new Set()
const play = (video) => video.built ? video.built.go() : video.play().catch(() => {}) // Low power mode refuses. The poster stays.
const stop = (video) => video.built ? video.built.stop() : video.pause()
const watch = new IntersectionObserver((entries) => {
  for (const { target, intersectionRatio } of entries) {
    // The large cards move as soon as a part of them is on the screen.
    if (intersectionRatio >= (target.closest('#show') ? 0.2 : 0.6)) { visible.add(target); play(target) } else { visible.delete(target); stop(target) }
  }
}, { threshold: [0.2, 0.6] })
// A picture loads when it is near the screen. So the first screen is ready sooner, and the drop with it.
const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) if (isIntersecting) { target.poster = target.dataset.poster; near.unobserve(target) }
}, { rootMargin: '800px' })
addEventListener('pageshow', () => visible.forEach(play)) // Back from a game: the browser can keep this page, paused.
addEventListener('touchstart', () => {}, { passive: true }) // Safari shows `:active` only with a touch listener.

/** The mesh of the first picture lies on it, up to a cut of 45 degrees. */
function cut(media, game, index) {
  const picture = el('div'), mesh = el('div', { className: 'mesh' })
  picture.append(
    el('img', { loading: index < 2 ? 'eager' : 'lazy', src: game.mesh, srcset: `${game.mesh.replace('.webp', '-small.webp')} 960w, ${game.mesh} 1280w`, sizes: '(min-width: 560px) 45vw, 92vw', alt: '' }),
    el('span', { textContent: `${game.triangles.toLocaleString('en')} triangles` }),
  )
  mesh.append(picture)
  media.classList.add('built')
  if (game.cut) media.style.setProperty('--c', `${game.cut}%`)
  media.append(el('div', { className: 'knife' }), mesh)
}

/**
 * A clip that starts as the mesh of its first picture. The cut goes away to the upper left, and the clip plays. At its end the mesh covers
 * the last picture, the clip goes back to its start, and the cut goes away again. So the page never shows a jump.
 */
const HOLD = 1500, SWEEP = 900 // ms. The CSS has the same time for the cut.
function builtClip(media, video, index) {
  let timer, on = false, playing = false, wait = HOLD + index % 2 * 800 // The two cards of a row take turns.
  const later = (ms, next) => { timer = setTimeout(next, ms) }
  const to = (state) => { for (const name of ['full', 'open', 'corner']) media.classList.toggle(name, name === state) }
  const run = () => video.play().then(() => { playing = true }, (error) => { if (error.name === 'NotAllowedError') to('corner') })
  const reveal = () => { to('open'); later(SWEEP, run) }
  video.loop = false
  video.addEventListener('ended', () => {
    playing = false
    to('full')
    if (!on) return // It can end while the visitor scrolls away.
    later(SWEEP, () => { video.currentTime = 0; later(100, reveal) }) // The clip needs a moment to go back.
  })
  video.built = {
    go() {
      if (on) return // A small scroll does not start the wait again.
      on = true
      if (playing) return run()
      video.currentTime = 0
      later(wait, reveal)
    },
    stop() { on = false; clearTimeout(timer); video.pause(); wait = 300 }, // A visitor who comes back saw the mesh.
  }
}

function card(game, verb, index) {
  const node = $('#card').content.cloneNode(true).firstElementChild
  node.href = `${game.id}/${game.open ?? ''}`
  node.setAttribute('aria-label', `${game.name}${game.genre ? `, ${game.genre}` : ''}. ${game.pitch}`)
  node.querySelector('h3').textContent = game.name
  node.querySelector('.type').textContent = game.type
  if (game.genre) node.querySelector('.genre').textContent = game.genre
  else node.querySelector('.genre').remove() // A demo has none.
  node.querySelector('p').textContent = game.pitch
  const { path, width } = barcode(game.name.toUpperCase()), code = node.querySelector('.code')
  code.setAttribute('viewBox', `0 0 ${width} 1`)
  code.innerHTML = `<path d="${path}"/>`
  node.querySelector('.play').textContent = verb
  const media = node.querySelector('.media'), built = game.mesh && index !== undefined // The large cards.
  if (game.clip && !still) {
    const video = el('video', { muted: true, loop: true, playsInline: true, preload: 'none', src: game.clip })
    video.dataset.poster = game.poster
    media.append(video)
    if (built) builtClip(media, video, index)
    near.observe(video)
    watch.observe(video)
  } else if (game.poster) media.append(el('img', { loading: 'lazy', src: game.poster, alt: '' }))
  if (built) {
    cut(media, game, index)
    media.classList.toggle('corner', still || !game.clip) // A picture that stays shows more of the game.
  }
  return node
}

const cards = (games, verb) => games.map((game) => card(game, verb))

for (const video of document.querySelectorAll('.film video')) {
  const { ariaLabel: alt, width, height, dataset: { poster: src } } = video
  if (still) video.replaceWith(el('img', { loading: 'lazy', src, alt, width, height }))
  else { near.observe(video); watch.observe(video) }
}
$('#show').append(...data.show.map((game, i) => card(game, 'Play', i)))
$('#games .grid').append(...cards(data.games, 'Play'))
$('#lab .grid').append(...cards(data.lab, 'Open'))
for (const group of ['games', 'lab']) $(`#${group}`).hidden = data[group].length === 0
$('#games h2').textContent = `${data.games.length} more games.`
$('#how').textContent = `For the biggest game you download ${data.largest}\u00a0KB of code, plus its art and sound.`
$('.times').hidden = !data.facts.length
$('#facts').append(...data.facts.map(({ label, value }) => {
  const fact = el('div')
  fact.append(el('dt', { textContent: label }), el('dd', { textContent: value }))
  return fact
}))
for (const link of document.querySelectorAll('a[href="engine/"]')) link.hidden = !data.engine
$('#build').textContent = `Built on ${data.date} (${data.build}).`

// The live pieces. They are in two programs, and the piece is the seed. Without WebGPU, the pictures stay.
const OPENING = 2000 // ms. The drop is at rest after 109 ticks.
const FACE = 'polygon(20% 30%, 38% 12%, 62% 10%, 82% 30%, 88% 52%, 80% 95%, 38% 95%, 22% 72%)'
import('../drop/assets/mount.js').then(async ({ mount }) => {
  const program = '../../live/game.wasm'
  const drop = mount($('#drop'), { program })
  if (navigator.connection?.saveData) return
  mount($('#leap'), { program, piece: 5, rest: 61, form: 'none', tap: `${$('#leap span:last-child').textContent}. ${$('#leap img').alt}`, below: true })
  mount($('#head'), { program, piece: $('#head').clientWidth < 250 ? 4 : 2, form: FACE, hover: true, below: true })
  mount($('#full'), { program, piece: 3, below: true })
  // The pieces of the two systems have a large program of their own. It waits until the opening of the drop is over.
  await drop.ready
  await new Promise((done) => setTimeout(done, OPENING))
  const systems = '../../systems/game.wasm', phone = innerWidth < 700
  const swarm = mount($('#clot'), { program: systems, piece: phone ? 2 : 1, rest: 170, form: 'ellipse(34% 43% at 49% 49%)', hover: true, scale: Math.min(devicePixelRatio, phone ? 2 : 1.5), below: true })
  mount($('#vial'), { program: systems, piece: 3, rest: 1, form: 'polygon(39% 9%, 61% 9%, 62% 22%, 87% 30%, 88% 82%, 78% 91%, 22% 91%, 12% 82%, 13% 30%, 38% 22%)', tap: 'Try the next finish', below: true })
  const count = $('#count dd')
  setInterval(() => {
    const now = swarm.live?.draws() && JSON.parse(swarm.live.game.state()).count
    if (now) count.textContent = now.toLocaleString('en')
  }, 250)
}, console.warn)

// Without WebGPU, the clips stay, and no card opens.
drawable.then((yes) => {
  if (yes) return
  $('#first').hidden = true
  for (const node of document.querySelectorAll('.card')) {
    node.removeAttribute('href')
    node.classList.add('off')
    node.querySelector('.play').textContent = isSecureContext ? 'Can’t run here' : 'Needs https'
  }
})
