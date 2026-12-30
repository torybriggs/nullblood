import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { blood, parts } from '../../tools/lib/colors.mjs'
import { root } from '../../tools/lib/files.mjs'
import { markdown } from '../../tools/lib/markdown.mjs'

const page = (text) => markdown(text, { link: (to) => to, picture: (to, words) => `<img src="${to}" alt="${words}">`, code: (kind, body) => `<pre class="${kind}">${body}</pre>` }).html

test('the colors keep each character of the code of the engine', () => {
  for (const file of globSync(root + '/engine/**/*.blood')) {
    const code = readFileSync(file, 'utf8')
    assert.equal(parts(code).map(([, text]) => text).join(''), code, file)
  }
})

test('a comment in a long text is a text, and a word after a point is a name', () => {
  assert.deepEqual(parts('r"\n// no\n" // yes').filter(([kind]) => kind), [['text', 'r"\n// no\n"'], ['note', '// yes']])
  assert.deepEqual(blood('a.move <b>'), ['a.move &lt;b&gt;'])
})

test('a document cannot put HTML in the page', () => {
  assert.equal(page('Run `tools/x <game>` for "a" <script>'), '<p>Run <code>tools/x &lt;game&gt;</code> for “a” &lt;script&gt;</p>')
  assert.equal(page('[a](b"c)'), '<p><a href="b&quot;c">a</a></p>')
})

test('a cell can have a line in its code', () => {
  assert.match(page('| a | b |\n| --- | --: |\n| `x | y` | 2 \\| 3 |'), /<td><code>x \| y<\/code><\/td><td class="right">2 \| 3<\/td>/)
  assert.throws(() => page('| a | b |\n| --- | --- |\n| 1 |'), /1 cells in a table of 2/)
})

test('a list keeps its code, its second text and its lists', () => {
  assert.equal(page('1. one\n\n   ```sh\n   a\n     b\n   ```\n2. two\n   more\n   - in'), '<ol><li>one\n<pre class="sh">a\n  b</pre></li>\n<li>two more\n<ul><li>in</li></ul></li></ol>')
})

test('three facts with names keep their lines, and other text does not', () => {
  assert.equal(page('Build: a\nb\nStart with: 2\nMistake: c'), '<p><strong>Build:</strong> a b<br>\n<strong>Start with:</strong> 2<br>\n<strong>Mistake:</strong> c</p>')
  assert.equal(page('Note: a\nb\nOther: c'), '<p>Note: a b Other: c</p>')
})

test('a name in code starts no fact, and the words of a picture have no tags', () => {
  assert.equal(page('How: `echo "OK. Name: Bob"`\nWhy: b\nEnd: c'), '<p><strong>How:</strong> <code>echo &quot;OK. Name: Bob&quot;</code><br>\n<strong>Why:</strong> b<br>\n<strong>End:</strong> c</p>')
  const alt = []
  markdown('![See `a.md` & "b"](x.webp)', { link: String, picture: (_, words) => { alt.push(words); return '' }, code: String })
  assert.deepEqual(alt, ['See a.md & “b”'])
})

test('two headings with the same words have two names', () => {
  assert.equal(page('## The loop\n## The loop'), '<h2 id="the-loop">The loop</h2>\n<h2 id="the-loop-1">The loop</h2>')
})

test('each page is there, each guide in the text has a page or a file, and each link between pages goes to a page', () => {
  const out = mkdtempSync(join(tmpdir(), 'nullblood-pages-'))
  try {
    execFileSync(join(root, 'tools/docs'), [out], { stdio: 'pipe' }) // It stops at a name or a link of nothing.
    const files = globSync(out + '/**/index.html')
    assert.equal(files.length, JSON.parse(readFileSync(join(root, 'docs/pages.json'))).flatMap((g) => g.pages).length)
    for (const file of files) for (const [, to] of readFileSync(file, 'utf8').matchAll(/(?:href|src)="(\.[^"#]*)/g)) {
      const path = join(dirname(file), to)
      assert.ok(!path.startsWith(out) || existsSync(path), `${file}: ${to}`)
    }
  } finally { rmSync(out, { recursive: true }) }
})
