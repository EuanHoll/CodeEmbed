import { test, expect } from '@playwright/test'
import { renderCode } from '../dist/render.js'

const code = 'const a = 1\nconst b = 2\nconst c = 3\nconst d = 4\nconst e = 5'

// Serve a page with one viewer, record line-select events and stub the clipboard.
async function open(page, attributes, hash = '') {
  await page.addInitScript(() => {
    window.events = []
    document.addEventListener('line-select', event => window.events.push(event.detail))
    navigator.clipboard.writeText = async value => { window.copied = value }
  })
  await page.route('**/viewer', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><body style="margin:40px"><button id="before">Before</button><code-embed id="ro" language="ts" ${attributes}><pre>${code}</pre></code-embed>` +
      '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/viewer' + hash)
  await expect(page.locator('.ce-row')).toHaveCount(5)
}

async function number(page, line) {
  const box = await page.locator(`.ce-num[data-n="${line}"]`).boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}

async function expectUnchanged(page, url) {
  await expect(page.locator('.ce-row.marked')).toHaveCount(2)
  await expect(page.locator('#ro-L2')).toHaveClass(/marked/)
  await expect(page.locator('#ro-L3')).toHaveClass(/marked/)
  expect(page.url()).toBe(url)
  expect(await page.locator('code-embed').evaluate(el => el.selectedLines)).toBe('')
  expect(await page.evaluate(() => window.events)).toEqual([])
}

test('read-only ignores pointer, drag, keyboard and hash input but still copies', async ({ page }) => {
  await open(page, 'highlight="2-3" readonly', '#ro-L5')
  const url = page.url()
  await expectUnchanged(page, url)
  // Plain, unfocusable numbers with no button semantics, hover or pointer cursor.
  const nums = page.locator('.ce-num')
  await expect(page.locator('button.ce-num')).toHaveCount(0)
  await expect(page.locator('.ce-num[aria-pressed], .ce-num[aria-label], .ce-num[tabindex]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Select line/ })).toHaveCount(0)
  await expect(page.locator('.ce-link')).toHaveCount(0)
  await expect(nums.first()).toHaveCSS('cursor', 'auto')
  await expect(nums.first()).toHaveCSS('user-select', 'none')
  await expect(nums.first()).toHaveCSS('touch-action', 'auto')
  await nums.nth(3).hover()
  await expect(nums.nth(3)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await nums.evaluateAll(els => els.map(el => getComputedStyle(el, '::before').content))).toEqual(['"1"', '"2"', '"3"', '"4"', '"5"'])

  await nums.nth(0).click()
  await nums.nth(3).click({ modifiers: ['Shift'] })
  await nums.nth(4).click({ modifiers: ['Control'] })
  await page.mouse.move(...await number(page, 1))
  await page.mouse.down()
  await page.mouse.move(...await number(page, 4))
  await page.mouse.up()
  await expectUnchanged(page, url)

  // Tab reaches the copy button and the scrollable code, never a line number.
  await page.locator('#before').focus()
  const focused = []
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Tab')
    focused.push(await page.evaluate(() => document.activeElement.className || document.activeElement.tagName))
  }
  expect(focused).toEqual(['ce-copy', 'PRE'])
  await page.locator('.ce-frame pre').focus()
  for (const key of ['Enter', ' ', 'Escape']) await page.keyboard.press(key)
  await expectUnchanged(page, url)

  // Let the element handle hashchange before checking it ignored the new range.
  await page.evaluate(() => new Promise(resolve => {
    addEventListener('hashchange', () => setTimeout(resolve), { once: true })
    location.hash = 'ro-L1-L4'
  }))
  await expectUnchanged(page, url.replace(/#.*/, '#ro-L1-L4'))
  await page.goBack()
  await expectUnchanged(page, url)

  await page.getByLabel('Copy code', { exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.copied)).toBe(code)
  await expect(page.locator('.ce-status')).toHaveText('Copied')
})

test('toggling read-only at runtime clears the selection and restores interaction', async ({ page }) => {
  await open(page, 'highlight="2-3" added="4"')
  const viewer = page.locator('code-embed')
  await page.getByLabel('Select line 1').click()
  await page.getByLabel('Select line 2', { exact: true }).click({ modifiers: ['Shift'] })
  await expect(page).toHaveURL(/#ro-L1-L2$/)
  await expect(page.locator('.ce-link')).toBeVisible()
  const url = page.url()

  await viewer.evaluate(el => { el.readOnly = true })
  await expect(viewer).toHaveAttribute('readonly', '')
  expect(await page.evaluate(() => window.events)).toEqual(['1', '1-2', ''])
  expect(await viewer.evaluate(el => el.selectedLines)).toBe('')
  await expect(page.locator('.ce-row.marked')).toHaveCount(2)
  await expect(page.locator('#ro-L2')).toHaveClass(/marked/)
  await expect(page.locator('#ro-L4')).toHaveClass(/added/)
  await expect(page.locator('.ce-frame')).not.toHaveClass(/has-selection/)
  await expect(page.locator('button.ce-num, .ce-link, [aria-pressed]')).toHaveCount(0)
  await expect(page.getByLabel('Copy code', { exact: true })).toBeVisible()
  expect(page.url()).toBe(url)
  await page.locator('.ce-num[data-n="5"]').click()
  expect(await viewer.evaluate(el => el.selectedLines)).toBe('')

  // Turning it off re-applies the current hash, just like a fresh render.
  await viewer.evaluate(el => el.removeAttribute('readonly'))
  expect(await viewer.evaluate(el => el.readOnly)).toBe(false)
  await expect(page.getByLabel('Select line 4 added')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByLabel('Select line 1')).toHaveAttribute('aria-pressed', 'true')
  expect(await viewer.evaluate(el => el.selectedLines)).toBe('1-2')
  await expect(page.locator('.ce-link')).toBeVisible()
  await page.getByLabel('Select line 5').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#ro-L5$/)
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/#ro-L5$/)
  expect(await page.evaluate(() => window.events)).toEqual(['1', '1-2', '', '1-2', '5', ''])
  await expect(page.locator('.ce-row.marked')).toHaveCount(2)
})

test('server-rendered read-only HTML upgrades without the highlighter', async ({ page }) => {
  const html = await renderCode(code, { id: 'ro', language: 'ts', highlight: '2-3', readonly: true })
  const requests = []
  page.on('request', request => requests.push(request.url()))
  await page.route('**/server', route => route.fulfill({
    contentType: 'text/html',
    body: html + '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/server#ro-L5')
  await expect(page.locator('code-embed')).toHaveJSProperty('readOnly', true)
  await expect(page.locator('.ce-row.marked')).toHaveCount(2)
  await expect(page.locator('button.ce-num, .ce-link')).toHaveCount(0)
  await page.locator('code-embed').evaluate(el => el.removeAttribute('readonly'))
  await expect(page.locator('#ro-L5')).toHaveClass(/marked/)
  await expect(page.getByLabel('Select line 5')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.ce-link')).toBeVisible()
  expect(requests.some(url => url.endsWith('/render.js'))).toBe(false)
})

test('a read-only attribute set before upgrade wins over interactive pre-rendered HTML', async ({ page }) => {
  const html = (await renderCode(code, { id: 'ro', highlight: '1' })).replace('<code-embed', '<code-embed readonly')
  await page.route('**/stale', route => route.fulfill({
    contentType: 'text/html',
    body: html + '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/stale#ro-L3')
  await expect(page.locator('.ce-num').first()).toHaveJSProperty('tagName', 'SPAN')
  await expect(page.locator('.ce-row.marked')).toHaveAttribute('id', 'ro-L1')
  await expect(page.locator('.ce-link')).toHaveCount(0)
})

test('playground read-only switch, starting link and export', async ({ page }) => {
  await page.goto('/?readonly')
  const viewer = page.locator('code-embed')
  await expect(page.getByLabel('Read-only')).toBeChecked()
  await expect(viewer).toHaveAttribute('readonly', '')
  await expect(page.locator('.ce-row.marked')).toHaveCount(4)
  await expect(page.locator('#tip')).toHaveText(/^Read-only/)
  await expect(page.locator('#prose')).toBeHidden()
  await page.locator('.ce-num[data-n="27"]').click()
  await expect(page.locator('.ce-row.marked')).toHaveCount(4)
  await page.getByText('Get embed').click()
  expect(await page.getByLabel('Embed HTML').inputValue()).toMatch(/<code-embed [^>]*readonly=""/)
  await page.getByLabel('Close').click()

  await page.getByLabel('Read-only').click()
  await expect(viewer).not.toHaveAttribute('readonly')
  await page.getByLabel('Select line 27').click()
  await expect(page.locator('#tip')).toHaveText('Selected 27')
  await expect(page).toHaveURL(/#example-L27$/)
  await page.getByLabel('Read-only').click()
  await expect(page.locator('#tip')).toHaveText(/^Read-only/)
  await expect(page.locator('.ce-row.marked')).toHaveCount(4)
  await expect(page).not.toHaveURL(/#/)
  await page.getByText('Reset').click()
  await expect(page.getByLabel('Read-only')).not.toBeChecked()
  await expect(page.locator('#prose')).toBeVisible()
})

test('read-only set while detached still clears the selection on reattach', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async value => { window.copied = value }
  })
  await page.route('**/detached', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><code-embed id="one" highlight="4"><pre>${code}</pre></code-embed>` +
      `<code-embed highlight="4"><pre>${code}</pre></code-embed>` +
      '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/detached')
  for (const index of [0, 1]) {
    const viewer = page.locator('code-embed').nth(index)
    await expect(viewer.locator('.ce-row')).toHaveCount(5)
    await viewer.getByLabel('Select line 1').click()
    await viewer.getByLabel('Select line 2', { exact: true }).click({ modifiers: ['Shift'] })
    expect(await viewer.evaluate(el => el.selectedLines)).toBe('1-2')
    await viewer.evaluate(el => {
      const parent = el.parentNode, next = el.nextSibling
      el.remove()
      el.setAttribute('readonly', '')
      parent.insertBefore(el, next)
    })
    await expect(viewer.locator('.ce-num').first()).toHaveJSProperty('tagName', 'SPAN')
    expect(await viewer.evaluate(el => el.selectedLines)).toBe('')
    await expect(viewer.locator('.ce-row.marked')).toHaveCount(1)
    await expect(viewer.locator('.ce-row').nth(3)).toHaveClass(/marked/)
    await expect(viewer.locator('.ce-frame')).not.toHaveClass(/has-selection/)
    await viewer.getByLabel('Copy code', { exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.copied)).toBe(code)
  }
})

test('read-only embeds stay fixed beside interactive ones, during drags and on updates', async ({ page }) => {
  await page.route('**/pair', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><code-embed id="a" highlight="2"><pre>${code}</pre></code-embed>` +
      `<code-embed id="b" highlight="3" readonly><pre>${code}</pre></code-embed>` +
      '<script type="module" src="/lib/code-embed.js"></script>',
  }))
  await page.goto('/pair')
  const [a, b] = [page.locator('#a'), page.locator('#b')]
  await expect(b.locator('.ce-row')).toHaveCount(5)
  // Selecting in the interactive embed doesn't disturb the read-only one.
  await a.getByLabel('Select line 5').click()
  await expect(page).toHaveURL(/#a-L5$/)
  await expect(b.locator('.ce-row.marked')).toHaveAttribute('id', 'b-L3')
  await page.evaluate(() => { location.hash = 'b-L1' })
  await expect(page).toHaveURL(/#b-L1$/)
  await expect(b.locator('.ce-row.marked')).toHaveAttribute('id', 'b-L3')

  // Author changes still apply while read-only.
  await b.evaluate(el => el.setAttribute('highlight', '4-5'))
  await expect(b.locator('.ce-row.marked')).toHaveCount(2)
  await b.evaluate(el => { el.code = 'x\ny\nz\nw\nv\nu' })
  await expect(b.locator('.ce-row')).toHaveCount(6)
  await expect(b.locator('.ce-row.marked')).toHaveCount(2)
  await expect(b.locator('button.ce-num, .ce-link')).toHaveCount(0)
  expect(await b.evaluate(el => el.selectedLines)).toBe('')

  // Turning read-only on mid-drag cancels the drag and keeps the URL.
  const box = await a.getByLabel('Select line 1').boundingBox()
  const end = await a.getByLabel('Select line 4').boundingBox()
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.mouse.move(end.x + 5, end.y + 5)
  await expect(a.locator('.ce-row.marked')).toHaveCount(4)
  await a.evaluate(el => { el.readOnly = true })
  await page.mouse.up()
  await expect(a.locator('.ce-row.marked')).toHaveAttribute('id', 'a-L2')
  expect(await a.evaluate(el => el.selectedLines)).toBe('')
  await expect(page).toHaveURL(/#b-L1$/)
})

test('focus stays in the viewer when read-only replaces a focused line number', async ({ page }) => {
  await open(page, 'highlight="2"')
  await page.getByLabel('Select line 3').focus()
  await page.locator('code-embed').evaluate(el => { el.readOnly = true })
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('PRE')
  // A value-only change keeps read-only on without extra events.
  await page.locator('code-embed').evaluate(el => el.setAttribute('readonly', 'readonly'))
  expect(await page.evaluate(() => window.events)).toEqual([])
})
