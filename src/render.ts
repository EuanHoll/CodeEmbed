import type { ThemedToken } from 'shiki/core'
import { highlight } from './highlight.js'
import { escapeHtml as esc, firstLine, matcher, attributes, type Options } from './shared.js'
import css from './viewer.css'

export { registerTheme } from './highlight.js'
export type { Options } from './shared.js'

function color(value?: string) {
  return value && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value) ? value : ''
}

function tokenHtml(token: ThemedToken) {
  const font = Math.max(0, token.fontStyle ?? 0)
  const fg = color(token.color)
  const style = [
    fg && 'color:' + fg, font & 1 && 'font-style:italic',
    font & 2 && 'font-weight:700', font & 4 && 'text-decoration:underline',
  ].filter(Boolean).join(';')
  return style ? `<span style="${style}">${esc(token.content)}</span>` : esc(token.content)
}

const copy = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/></svg>'

export async function renderFrame(code: string, options: Options) {
  const { tokens, palette, label } = await highlight(code.replace(/\r\n?/g, '\n'), options.language, options.theme)
  const light = palette.type === 'light'
  const start = firstLine(options.start)
  const marked = matcher(options.highlight)
  const added = matcher(options.added)
  const removed = matcher(options.removed)
  const style = [
    '--ce-bg:' + (color(palette.bg) || (light ? '#ffffff' : '#101820')),
    '--ce-fg:' + (color(palette.fg) || (light ? '#15191b' : '#efffff')),
    '--ce-tint:' + (color(palette.colors?.focusBorder) || (light ? '#0969da' : '#88caff')),
    '--ce-digits:' + String(start + tokens.length - 1).length,
  ].join(';')
  const rows = tokens.map((line, index) => {
    const n = start + index
    const diff = added(n) ? ' added' : removed(n) ? ' removed' : ''
    const marker = marked(n) ? ' marked' : ''
    const anchor = options.id ? ' id="' + esc(options.id) + '-L' + n + '"' : ''
    return `<span class="ce-row${marker}${diff}"${anchor}><button type="button" class="ce-num" data-n="${n}" aria-label="Select line ${n}${diff}" aria-pressed="${marked(n)}"></button><span class="ce-text">${line.map(tokenHtml).join('')}</span></span>`
  }).join('\n')
  const file = options.file ? `<span class="ce-file" title="${esc(options.file)}">${esc(options.file)}</span>` : ''
  const link = options.id ? '<button type="button" class="ce-link" title="Copy line link" aria-label="Copy line link">Link</button>' : ''
  return `<style>${css}</style><div class="ce-frame${light ? ' light' : ''}" style="${style}">
    <div class="ce-bar">${file}<span class="ce-lang">${esc(label)}</span>
      <span class="ce-actions">${link}<button type="button" class="ce-copy" aria-label="Copy code" title="Copy code">${copy}</button></span>
      <span role="status" class="ce-status"></span>
    </div>
    <pre tabindex="0" aria-label="${esc(options.file || label)}"><code>${rows}</code></pre>
  </div>`
}

export async function renderCode(code: string, options: Options = {}) {
  const attrs = attributes.map(key => {
    const value = options[key]
    if (value === true) return ' ' + key
    return value == null || value === false ? '' : ' ' + key + '="' + esc(String(value)) + '"'
  }).join('')
  return `<code-embed${attrs}>${await renderFrame(code, options)}</code-embed>`
}
