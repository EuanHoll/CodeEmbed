import { createHighlighterCore, type ThemeRegistration } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

const languages = {
  typescript: () => import('@shikijs/langs/typescript'),
  javascript: () => import('@shikijs/langs/javascript'),
  tsx: () => import('@shikijs/langs/tsx'),
  jsx: () => import('@shikijs/langs/jsx'),
  python: () => import('@shikijs/langs/python'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
  json: () => import('@shikijs/langs/json'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  rust: () => import('@shikijs/langs/rust'),
  go: () => import('@shikijs/langs/go'),
  sql: () => import('@shikijs/langs/sql'),
  zig: () => import('@shikijs/langs/zig'),
  cpp: () => import('@shikijs/langs/cpp'),
  java: () => import('@shikijs/langs/java'),
  yaml: () => import('@shikijs/langs/yaml'),
}
const aliases = new Map(Object.entries({
  ts: 'typescript', js: 'javascript', py: 'python', sh: 'shellscript', bash: 'shellscript',
  rs: 'rust', yml: 'yaml', 'c++': 'cpp',
}))
const names = new Map(Object.entries({
  typescript: 'TypeScript', javascript: 'JavaScript', python: 'Python', html: 'HTML',
  css: 'CSS', json: 'JSON', shellscript: 'Shell', rust: 'Rust', go: 'Go', sql: 'SQL',
  zig: 'Zig', cpp: 'C++', java: 'Java', yaml: 'YAML', tsx: 'TSX', jsx: 'JSX', text: 'Text',
}))

const forest: ThemeRegistration = {
  name: 'forest', type: 'dark', fg: '#e5f5f2', bg: '#0f1d1d',
  colors: {
    'editor.background': '#0f1d1d', 'editor.foreground': '#e5f5f2',
    'editorLineNumber.foreground': '#729a93', 'focusBorder': '#58dfaf',
  },
  tokenColors: [
    { scope: ['keyword', 'storage', 'variable.language'], settings: { foreground: '#69e8ba', fontStyle: 'bold' } },
    { scope: ['keyword.operator', 'punctuation.accessor'], settings: { foreground: '#96c5bd', fontStyle: '' } },
    { scope: ['entity.name.function', 'support.function'], settings: { foreground: '#71ccff' } },
    { scope: ['support.type', 'entity.name.type', 'support.class', 'storage.type.primitive'], settings: { foreground: '#ffd17c', fontStyle: '' } },
    { scope: 'constant', settings: { foreground: '#ffac67' } },
    { scope: 'string', settings: { foreground: '#a2e9a1' } },
    { scope: 'comment', settings: { foreground: '#83a49e', fontStyle: 'italic' } },
  ],
}
const themes = {
  'github-dark': () => import('@shikijs/themes/github-dark'),
  'github-light': () => import('@shikijs/themes/github-light'),
  'dracula': () => import('@shikijs/themes/dracula'),
  'nord': () => import('@shikijs/themes/nord'),
  'dark-plus': () => import('@shikijs/themes/dark-plus'),
  'light-plus': () => import('@shikijs/themes/light-plus'),
  'catppuccin-mocha': () => import('@shikijs/themes/catppuccin-mocha'),
  'catppuccin-latte': () => import('@shikijs/themes/catppuccin-latte'),
  'tokyo-night': () => import('@shikijs/themes/tokyo-night'),
  'one-dark-pro': () => import('@shikijs/themes/one-dark-pro'),
  'rose-pine-dawn': () => import('@shikijs/themes/rose-pine-dawn'),
  'solarized-light': () => import('@shikijs/themes/solarized-light'),
  'monokai': () => import('@shikijs/themes/monokai'),
  'material-theme-lighter': () => import('@shikijs/themes/material-theme-lighter'),
  'vitesse-light': () => import('@shikijs/themes/vitesse-light'),
}

const core = createHighlighterCore({ engine: createJavaScriptRegexEngine(), themes: [forest], langs: [] })

export async function registerTheme(theme: ThemeRegistration) {
  if (!theme.name) throw new Error('Provide a name for the theme')
  await (await core).loadTheme(theme)
}

export async function highlight(code: string, language = 'text', theme = 'forest') {
  const highlighter = await core
  const key = language.toLowerCase()
  const name = aliases.get(key) ?? key
  const lang = Object.hasOwn(languages, name) ? name as keyof typeof languages : 'text'
  if (lang !== 'text' && !highlighter.getLoadedLanguages().includes(lang)) {
    await highlighter.loadLanguage(languages[lang])
  }
  if (!highlighter.getLoadedThemes().includes(theme)) {
    if (Object.hasOwn(themes, theme)) await highlighter.loadTheme(themes[theme as keyof typeof themes])
    else theme = 'forest'
  }
  const palette = highlighter.getTheme(theme)
  const tokens = highlighter.codeToTokensBase(code, { lang, theme })
  return { tokens, palette, label: names.get(name) || language || 'Text' }
}
