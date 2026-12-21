import './lib/code-embed.js'
import { currentTheme, download, setupLibrary, themeUrl } from './lib/chunks/library.js'

const get = id => document.getElementById(id)
const viewer = get('example')
const form = get('settings')
const fields = form.elements
const source = get('source')
const initial = viewer.querySelector('pre').textContent
const dialog = get('export')
const hosted = location.hostname === 'codeembed.euanh.com'
const moduleUrl = hosted ? new URL('./lib/code-embed.js', import.meta.url).href : '/code-embed/code-embed.js'
if (hosted) {
  get('install').textContent = 'Paste this HTML into your page. Include the versioned script only once, even with multiple snippets.'
}
const workspace = document.querySelector('.workspace')
if (matchMedia('(pointer: coarse)').matches) {
  get('modifier').parentElement.textContent = 'Drag over the line numbers to highlight code. Combine ranges in Settings.'
  get('tip').textContent = 'Tap a line number to select it. Tap it again to clear.'
} else if (/Mac/.test(navigator.platform)) get('modifier').textContent = '⌘'
const tip = get('tip').innerHTML
const presets = document.querySelectorAll('[data-example]')
const languages = {typescript:'TypeScript', javascript:'JavaScript', tsx:'TSX', jsx:'JSX', python:'Python', html:'HTML', css:'CSS', json:'JSON', shellscript:'Shell', rust:'Rust', go:'Go', sql:'SQL', zig:'Zig', cpp:'C++', java:'Java', yaml:'YAML', text:'Plain text'}
for (const [value, label] of Object.entries(languages)) fields.language.add(new Option(label, value))
source.value = initial
// Open https://codeembed.euanh.com/?readonly to start with a read-only example.
if (new URLSearchParams(location.search).has('readonly')) fields.readonly.checked = true
form.onsubmit = e => e.preventDefault()

function examples() {
  const start = Number(fields.start.value)
  const count = source.value.split('\n').length
  const end = start + count - 1
  const first = count >= 8 ? start + 1 : start
  const second = count >= 8 ? start + 6 : start + 3
  return {
    single: String(Math.min(start + 2, end)),
    range: count >= 2 ? Math.min(start + 5, end - 1) + '-' + Math.min(start + 8, end) : '',
    multiple: count >= 5 ? first + '-' + (first + 1) + ',' + second + '-' + (second + 1) : '',
  }
}
for (const preset of presets) {
  preset.onclick = () => {
    clear()
    fields.highlight.value = examples()[preset.dataset.example]
    edit(false)
  }
}

function configure() {
  for (const field of fields) {
    if (!field.name || !field.validity.valid) continue
    if (field.type === 'checkbox') viewer.toggleAttribute(field.name, field.checked)
    else viewer.setAttribute(field.name, field.value)
  }
  const specs = examples()
  for (const preset of presets) {
    const spec = specs[preset.dataset.example]
    preset.disabled = !spec || !fields.start.validity.valid
    preset.title = spec || 'Add more lines to try this example'
    preset.setAttribute('aria-pressed', String(!!spec && fields.highlight.value === spec))
  }
  document.querySelector('.swatch').style.background = fields.theme.selectedOptions[0].dataset.bg
  // Playground URLs only reproduce the original sample, never a visitor's pasted source.
  const sample = source.value === initial && fields.start.value === '24'
  if (sample) viewer.id = 'example'
  else viewer.removeAttribute('id')
  get('prose').hidden = !source.hidden || !sample || viewer.readOnly
}
function selection() {
  const range = viewer.selectedLines
  get('use').hidden = get('clear').hidden = !range || !source.hidden
  if (!source.hidden) get('tip').textContent = 'Paste or edit your snippet, then switch to Preview.'
  else if (viewer.readOnly) get('tip').textContent = 'Read-only. Readers see the highlighted lines but can\'t change them.'
  else if (range) get('tip').textContent = 'Selected ' + range.replaceAll('-', '–').replaceAll(',', ', ')
  else get('tip').innerHTML = tip
}
function clear() {
  viewer.clearSelection()
  if (location.hash.startsWith('#example-L')) {
    history.replaceState(history.state, '', location.pathname + location.search)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }
}
function edit(enabled) {
  viewer.hidden = enabled
  source.hidden = !enabled
  get('preview').setAttribute('aria-pressed', String(!enabled))
  get('edit').setAttribute('aria-pressed', String(enabled))
  if (enabled) source.focus()
  else if (viewer.code !== source.value) viewer.code = source.value
  configure()
  selection()
}
function expand() {
  const expanded = workspace.classList.toggle('expanded')
  get('expand').title = expanded ? 'Collapse preview' : 'Expand preview'
  get('expand').setAttribute('aria-label', get('expand').title)
}
form.oninput = () => { clear(); configure(); selection() }
get('edit').onclick = () => edit(true)
get('preview').onclick = () => edit(false)
get('expand').onclick = expand
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]') && workspace.classList.contains('expanded')) expand()
})
get('reset').onclick = () => {
  clear()
  form.reset()
  source.value = initial
  edit(false)
}
get('clear').onclick = clear
get('use').onclick = () => {
  fields.highlight.value = viewer.selectedLines
  clear()
  configure()
}
viewer.addEventListener('line-select', selection)
source.addEventListener('input', () => { clear(); configure() })
await setupLibrary()
configure()
selection()

function show(quick) {
  if (!quick && !form.reportValidity()) return
  const snippet = document.createElement('code-embed')
  const custom = !quick && currentTheme()
  snippet.id = quick ? 'hello' : 'example'
  if (quick) {
    snippet.setAttribute('language', 'js')
    snippet.setAttribute('highlight', '1-2,4')
  } else {
    for (const [name, value] of new FormData(form)) {
      if (value && !(custom && name === 'theme')) snippet.setAttribute(name, fields[name].type === 'checkbox' ? '' : value)
    }
  }
  const pre = document.createElement('pre')
  const code = document.createElement('code')
  code.textContent = quick ? "const name = 'World';\nconst message = 'Hello ' + name;\n\nconsole.log(message);" : source.value
  pre.append(code)
  snippet.append(pre)
  get('title').textContent = quick ? 'Quick start' : 'Embed your snippet'
  get('fragment').textContent = quick ? '#hello-L1-L2,L4' : '#example-L' + fields.start.value
  get('sharing').hidden = !custom
  get('url').value = ''
  function update(external) {
    get('inline').setAttribute('aria-pressed', String(!external))
    get('hosted').setAttribute('aria-pressed', String(external))
    get('url-settings').hidden = !external
    get('url-error').textContent = ''
    get('copy').disabled = false
    get('copy').textContent = 'Copy HTML'
    if (custom) {
      snippet.removeAttribute('theme-data')
      snippet.removeAttribute('theme-src')
      if (external) {
        const url = get('url').value.trim()
        try {
          themeUrl(url)
          snippet.setAttribute('theme-src', url)
        } catch {
          if (url) get('url-error').textContent = 'Use an HTTPS URL or a path on your site.'
          get('copy').disabled = true
          get('output').value = ''
          return
        }
      } else snippet.setAttribute('theme-data', JSON.stringify(custom))
    }
    get('output').value = '<script type="module" src="' + moduleUrl + '"></script>\n\n' + snippet.outerHTML
  }
  get('download').onclick = () => download(custom)
  get('inline').onclick = () => update(false)
  get('hosted').onclick = () => { update(true); get('url').focus() }
  get('url').oninput = () => update(true)
  update(false)
  dialog.showModal()
}
get('embed').onclick = () => show(false)
get('docs').onclick = () => show(true)
get('close').onclick = () => dialog.close()
get('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(get('output').value)
    get('copy').textContent = 'Copied!'
  } catch {
    get('output').select()
    get('copy').textContent = 'Press Ctrl/Cmd + C'
  }
}
