import { BlobReader, ZipReader } from '@zip.js/zip.js/index-native.js'
import { cleanTheme, maxBytes, readJson } from '../src/theme.ts'

// Resolve manifest and include paths strictly inside the archive's extension directory.
function resolve(base, path) {
  if (typeof path !== 'string' || /[:\\?#\0]|^\//.test(path)) throw Error('Invalid VSIX theme path.')
  const parts = base.split('/').slice(0, -1)
  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue
    if (segment !== '..') parts.push(segment)
    else if (parts.length > 1) parts.pop()
    else throw Error('Invalid VSIX theme path.')
  }
  if (!/\.jsonc?$/i.test(parts.at(-1))) throw Error('Only JSON and JSONC color themes are supported.')
  return parts.join('/')
}

export async function extract(file) {
  if (file.size > 32 * 1024 * 1024) throw Error('Choose a VSIX smaller than 32 MiB.')
  const archive = new ZipReader(new BlobReader(file), { useWebWorkers: false })
  const files = new Map(), parsed = new Map()
  let total = 0, references = 0
  async function read(name) {
    if (parsed.has(name)) return parsed.get(name)
    const entry = files.get(name)
    if (!entry || entry.directory || entry.encrypted) throw Error('Missing or encrypted file in this VSIX.')
    if (entry.uncompressedSize > maxBytes) throw Error('A VSIX theme file exceeds 2 MiB.')
    let size = 0, content = ''
    const decoder = new TextDecoder()
    await entry.getData(new WritableStream({
      write(bytes) {
        size += bytes.byteLength
        total += bytes.byteLength
        if (size > maxBytes || total > 8 * 1024 * 1024) throw Error('VSIX theme data is too large.')
        content += decoder.decode(bytes, { stream: true })
      },
    }), { checkSignature: true })
    const json = readJson(content + decoder.decode())
    parsed.set(name, json)
    return json
  }
  async function resolveTheme(name, chain = []) {
    if (++references > 512) throw Error('Too many theme references.')
    if (chain.includes(name) || chain.length >= 12) throw Error('Circular or deeply nested theme references.')
    const raw = await read(name)
    const base = raw.include ? await resolveTheme(resolve(name, raw.include), [...chain, name]) : {}
    let rules = raw.tokenColors ?? raw.settings ?? []
    if (typeof rules === 'string') {
      const other = await resolveTheme(resolve(name, rules), [...chain, name])
      rules = other.tokenColors
    }
    if (!Array.isArray(rules) || rules.length + (base.tokenColors?.length || 0) > 5000) throw Error('Invalid or excessive token colors.')
    return {
      name: raw.name, type: raw.type || base.type,
      colors: { ...base.colors, ...raw.colors },
      tokenColors: [...(base.tokenColors || []), ...rules],
    }
  }

  try {
    for await (const entry of archive.getEntriesGenerator()) {
      if (files.size >= 10000 || files.has(entry.filename)) throw Error('Too many files or duplicate names in VSIX.')
      files.set(entry.filename, entry)
    }
    const manifest = 'extension/package.json'
    const themes = (await read(manifest)).contributes?.themes
    if (!Array.isArray(themes) || !themes.length) throw Error('No color themes found in this VSIX.')
    if (themes.length > 80) throw Error('A VSIX may contain up to 80 themes.')
    const results = [], warnings = []
    let bytes = 0
    for (const item of themes) {
      try {
        const path = resolve(manifest, item.path)
        const raw = await resolveTheme(path)
        const label = item.label?.startsWith('%') ? item.id || raw.name : item.label
        const theme = cleanTheme(raw, label || raw.name || path.split('/').at(-1), item.uiTheme)
        bytes += new Blob([JSON.stringify(theme)]).size
        results.push(theme)
      } catch (error) {
        warnings.push(error.message)
      }
      if (bytes > 12 * 1024 * 1024) throw Error('This theme collection is too large.')
    }
    if (!results.length) throw Error(warnings[0])
    return { themes: results, skipped: warnings.length }
  } finally {
    await archive.close()
  }
}
