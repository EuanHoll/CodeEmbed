import test from 'node:test'
import assert from 'node:assert/strict'
import { renderCode, registerTheme } from '../dist/render.js'

test('renders original line numbers, disjoint ranges, diffs and an empty row', async () => {
  const html = await renderCode('a\r\n\r\nb\r\nc', {
    id: 'parser', start: 24, highlight: '24, 26-27', added: '24', removed: '25', wrap: true,
  })
  assert.equal(html.match(/class="ce-row marked/g).length, 3)
  assert.match(html, /ce-row marked added" id="parser-L24"/)
  assert.match(html, /ce-row removed" id="parser-L25"/)
  assert.match(html, /ce-row marked" id="parser-L27"/)
})

test('escapes code and metadata including unrecognised languages', async () => {
  const html = await renderCode('</code><script>alert(1)</script>', {
    file: '"><svg onload=alert(2)>', id: '" onclick="test', language: '<img>', theme: 'constructor',
    highlight: '1-99999999999',
  })
  assert.doesNotMatch(html, /<script|<img|<svg onload| onclick="test/)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /ce-row marked/)
})

test('loads a VS Code-style theme and tokenises JavaScript', async () => {
  await registerTheme({
    name: 'my-theme', type: 'dark', colors: { 'editor.background': '#123456' },
    tokenColors: [{ scope: 'string', settings: { foreground: '#ff00ee' } }],
  })
  const html = await renderCode('const example = "abc"', { theme: 'my-theme', language: 'js' })
  assert.match(html, /--ce-bg:#123456/i)
  assert.match(html, /color:#ff00ee/i)
})

test('all bundled languages and theme imports resolve', async () => {
  for (const language of 'ts js tsx jsx py html css json sh rust go sql zig cpp java yaml text'.split(' ')) {
    const html = await renderCode('value = 1', { language })
    assert.match(html, /class="ce-text"/)
  }
  for (const theme of 'github-dark github-light dracula nord dark-plus light-plus catppuccin-mocha catppuccin-latte tokyo-night one-dark-pro rose-pine-dawn solarized-light monokai material-theme-lighter vitesse-light'.split(' ')) {
    assert.doesNotMatch(await renderCode('text', { theme }), /--ce-bg:#0f1d1d/i)
  }
})

test('read-only output keeps marks but renders plain, unlinked line numbers', async () => {
  const html = await renderCode('a\nb\nc\nd', {
    id: 'fixed', start: 9, highlight: '10', added: '11', removed: '12', readonly: true,
  })
  assert.match(html, /^<code-embed id="fixed" start="9" highlight="10" added="11" removed="12" readonly>/)
  assert.match(html, /class="ce-row marked" id="fixed-L10"><span class="ce-num" data-n="10"><\/span>/)
  assert.match(html, /class="ce-row added" id="fixed-L11">/)
  assert.match(html, /class="ce-row removed" id="fixed-L12">/)
  const markup = html.split('</style>')[1]
  assert.doesNotMatch(markup, /<button[^>]*ce-num|aria-pressed|Select line|ce-link/)
  assert.match(markup, /class="ce-copy"/)
  const interactive = await renderCode('a', { id: 'open', readonly: false })
  assert.match(interactive, /^<code-embed id="open"><style>/)
  assert.match(interactive, /<button type="button" class="ce-num" data-n="1" aria-label="Select line 1" aria-pressed="false">/)
  assert.match(interactive, /class="ce-link"/)
})
