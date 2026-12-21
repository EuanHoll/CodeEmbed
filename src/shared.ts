export interface Options {
  id?: string
  file?: string
  language?: string
  theme?: string
  start?: number
  highlight?: string
  added?: string
  removed?: string
  focus?: boolean
  wrap?: boolean
  readonly?: boolean
}

export function firstLine(value?: number) {
  return Number.isSafeInteger(value) && value! > 0 && value! <= 1_000_000_000 ? value! : 1
}

// Test membership without expanding potentially huge ranges into arrays.
export function matcher(spec = '') {
  const ranges = spec.split(',').flatMap(part => {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part)
    return match ? [[Number(match[1]), Number(match[2] ?? match[1])]] : []
  })
  return (line: number) => ranges.some(([low, high]) => low <= line && line <= high)
}

export function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export const attributes = ['id', 'file', 'language', 'theme', 'start', 'highlight', 'added', 'removed', 'focus', 'wrap', 'readonly'] as const

// Read-only numbers are plain text, so they can't be focused, pressed or selected.
export function lineNumber(n: number, diff: string, pressed: boolean, readonly?: boolean) {
  return readonly
    ? `<span class="ce-num" data-n="${n}"></span>`
    : `<button type="button" class="ce-num" data-n="${n}" aria-label="Select line ${n}${diff}" aria-pressed="${pressed}"></button>`
}

export const linkButton = '<button type="button" class="ce-link" title="Copy line link" aria-label="Copy line link">Link</button>'
