// The games need WebGPU. `drawable` says if this browser has it. If not, one text at the top of the page says which browser to use.
const drawable = (navigator.gpu?.requestAdapter().catch(() => null) ?? Promise.resolve(null)).then((adapter) => {
  if (adapter) return true
  const why = document.querySelector('#why')
  why.hidden = false
  if (!isSecureContext) why.textContent = 'This address isn’t secure, so the browser won’t run the games. In the address bar, change http to https.'
  document.body.classList.add('no-gpu')
  return false
})
