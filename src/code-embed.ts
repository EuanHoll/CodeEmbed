import { attributes, firstLine, lineNumber, linkButton, matcher, type Options } from './shared.js'
import type { ThemeRegistration } from 'shiki/core'
import { trackDrag } from './drag.js'

// Compress runs in document order so copying, links and exports use the same lines.
function ranges(lines: number[]) {
  const parts = []
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i]
    while (lines[i + 1] === lines[i] + 1) i++
    parts.push(first === lines[i] ? String(first) : first + '-' + lines[i])
  }
  return parts.join(',')
}

export async function registerTheme(theme: ThemeRegistration) {
  return (await import('./render.js')).registerTheme(theme)
}

export class CodeEmbed extends HTMLElement {
  static observedAttributes = [...attributes, 'theme-data', 'theme-src']
  private source?: string
  private version = 0
  private anchor?: number
  private selection = ''
  private timer?: number
  private active = false
  private cancelDrag?: () => void
  private ignoreClick = false

  get selectedLines() { return this.selection }
  get readOnly() { return this.hasAttribute('readonly') }
  set readOnly(value: boolean) { this.toggleAttribute('readonly', !!value) }
  get code() { return this.source ?? this.textContent ?? '' }
  set code(value: string) {
    this.source = value
    if (this.active) this.render()
  }

  connectedCallback() {
    this.addEventListener('pointerdown', this.onPointerDown)
    this.addEventListener('click', this.onClick)
    this.addEventListener('keydown', this.onKey)
    window.addEventListener('hashchange', this.onHash)
    // Let the HTML parser finish inserting the original snippet first.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', this.start, { once: true })
    else this.start()
  }

  disconnectedCallback() {
    this.cancelDrag?.()
    this.removeEventListener('pointerdown', this.onPointerDown)
    this.active = false
    this.version++
    document.removeEventListener('DOMContentLoaded', this.start)
    this.removeEventListener('click', this.onClick)
    this.removeEventListener('keydown', this.onKey)
    window.removeEventListener('hashchange', this.onHash)
    window.clearTimeout(this.timer)
  }

  private start = () => {
    this.active = true
    if (this.source === undefined && this.querySelector(':scope > .ce-frame')) {
      this.source = this.querySelector('.ce-frame code')!.textContent ?? ''
      this.syncReadOnly()
      this.onHash()
    } else {
      this.source ??= (this.querySelector('pre') ?? this).textContent ?? ''
      this.render()
    }
  }

  attributeChangedCallback(name: string, previous: string | null, value: string | null) {
    if (!this.active || previous === value) return
    if (name === 'highlight') this.select(this.selection)
    else if (name === 'readonly') {
      if ((previous === null) !== (value === null)) this.toggleReadOnly()
    }
    else if (name !== 'focus' && name !== 'wrap') this.render()
  }

  private async render() {
    const version = ++this.version
    const options: Options = {
      id: this.id || undefined, file: this.getAttribute('file') ?? undefined,
      language: this.getAttribute('language') ?? undefined, theme: this.getAttribute('theme') ?? undefined,
      start: Number(this.getAttribute('start')), highlight: this.getAttribute('highlight') ?? undefined,
      added: this.getAttribute('added') ?? undefined, removed: this.getAttribute('removed') ?? undefined,
      readonly: this.readOnly,
    }
    try {
      const { renderFrame } = await import('./render.js')
      const data = this.getAttribute('theme-data')
      const url = this.getAttribute('theme-src')
      if (data !== null || url !== null) {
        const { loadEmbedTheme } = await import('./theme.js')
        options.theme = await loadEmbedTheme(data, url)
      }
      if (version !== this.version) return
      const html = await renderFrame(this.code, options)
      if (version !== this.version) return
      this.cancelDrag?.()
      this.innerHTML = html
      // The attribute may have changed while the frame was rendering.
      this.syncReadOnly()
      if (this.id) this.onHash()
      else this.select(this.selection)
    } catch (error) {
      if (version !== this.version) return
      const pre = document.createElement('pre')
      pre.textContent = this.code
      this.replaceChildren(pre)
      this.dispatchEvent(new CustomEvent('code-error', { detail: error }))
    }
  }

  // Swap the gutter between buttons and plain numbers without re-highlighting,
  // so pre-rendered viewers never need the syntax engine for this. Runs after
  // every render and upgrade too, because the attribute can change while the
  // element is detached and its callbacks are inactive.
  private syncReadOnly() {
    const readonly = this.readOnly
    const focused = this.contains(document.activeElement) && document.activeElement!.classList.contains('ce-num')
    this.querySelectorAll<HTMLElement>('.ce-num').forEach(num => {
      if ((num.tagName === 'BUTTON') !== readonly) return
      const row = num.closest('.ce-row')!
      const diff = row.classList.contains('added') ? ' added' : row.classList.contains('removed') ? ' removed' : ''
      num.outerHTML = lineNumber(Number(num.dataset.n), diff, row.classList.contains('marked'), readonly)
    })
    // Keep keyboard users inside the viewer when their line number is replaced.
    if (focused && !this.contains(document.activeElement)) this.querySelector<HTMLElement>('.ce-frame pre')?.focus()
    if (readonly) this.querySelector('.ce-link')?.remove()
    else if (this.id && !this.querySelector('.ce-link')) {
      this.querySelector('.ce-actions')?.insertAdjacentHTML('afterbegin', linkButton)
    }
    if (readonly && this.selection) {
      this.select('')
      this.notifySelection()
    }
  }

  private toggleReadOnly() {
    this.cancelDrag?.()
    this.syncReadOnly()
    if (!this.readOnly && this.id) this.onHash()
  }

  private onHash = () => {
    this.cancelDrag?.()
    // Readers can't change a read-only viewer, including through the URL.
    if (this.readOnly) return
    let hash = location.hash.slice(1)
    try { hash = decodeURIComponent(hash) } catch { /* malformed fragment */ }
    const prefix = this.id + '-L'
    const range = this.id && hash.startsWith(prefix) ? hash.slice(prefix.length) : ''
    const parts = range.split(',').map(part => /^L?(\d+)(?:-L?(\d+))?$/.exec(part))
    const start = firstLine(Number(this.getAttribute('start')))
    const rows = this.querySelectorAll('.ce-row')
    const previous = this.selection
    if (parts.every(part => {
      const low = Number(part?.[1]), high = Number(part?.[2] ?? low)
      return low >= start && low <= high && high < start + rows.length
    })) {
      const included = matcher(range.replaceAll('L', ''))
      const lines = Array.from(rows, (_, i) => start + i).filter(included)
      this.select(ranges(lines))
      this.anchor = lines[0]
      rows[lines[0] - start].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else this.select('')
    if (previous !== this.selection) this.notifySelection()
  }

  private select(range: string) {
    this.selection = range
    if (!range) this.anchor = undefined
    const marked = matcher(range || this.getAttribute('highlight') || '')
    this.querySelectorAll<HTMLElement>('.ce-num').forEach(num => {
      const active = marked(Number(num.dataset.n))
      num.closest('.ce-row')!.classList.toggle('marked', active)
      if (num.tagName === 'BUTTON' && num.getAttribute('aria-pressed') !== String(active)) {
        num.setAttribute('aria-pressed', String(active))
      }
    })
    this.querySelector('.ce-frame')?.classList.toggle('has-selection', !!range)
    const copy = this.querySelector<HTMLButtonElement>('.ce-copy')
    if (copy) {
      copy.title = range ? 'Copy selected lines' : 'Copy code'
      copy.setAttribute('aria-label', copy.title)
    }
  }

  private url(range: string) {
    const url = new URL(location.href)
    url.hash = range ? encodeURIComponent(this.id) + '-L' + range.replaceAll('-', '-L').replaceAll(',', ',L') : ''
    return url.href
  }

  private update(range: string) {
    if (this.readOnly) return
    this.select(range)
    if (this.id) {
      history.replaceState(history.state, '', this.url(range))
      document.querySelectorAll<CodeEmbed>('code-embed').forEach(other => {
        if (other !== this && other.id && other.selection) other.select('')
      })
    }
    this.notifySelection()
  }

  private notifySelection() {
    this.dispatchEvent(new CustomEvent('line-select', { detail: this.selection, bubbles: true }))
  }

  clearSelection() {
    if (this.selection) this.update('')
  }

  private onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    if (this.cancelDrag) this.cancelDrag()
    else if (!this.readOnly) this.clearSelection()
  }

  private interval(from: number, to: number, base = '', toggle = false) {
    const low = Math.min(from, to), high = Math.max(from, to)
    if (!base) return low === high ? String(low) : low + '-' + high
    const selected = matcher(base)
    const lines = Array.from(this.querySelectorAll<HTMLButtonElement>('.ce-num'), b => Number(b.dataset.n))
    return ranges(lines.filter(n => n >= low && n <= high ? !toggle || !selected(n) : selected(n)))
  }

  private onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary || this.cancelDrag || this.readOnly) return
    this.ignoreClick = false
    const button = (event.target as Element).closest<HTMLButtonElement>('.ce-num')
    if (!button) return
    const from = Number(button.dataset.n)
    const previous = this.selection
    const base = event.ctrlKey || event.metaKey ? previous : ''
    this.cancelDrag = trackDrag(button, event, line => {
      this.select(this.interval(from, line, base))
    }, (moved, cancelled) => {
      this.cancelDrag = undefined
      this.ignoreClick = moved || cancelled
      if (cancelled) this.select(previous)
      else if (moved) {
        this.anchor = from
        this.update(this.selection)
      }
    })
  }

  private onClick = async (event: MouseEvent) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.classList.contains('ce-num')) {
      if (this.readOnly) return
      // Browsers synthesize a click after pointerup, including after a drag.
      if (this.ignoreClick && event.detail !== 0) return
      const n = Number(button.dataset.n)
      const from = event.shiftKey ? this.anchor ?? n : n
      this.anchor = from
      const add = event.ctrlKey || event.metaKey
      const range = this.interval(from, n, add ? this.selection : '', !event.shiftKey)
      this.update(!add && range === this.selection ? '' : range)
      return
    }
    const link = button.classList.contains('ce-link')
    if (link ? this.readOnly : !button.classList.contains('ce-copy')) return
    let text = this.code
    if (link) text = this.url(this.selection)
    else if (this.selection) {
      const start = firstLine(Number(this.getAttribute('start')))
      const selected = matcher(this.selection)
      text = text.replace(/\r\n?/g, '\n').split('\n').filter((_, i) => selected(start + i)).join('\n')
    }
    const status = this.querySelector<HTMLElement>('.ce-status')!
    try {
      await navigator.clipboard.writeText(text)
      status.textContent = link ? 'Link copied' : 'Copied'
    } catch {
      status.textContent = 'Clipboard unavailable'
    }
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => { status.textContent = '' }, 2000)
  }
}

if (!customElements.get('code-embed')) customElements.define('code-embed', CodeEmbed)

declare global {
  interface HTMLElementTagNameMap {
    'code-embed': CodeEmbed
  }
}
