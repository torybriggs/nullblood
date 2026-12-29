import {suite} from './suite.mjs'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir,cpus} from 'node:os'
import {pathToFileURL} from 'node:url'
import {chrome} from '../../tools/lib/os.mjs'

const blood = readFileSync('out/blood.wasm'), c = readFileSync('out/c.wasm')
console.log(cpus()[0].model, 'Wasm bytes, Blood',blood.length,'C',c.length)
console.log('Node',process.version)
console.log(suite(blood,c))
if (process.argv.includes('--chrome')) {
  const dir = mkdtempSync(tmpdir() + '/nullblood-kernels-')
  try {
    const data = bytes => "Uint8Array.from(atob('" + bytes.toString('base64') + "'), c => c.charCodeAt(0))"
    const page = dir + '/bench.html'
    writeFileSync(page, `<!doctype html><body><pre></pre><script>
      try { document.querySelector("pre").textContent = (${suite})(${data(blood)},${data(c)}) }
      catch (e) { document.querySelector("pre").textContent = 'ERROR ' + e.stack }
      document.currentScript.remove()
    </script>`)
    console.log(execFileSync(chrome,['--version'],{encoding:'utf8'}).trim())
    const dom = execFileSync(chrome,['--headless','--disable-gpu','--disable-background-networking',
      '--user-data-dir='+dir+'/profile','--no-first-run','--dump-dom',pathToFileURL(page).href],
      {encoding:'utf8',timeout:50000})
    const table = dom.match(/<pre>([\s\S]*?)<\/pre>/)?.[1]
    if (!table?.startsWith('ns/item')) throw Error(table || 'No Chrome output')
    console.log(table)
  } finally { rmSync(dir,{recursive:true,force:true,maxRetries:3}) }
}
