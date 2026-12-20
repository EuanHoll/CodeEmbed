import { build, context } from 'esbuild'
import { appendFile, copyFile, mkdir, readFile, readdir, rm } from 'node:fs/promises'

const dev = process.argv.includes('--dev')
const site = dev ? 'demo' : 'site'
const options = {
  entryPoints: { 'code-embed': 'src/code-embed.ts', render: 'src/render.ts' },
  outdir: 'dist',
  banner: { js: '/*! CodeEmbed | PolyForm Noncommercial 1.0.0 | https://polyformproject.org/licenses/noncommercial/1.0.0 */' },
  loader: { '.css': 'text' },
  bundle: true, splitting: true, format: 'esm', target: 'es2022',
  chunkNames: 'chunks/[name]-[hash]', minify: !dev,
}
if (!dev) {
  await rm('site', { recursive: true, force: true })
  await rm('dist/chunks', { recursive: true, force: true })
  await mkdir('site')
  for (const file of ['index.html', 'demo.css', 'demo.js']) {
    await copyFile('demo/' + file, 'site/' + file)
  }
}
await mkdir(site + '/fonts', { recursive: true })
for (const name of ['inter', 'jetbrains-mono']) {
  const pkg = 'node_modules/@fontsource-variable/' + name
  await copyFile(pkg + '/files/' + name + '-latin-wght-normal.woff2', site + '/fonts/' + name + '.woff2')
  await copyFile(pkg + '/LICENSE', site + '/fonts/' + name + '-LICENSE.txt')
}
// Keep the playground's gallery and archive reader out of the embeddable package.
const playground = {
  ...options, outdir: site + '/lib',
  entryPoints: { ...options.entryPoints, 'chunks/library': 'demo/library.js' },
}
if (dev) {
  const ctx = await context(playground)
  await ctx.watch()
  await ctx.serve({ servedir: 'demo', host: '127.0.0.1', port: 4173 })
  console.log('CodeEmbed running at http://127.0.0.1:4173')
} else {
  await Promise.all([buildWithNotices(options), buildWithNotices(playground)])
  await copyFile('LICENSE', 'dist/LICENSE')
}

// Keep licence notices with each distributable entry, even when a site
// serves only JS files. Derive the list from the actual bundle inputs.
async function buildWithNotices(config) {
  const { metafile } = await build({ ...config, metafile: true })
  const packages = new Set()
  for (const output of Object.values(metafile.outputs)) {
    for (const file of Object.keys(output.inputs)) {
      const name = file.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1]
      if (name) packages.add(name)
    }
  }
  const notices = new Map()
  for (const name of [...packages].sort()) {
    const root = 'node_modules/' + name
    const files = await readdir(root)
    const license = files.find(file => /^licen[cs]e(?:\.md|\.txt)?$/i.test(file))
    if (!license) throw Error('Missing licence for ' + name)
    const text = (await readFile(root + '/' + license, 'utf8')).replaceAll('\r\n', '\n').trim()
    if (!notices.has(text)) notices.set(text, [])
    notices.get(text).push(name)
  }
  const body = [...notices].map(([text, names]) => names.join(', ') + '\n\n' + text).join('\n\n')
  const comment = '\n/*! Third-party notices\n\n' + body.replaceAll('*/', '* /') + '\n*/\n'
  for (const entry of Object.keys(config.entryPoints)) {
    await appendFile(config.outdir + '/' + entry + '.js', comment)
  }
}
