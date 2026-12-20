import { cleanTheme, installTheme, maxBytes, readJson } from '../src/theme.ts'
import { renderFrame } from '../src/render.ts'
export { themeUrl } from '../src/theme.ts'

const builtins = [
  ['forest', 'Forest', '#0f1d1d'], ['dark-plus', 'VS Code Dark+', '#1e1e1e'],
  ['light-plus', 'VS Code Light+', '#fff'], ['github-dark', 'GitHub Dark', '#24292e'],
  ['github-light', 'GitHub Light', '#fff'], ['dracula', 'Dracula', '#282a36'],
  ['nord', 'Nord', '#2e3440'], ['catppuccin-mocha', 'Catppuccin Mocha', '#1e1e2e'],
  ['catppuccin-latte', 'Catppuccin Latte', '#eff1f5'], ['tokyo-night', 'Tokyo Night', '#1a1b26'],
  ['one-dark-pro', 'One Dark Pro', '#282c34'], ['rose-pine-dawn', 'Rosé Pine Dawn', '#faf4ed'],
  ['solarized-light', 'Solarized Light', '#fdf6e3'], ['monokai', 'Monokai', '#272822'],
  ['material-theme-lighter', 'Material Lighter', '#fafafa'], ['vitesse-light', 'Vitesse Light', '#fff'],
]
const sample = {
  name: 'Aurora', type: 'dark',
  colors: { 'editor.background': '#1b1734', 'editor.foreground': '#f4efff', focusBorder: '#ff9cc4' },
  tokenColors: [
    { scope: 'keyword, storage', settings: { foreground: '#ff9cc4', fontStyle: 'bold' } },
    { scope: 'entity.name.function, support.function', settings: { foreground: '#65e5ed' } },
    { scope: 'string', settings: { foreground: '#b7ef96' } },
    { scope: 'constant, support.type', settings: { foreground: '#ffcb79' } },
  ],
}
const get = id => document.getElementById(id)
const storageKey = 'codeembed.themes.v1'
const library = get('library')
const notice = get('notice')
const cards = get('cards')
const select = get('theme')
const saved = new Map()
const query = new URLSearchParams(location.search)

function add(id, name, bg) {
  const option = new Option(name, id)
  option.dataset.bg = bg
  select.add(option)
}

async function remember(theme) {
  const id = await installTheme(theme)
  if (!saved.has(id)) {
    saved.set(id, theme)
    add(id, theme.name, theme.colors['editor.background'])
    get('count').textContent = saved.size
  }
  return id
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...saved.values()]))
    get('storage-warning').hidden = true
  } catch {
    get('storage-warning').hidden = false
  }
}

function choose(id) {
  select.value = id
  library.close()
  select.dispatchEvent(new Event('input', { bubbles: true }))
  get('preview').click()
}

export function download(theme) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' }))
  a.download = (theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'theme') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

function card(id, name) {
  const tile = document.createElement('div')
  const button = document.createElement('button')
  button.className = 'tile'
  button.setAttribute('aria-pressed', String(select.value === id))
  button.onclick = () => choose(id)
  const preview = document.createElement('span')
  preview.setAttribute('aria-hidden', 'true')
  button.append(preview, name)
  tile.append(button)
  cards.append(tile)
  if (saved.has(id)) {
    const remove = document.createElement('button')
    remove.textContent = 'Remove'
    remove.onclick = () => {
      if (select.value === id) {
        select.value = 'forest'
        select.dispatchEvent(new Event('input', { bubbles: true }))
      }
      Array.from(select.options).find(option => option.value === id).remove()
      saved.delete(id)
      save()
      openPanel('saved')
    }
    const file = document.createElement('button')
    file.textContent = 'Download'
    file.onclick = () => download(saved.get(id))
    tile.append(file, remove)
  }
  // Reuse the embed renderer so the swatches show actual token colors and font styles.
  renderFrame("function greet(name) {\n  return 'Hi ' + name;\n}", { language: 'ts', theme: id }).then(html => {
    const template = document.createElement('template')
    template.innerHTML = html
    const frame = template.content.querySelector('.ce-frame')
    preview.style.background = frame.style.getPropertyValue('--ce-bg')
    preview.style.color = frame.style.getPropertyValue('--ce-fg')
    for (const line of frame.querySelectorAll('.ce-text')) preview.append(line, '\n')
  }).catch(() => { preview.textContent = 'Preview unavailable' })
}

function openPanel(panel) {
  get('count').textContent = saved.size
  for (const tab of library.querySelectorAll('[data-panel]')) {
    tab.setAttribute('aria-pressed', String(panel === tab.dataset.panel))
  }
  notice.textContent = ''
  cards.replaceChildren()
  get('upload').hidden = panel !== 'upload'
  cards.hidden = panel === 'upload'
  if (panel === 'gallery') {
    for (const [id, name] of builtins) card(id, name)
  } else if (panel === 'saved') {
    if (!saved.size) notice.textContent = 'Import a theme to save it in this browser.'
    for (const [id, theme] of saved) card(id, theme.name)
  }
  if (!library.open) library.showModal()
  get('library-body').scrollTop = 0
}

let importing = false
async function importThemes(file) {
  if (importing) return
  importing = true
  get('apply').disabled = get('drop').disabled = true
  openPanel('upload')
  notice.textContent = 'Reading theme…'
  try {
    let themes, skipped = 0
    if (file && /\.vsix$/i.test(file.name)) {
      const { extract } = await import('./vsix.js')
      ;({ themes, skipped } = await extract(file))
    } else {
      if (file && !/\.jsonc?$/i.test(file.name)) throw Error('Choose a JSON, JSONC or VSIX file.')
      if (file && file.size > maxBytes) throw Error('A theme file must be 2 MiB or smaller.')
      const raw = readJson(file ? await file.text() : get('paste').value)
      themes = [cleanTheme(raw, raw.name || file?.name.replace(/\.jsonc?$/i, ''))]
    }
    const ids = []
    for (const theme of themes) ids.push(await remember(theme))
    save()
    if (!file) get('paste').value = ''
    if (!library.open) return
    if (ids.length === 1 && !skipped) return choose(ids[0])
    openPanel('saved')
    cards.replaceChildren()
    for (const id of new Set(ids)) card(id, saved.get(id).name)
    notice.textContent = 'Pick a theme from this extension.' + (skipped ? ' Skipped ' + skipped + ' unsupported themes.' : '')
      + (get('storage-warning').hidden ? '' : ' ' + get('storage-warning').textContent)
  } catch (error) {
    notice.textContent = error.message || 'Unable to read this file.'
    get('library-body').scrollTop = 0
  } finally {
    importing = false
    get('apply').disabled = get('drop').disabled = false
  }
}

export function currentTheme() {
  return saved.get(select.value)
}

export async function setupLibrary() {
  for (const entry of builtins) add(...entry)
  if (builtins.some(([id]) => id === query.get('theme'))) select.value = query.get('theme')
  if (query.get('focus') === '1') get('settings').elements.focus.checked = true
  try {
    for (const raw of JSON.parse(localStorage.getItem(storageKey) || '[]')) await remember(cleanTheme(raw))
  } catch {
    get('storage-warning').hidden = false
  }
  for (const tab of library.querySelectorAll('[data-panel]')) tab.onclick = () => openPanel(tab.dataset.panel)
  get('browse').onclick = () => openPanel('gallery')
  get('import').onclick = () => openPanel('upload')
  get('dismiss').onclick = () => library.close()
  library.onclose = () => {
    const url = new URL(location.href)
    if (!url.searchParams.has('themes') && url.searchParams.get('import') !== 'sample') return
    url.searchParams.delete('themes')
    url.searchParams.delete('import')
    history.replaceState(history.state, '', url)
  }
  get('drop').onclick = () => get('file-picker').click()
  get('file-picker').onchange = e => {
    const file = e.target.files[0]
    if (file) importThemes(file)
    e.target.value = ''
  }
  get('sample').onclick = () => {
    get('paste').value = JSON.stringify(sample, null, 2)
    notice.textContent = ''
  }
  get('apply').onclick = () => importThemes()
  document.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault()
  })
  document.addEventListener('drop', e => {
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    if (!get('export').open) importThemes(e.dataTransfer.files[0])
  })
  if (query.has('themes')) openPanel('gallery')
  else if (query.get('import') === 'sample') {
    openPanel('upload')
    get('sample').click()
  }
}
