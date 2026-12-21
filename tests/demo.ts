import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'
import { dictionary, langs } from '../packages/translations'
import { domains, generateTests, model, run } from '../packages/simulation-engine'

// Exercise the production bundle, including relative paths on the project subdirectory.
const base = '/tegebaban/'
const live = process.argv.includes('--live')
const server = live ? null : await preview({ configFile: 'vite.demo.config.ts', base })
const origin = live ? 'https://kidistzewdu.github.io' : 'http://127.0.0.1:4287'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (!req.url().startsWith(origin + base) && !req.url().startsWith('blob:')) errors.push(req.url())
  })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.status() + ' ' + res.url())
  })
  await page.goto(origin + base)
  await expect(page.locator('.verdict strong')).toHaveText(['Allow', 'Deny', 'Allow'])
  for (const asset of ['preview.png', 'tegebaban.mp4']) {
    const response = await page.request.get(origin + base + asset)
    assert.equal(response.status(), 200, asset)
    assert.match(response.headers()['content-type'], asset.endsWith('mp4') ? /video\/mp4/ : /image\/png/)
    assert.ok((await response.body()).length > 50000)
  }
  await page.getByRole('button', { name: 'Replay' }).click()
  await expect(page.locator('[aria-current="step"] span')).toHaveText('1')
  await expect(page.locator('[aria-current="step"] span')).toHaveText('3')
  await page.locator('.sequence button').nth(1).click()
  await expect(page.locator('.verdict strong')).toHaveText(['Allow', 'Allow', 'Allow'])
  const layout = async (context: string) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 1, context + ' overflow by ' + overflow)
  }
  let checked = 0
  for (const lang of langs) {
    await page.locator('.locale select').selectOption(lang)
    const t = dictionary(lang)
    for (const [i, domain] of domains.entries()) {
      await page.setViewportSize({ width: 1366, height: 890 })
      await page.locator('nav button').nth(i).click()
      const m = model(domain, lang)
      await expect(page.locator('h1')).toHaveText(m.requirement)
      await page.evaluate(() => document.fonts.ready)
      await layout('desktop ' + domain + ' ' + lang)
      await page.setViewportSize({ width: 360, height: 800 })
      const rules = m.rules.map((rule) => rule.id)
      for (const [n, s] of m.scenarios.entries()) {
        await page.locator('.controls select').selectOption(String(n))
        const trace = run(domain, rules, s.events, lang)
        await expect(page.locator('.verdict strong')).toHaveText(
          trace.at(-1)!.results.map((r) => t(r.allowed ? 'allow' : 'deny')),
        )
        await layout('phone ' + domain + ' ' + lang + ' ' + s.name)
        checked++
      }
      await page.locator('.controls button').click()
      await expect(page.locator('.results span')).toHaveText(t('different'))
      await page.locator('article button').first().click()
      const tests = generateTests(domain, rules[0], lang)
      await expect(page.locator('dialog .case')).toHaveCount(tests.length)
      await layout('dialog ' + domain + ' ' + lang)
      if (domain === 'ticket') {
        const event = page.waitForEvent('download')
        await page.locator('dialog .primary').click()
        const download = await event
        assert.equal(download.suggestedFilename(), 'tegebaban-ticket-owner-' + lang + '.json')
        assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')).tests, tests)
      }
      await page.keyboard.press('Escape')
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Verified ' +
      checked +
      ' scenarios across six presets in four languages, mobile layout, replay, shortest paths, assets and JSON downloads.',
  )
} finally {
  await browser.close()
  await server?.close()
}
