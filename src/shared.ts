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

export const attributes = ['id', 'file', 'language', 'theme', 'start', 'highlight', 'added', 'removed', 'focus', 'wrap'] as const
