// Compile identical scalar loops with one attribute changed. The generated
// file stays in the build directory. Fail if a helper moves or changes name.
import {readFileSync, writeFileSync} from 'node:fs'

const source = ['transform', 'cull', 'particles', 'grid', 'radix']
  .map(file => readFileSync(file + '.blood', 'utf8')).join('\n')
const helpers = ['compose', 'visible', 'step', 'candidates', 'scatter', 'digit']
const entries = ['transform', 'cull', 'particle', 'grid', 'radix'].map(k => k + '_soa')
let output = 'namespace kernels;\n'
for (const mode of ['wrap', 'inline']) {
  for (const name of [...helpers, ...entries]) {
    const start = source.indexOf('fn ' + name + '(')
    const end = source.indexOf('\n}', start)
    if (start < 0 || end < 0) throw Error('Missing function ' + name)
    let body = source.slice(start, end + 2)
    for (const helper of helpers) body = body.replaceAll(helper + '(', helper + '_' + mode + '(')
    if (entries.includes(name)) {
      const entry = name.replace('_soa', '_' + mode)
      output += '\n@export("k_' + entry + '")\n'
      body = 'pub ' + body.replace(name + '(', entry + '(')
    } else {
      output += '\n'
      if (mode === 'inline') output += '@inline\n'
      body = 'priv ' + body
    }
    if (mode === 'wrap') output += '@overflow(wrap)\n'
    output += body + '\n'
  }
}
writeFileSync('out/pkg/variants.blood', output)
