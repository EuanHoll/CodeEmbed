import { test, expect } from '@playwright/test'
import { ZipWriter, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js'

async function vsix(themes, files) {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  for (const [name, data] of Object.entries({
    'package.json': { contributes: { themes }, main: './main.js' },
    'main.js': 'window.extensionExecuted = true',
    ...files,
  })) {
    await zip.add('extension/' + name, new TextReader(typeof data === 'string' ? data : JSON.stringify(data)))
  }
  return { name: 'themes.vsix', mimeType: 'application/zip', buffer: Buffer.from(await zip.close()) }
}

test('gallery renders all themes and works on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.goto('/?themes=1')
  await expect(page.locator('.tile .ce-text:first-child')).toHaveCount(16)
  expect(await page.locator('#library-body').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'Catppuccin Latte' }).click()
  await expect(page.locator('.ce-frame')).toHaveClass(/light/)
  await expect(page.locator('#theme')).toHaveValue('catppuccin-latte')
  await page.click('#embed')
  await expect(page.locator('#sharing')).toBeHidden()
  expect(await page.inputValue('#output')).toContain('theme="catppuccin-latte"')
})

test('paste, save, apply, download and export both ways on an independent page', async ({ page, browser }) => {
  await page.goto('/?import=sample')
  await page.click('#apply')
  await expect(page.locator('.ce-frame')).toHaveCSS('background-color', 'rgb(27, 23, 52)')
  await expect(page.locator('.ce-text span').first()).toHaveCSS('color', 'rgb(255, 156, 196)')
  await page.reload()
  await page.click('#browse')
  await page.click('[data-panel=saved]')
  await page.click('.tile')
  await page.click('#embed')
  const inline = await page.inputValue('#output')
  expect(inline).toContain('theme-data=')
  expect(inline).not.toContain('custom-')
  await page.click('#hosted')
  await page.fill('#url', 'file:///local/path.json')
  await expect(page.locator('#copy')).toBeDisabled()
  await page.fill('#url', '/colors/aurora.json')
  const hosted = await page.inputValue('#output')
  expect(hosted).toContain('theme-src="/colors/aurora.json"')
  expect(hosted).not.toContain('theme-data')
  const download = page.waitForEvent('download')
  await page.click('#download')
  const path = await (await download).path()
  const reader = await browser.newPage()
  await reader.route('**/colors/aurora.json', route => route.fulfill({ path, contentType: 'application/json' }))
  for (const html of [inline, hosted]) {
    await reader.route('**/article', route => route.fulfill({
      contentType: 'text/html', body: html.replace('/code-embed/', '/lib/'),
    }))
    await reader.goto(new URL('/article', page.url()).href)
    await expect(reader.locator('.ce-frame')).toHaveCSS('background-color', 'rgb(27, 23, 52)')
    await expect(reader.locator('.ce-row.marked')).toHaveCount(4)
  }
  await reader.close()
  await page.click('#close')
  await page.click('#browse')
  await page.click('[data-panel=saved]')
  await page.getByText('Remove', { exact: true }).click()
  await page.reload()
  await expect(page.locator('#theme option')).toHaveCount(16)
})

test('drag a JSONC file without treating names or colors as markup', async ({ page }) => {
  await page.goto('/')
  const data = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['{// hello\n"name":"<img src=x>", "colors":{"editor.background":"#ffffff","focusBorder":"red;display:none"},}'], 'my.jsonc'))
    return dt
  })
  await page.dispatchEvent('body', 'drop', { dataTransfer: data })
  await expect(page.locator('.ce-frame')).toHaveClass(/light/)
  await page.click('#embed')
  expect(await page.inputValue('#output')).not.toContain('display:none')
  await page.click('#close')
  await page.click('#browse')
  await page.click('[data-panel=saved]')
  await expect(page.locator('.tile')).toContainText('<img src=x>')
  await expect(page.locator('img')).toHaveCount(0)
})

test('VSIX resolves includes and renders multiple variants, ignoring scripts and invalid paths', async ({ page }) => {
  await page.goto('/')
  await page.click('#import')
  await page.setInputFiles('#file-picker', await vsix([
    { label: 'Night', path: './themes/night.json', uiTheme: 'vs-dark' },
    { label: 'Day', path: './themes/day.json', uiTheme: 'vs' },
    { label: 'Cycle', path: './cycle.json' },
    { label: 'Outside', path: '../outside.json' },
  ], {
    'base.json': { tokenColors: [{ scope: 'keyword', settings: { foreground: '#fa55ab' } }] },
    'themes/night.json': { include: '../base.json', colors: { 'editor.background': '#123456' } },
    'themes/day.json': { include: './night.json', colors: { 'editor.background': '#fff' } },
    'cycle.json': { include: './cycle.json' },
  }))
  await expect(page.locator('#notice')).toContainText('Skipped 2')
  await expect(page.locator('.tile')).toHaveCount(2)
  await page.getByRole('button', { name: 'Day' }).click()
  await expect(page.locator('.ce-frame')).toHaveClass(/light/)
  await expect(page.locator('.ce-text span').first()).toHaveCSS('color', 'rgb(250, 85, 171)')
  expect(await page.evaluate(() => window.extensionExecuted)).toBeUndefined()
})

test('invalid themes leave the current preview intact', async ({ page }) => {
  await page.goto('/')
  await page.click('#import')
  await page.fill('#paste', '{"include":"./base.json"}')
  await page.click('#apply')
  await expect(page.locator('#notice')).toContainText('references other files')
  await page.setInputFiles('#file-picker', await vsix([], {}))
  await expect(page.locator('#notice')).toContainText('No color themes')
  await page.setInputFiles('#file-picker', { name: 'huge.json', mimeType: 'application/json', buffer: Buffer.alloc(2097153) })
  await expect(page.locator('#notice')).toContainText('2 MiB')
  await page.click('#dismiss')
  await expect(page.locator('#theme')).toHaveValue('forest')
})
