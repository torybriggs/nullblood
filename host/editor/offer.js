// The way into the editor from the page of a game: a quiet link that goes away while a person plays, as the one back to the gallery.
const link = document.createElement('a')
link.className = 'back'
link.href = '?edit'
link.setAttribute('aria-label', 'Edit this level')
link.title = 'Edit this level'
link.style.cssText = 'left: auto; right: calc(var(--safe-right) + 4px)'
link.innerHTML = '<svg viewBox="0 0 24 24" style="width:20px" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500a2.100 2.100 0 0 1 3 3L8 18.500zM14 6.500l3.500 3.500"/></svg>'
document.body.append(link)
