import { test, expect } from '@playwright/test'
import { renderCode } from '../dist/render.js'

test('selected ranges link, reload, copy and clear back to author highlights', async ({ page }) => {
  // Keep the host clipboard untouched and compare the exact text sent to the browser.
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async value => { window.copied = value }
  })
  await page.goto('/')
  const marked = page.locator('.ce-row.marked')
  await expect(marked).toHaveCount(4)
  const code = await page.locator('code-embed code').textContent()
  const clipboard = () => page.evaluate(() => window.copied)
  await page.getByLabel('Copy code', { exact: true }).click()
  await expect.poll(clipboard).toBe(code)
  await page.getByLabel('Select line 29').click()
  await page.getByLabel('Select line 26').click({ modifiers: ['Shift'] })
  await expect(page).toHaveURL(/#example-L26-L29$/)
  await expect(marked).toHaveCount(4)
  await page.getByLabel('Copy line link').click()
  await expect.poll(clipboard).toBe(page.url())
  await page.reload()
  await expect(marked).toHaveCount(4)
  await page.getByLabel('Copy selected lines').click()
  await expect.poll(clipboard).toBe(code.split('\n').slice(2, 6).join('\n'))
  await page.keyboard.press('Escape')
  await expect(marked).toHaveCount(4)
  await page.getByText('number of rows').click()
  await expect(marked).toHaveCount(1)
  await expect(marked).toHaveAttribute('id', 'example-L31')
})

async function gutter(page, line) {
  const box = await page.getByLabel('Select line ' + line, { exact: true }).boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}

test('drag in either direction and shrink a live selection before release', async ({ page }) => {
  await page.goto('/')
  const marked = page.locator('.ce-row.marked')
  await page.mouse.move(...await gutter(page, 29))
  await page.mouse.down()
  await page.mouse.move(...await gutter(page, 33))
  await expect(marked).toHaveCount(5)
  await page.mouse.move(...await gutter(page, 31))
  await expect(marked).toHaveCount(3)
  await page.mouse.move(...await gutter(page, 26))
  await expect(marked.first()).toHaveAttribute('id', 'example-L26')
  await expect(marked.last()).toHaveAttribute('id', 'example-L29')
  await expect(page).not.toHaveURL(/#/)
  await page.mouse.up()
  await expect(page).toHaveURL(/#example-L26-L29$/)
  await expect(page.locator('#tip')).toHaveText('Selected 26–29')
  await page.getByLabel('Select line 30').click()
  await expect(page).toHaveURL(/#example-L30$/)
})

test('combine disjoint ranges by dragging, toggle a line, copy, reload and export', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async value => { window.copied = value }
  })
  await page.goto('/')
  const code = (await page.locator('code-embed code').textContent()).split('\n')
  for (const [first, last] of [[25, 27], [32, 31]]) {
    await page.mouse.move(...await gutter(page, first))
    await page.mouse.down()
    await page.mouse.move(...await gutter(page, last))
    await page.mouse.up()
    if (first === 25) await page.keyboard.down('Control')
  }
  await page.keyboard.up('Control')
  await expect(page).toHaveURL(/#example-L25-L27,L31-L32$/)
  await page.getByLabel('Select line 26').click({ modifiers: ['Meta'] })
  await expect(page).toHaveURL(/#example-L25,L27,L31-L32$/)
  await page.getByLabel('Copy line link').click()
  expect(await page.evaluate(() => window.copied)).toBe(page.url())
  await page.reload()
  await expect(page.locator('#tip')).toHaveText('Selected 25, 27, 31–32')
  await page.getByLabel('Copy selected lines').click()
  expect(await page.evaluate(() => window.copied)).toBe([1, 3, 7, 8].map(i => code[i]).join('\n'))
  await page.getByRole('button', { name: 'Highlight', exact: true }).click()
  await expect(page.getByLabel('Highlight lines')).toHaveValue('25,27,31-32')
  await page.getByText('Get embed').click()
  expect(await page.getByLabel('Embed HTML').inputValue()).toContain('highlight="25,27,31-32"')
})

test('highlight presets adapt to numbering and prose can link to two ranges', async ({ page }) => {
  await page.goto('/')
  await page.getByText('both limits together').click()
  await expect(page.locator('#tip')).toHaveText('Selected 25–26, 30–31')
  await page.getByLabel('Start line').fill('1')
  for (const [name, spec] of [['One line', '3'], ['Range','6-9'], ['Multiple ranges','2-3,7-8']]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByLabel('Highlight lines')).toHaveValue(spec)
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
  }
})

test('turn a reader selection into authored highlights in exported markup', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Select line 24').click()
  await page.getByLabel('Select line 26').click({ modifiers: ['Shift'] })
  await page.getByRole('button', { name: 'Highlight', exact: true }).click()
  await expect(page.getByLabel('Highlight lines')).toHaveValue('24-26')
  await expect(page.locator('.ce-row.marked')).toHaveCount(3)
  await page.getByText('Get embed').click()
  expect(await page.getByLabel('Embed HTML').inputValue()).toContain('highlight="24-26"')
})

test('settings, source, copyable HTML and reset', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Theme', { exact: true }).selectOption('github-light')
  await expect(page.locator('.ce-frame')).toHaveClass(/light/)
  await page.getByLabel('Start line').fill('1')
  await page.getByLabel('Highlight lines').fill('1-2')
  await page.getByLabel('Dim other lines').click()
  await page.getByText('Edit code').click()
  const source = '<img src=x onerror=alert(1)>\n&\nend'
  await page.getByLabel('Source code').fill(source)
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.locator('.ce-row')).toHaveCount(3)
  await expect(page.locator('.ce-row.marked')).toHaveCount(2)
  await expect(page.locator('code-embed img')).toHaveCount(0)
  await expect(page.locator('.ce-text').last()).toHaveCSS('opacity', '0.48')
  await page.getByText('Get embed').click()
  const html = await page.getByLabel('Embed HTML').inputValue()
  expect(html).toContain('&lt;img')
  expect(html).toContain('highlight="1-2"')
  // A fresh page using only the exported markup and the library.
  const consumer = await page.context().newPage()
  await consumer.route('**/consumer', route => route.fulfill({
    contentType: 'text/html', body: html.replace('/code-embed/', '/lib/'),
  }))
  await consumer.goto('/consumer')
  await expect(consumer.locator('.ce-row.marked')).toHaveCount(2)
  expect(await consumer.locator('code-embed code').textContent()).toBe(source)
  await consumer.close()
  await page.getByLabel('Close').click()
  await page.getByText('Reset').click()
  await expect(page.locator('.ce-row')).toHaveCount(13)
  await expect(page.locator('.ce-frame')).not.toHaveClass(/light/)
})

test('server HTML upgrades without fetching the highlighter or losing source', async ({ page }) => {
  const code = 'const a = 1\n\n// example'
  const html = await renderCode(code, { id: 'one', language: 'ts' })
  const requests = []
  page.on('request', request => requests.push(request.url()))
  await page.route('**/server', route => route.fulfill({
    contentType: 'text/html',
    body: html + '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/server#one-L3')
  await expect(page.locator('.marked')).toHaveCount(1)
  expect(await page.locator('code-embed').evaluate(element => element.code)).toBe(code)
  expect(requests.some(url => url.endsWith('/render.js'))).toBe(false)
})

test('drag across wrapped lines and cancel without changing the prior selection', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/#example-L25')
  await expect(page.locator('#tip')).toHaveText('Selected 25')
  await page.mouse.move(...await gutter(page, 26))
  await page.mouse.down()
  await page.mouse.move(...await gutter(page, 30))
  await expect(page.locator('.ce-row.marked')).toHaveCount(5)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.ce-row.marked')).toHaveAttribute('id', 'example-L25')
  await expect(page).toHaveURL(/#example-L25$/)
})

test('drag past the edge of a long snippet to auto-scroll', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Edit code').click()
  await page.getByLabel('Source code').fill('row\n'.repeat(39) + 'last')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.locator('.ce-row')).toHaveCount(40)
  await page.locator('code-embed').evaluate(el => el.style.setProperty('--code-embed-max-height', '160px'))
  const pre = await page.locator('.ce-frame pre').boundingBox()
  const [x, y] = await gutter(page, 24)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, pre.y + pre.height + 5)
  await expect(page.locator('.ce-row.marked')).toHaveCount(40)
  await page.mouse.up()
  await expect(page.locator('#tip')).toHaveText('Selected 24–63')
})

test('mobile layout keeps long lines inside the viewer', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await expect(page.locator('.ce-row')).toHaveCount(13)
  for (const wrap of [true, false]) {
    await page.getByLabel('Wrap long lines').setChecked(wrap)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    expect(await page.locator('.ce-frame pre').evaluate(pre => pre.scrollWidth > pre.clientWidth)).toBe(!wrap)
  }
})
