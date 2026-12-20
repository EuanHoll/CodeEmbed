import { parse, type ParseError } from 'jsonc-parser'
import { registerTheme } from './highlight.js'

export const maxBytes = 2 * 1024 * 1024
const encoder = new TextEncoder()

export function readJson(text: string) {
  if (encoder.encode(text).length > maxBytes) throw Error('A theme file must be 2 MiB or smaller.')
  const errors: ParseError[] = []
  const value = parse(text.replace(/^\uFEFF/, ''), errors, { allowTrailingComma: true })
  if (errors.length || !value || Array.isArray(value) || typeof value !== 'object') {
    throw Error('Expected a JSON theme object. Check the formatting and try again.')
  }
  return value
}

function color(value: unknown): string | undefined {
  return typeof value === 'string' && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value) ? value : undefined
}

// Project untrusted data onto the small subset used by the viewer. Never pass
// arbitrary extension fields, CSS declarations or theme identifiers to Shiki.
export function cleanTheme(raw: any, label?: string, kind?: string) {
  if (!raw || typeof raw !== 'object') throw Error('Expected a theme object.')
  if (raw.include || typeof raw.tokenColors === 'string') {
    throw Error('This theme references other files. Import its VSIX or export the resolved theme from VS Code.')
  }
  const rules = raw.tokenColors ?? raw.settings ?? []
  if (!Array.isArray(rules) || rules.length > 5000) throw Error('Expected up to 5,000 TextMate color rules.')
  const tokenColors = []
  let bg = color(raw.colors?.['editor.background']) ?? color(raw.bg)
  let fg = color(raw.colors?.['editor.foreground']) ?? color(raw.fg)
  for (const rule of rules) {
    const settings = rule?.settings
    if (!settings || typeof settings !== 'object') continue
    const foreground = color(settings.foreground)
    if (!rule.scope) {
      bg ??= color(settings.background)
      fg ??= foreground
      continue
    }
    const scopes: unknown[] = Array.isArray(rule.scope) ? rule.scope : [rule.scope]
    const scope = scopes.flatMap(s => typeof s === 'string' ? s.split(',') : [])
      .map(s => s.trim()).filter(s => s && s.length <= 2048)
    const style = settings.fontStyle
    const fontStyle = typeof style === 'string' && /^(?:(?:italic|bold|underline|strikethrough)\b|\s)*$/.test(style)
      ? style : undefined
    if (scope.length && (foreground || fontStyle !== undefined)) {
      tokenColors.push({ scope, settings: { foreground, fontStyle } })
    }
  }
  if (!bg && !fg && !tokenColors.length) throw Error('No editor colors or TextMate token colors found.')
  const variant = kind || raw.type
  const rgb = bg?.slice(1).match(bg.length <= 5 ? /./g : /../g)?.map(c => parseInt(c[0], 16))
  const light = variant ? ['light', 'vs', 'hc-light'].includes(variant) :
    !!rgb && rgb[0] * 3 + rgb[1] * 6 + rgb[2] > 80
  const type = light ? 'light' as const : 'dark' as const
  const colors: Record<string, string> = {
    'editor.background': bg ?? (light ? '#ffffff' : '#1e1e1e'),
    'editor.foreground': fg ?? (light ? '#24292f' : '#d4d4d4'),
  }
  const accent = color(raw.colors?.focusBorder)
  if (accent) colors.focusBorder = accent
  const name = [label, raw.name, 'Imported theme'].find(v => typeof v === 'string' && v.trim()).trim().slice(0, 100)
  const theme = { name, type, colors, tokenColors }
  if (encoder.encode(JSON.stringify(theme)).length > maxBytes) throw Error('The merged theme exceeds 2 MiB.')
  return theme
}

export async function installTheme(theme: ReturnType<typeof cleanTheme>) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(theme)))
  const id = 'custom-' + Array.from(new Uint8Array(digest, 0, 12), n => n.toString(16).padStart(2, '0')).join('')
  await registerTheme({ ...structuredClone(theme), name: id })
  return id
}

export function themeUrl(text: string) {
  const url = new URL(text, document.baseURI)
  if (!text.trim() || url.username || url.password ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw Error('Use an HTTPS URL or a path on your site.')
  }
  return url.href
}

async function readHosted(text: string) {
  const response = await fetch(themeUrl(text), {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000),
  })
  if (!response.ok || !response.body) throw Error('Unable to load theme JSON.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0, json = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) return json + decoder.decode()
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw Error('Theme exceeds 2 MiB.')
    }
    json += decoder.decode(value, { stream: true })
  }
}

export async function loadEmbedTheme(data: string | null, url: string | null) {
  return installTheme(cleanTheme(readJson(data ?? await readHosted(url!))))
}
