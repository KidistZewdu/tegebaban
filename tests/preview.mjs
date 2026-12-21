import { chromium } from 'playwright'
import { createApp } from '../apps/api/app.ts'
import { Store } from '../apps/api/store.ts'
import { once } from 'node:events'
const db = new Store(':memory:')
const local = createApp(db).listen(0, '127.0.0.1')
await once(local, 'listening')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.on('pageerror', console.error)
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await page.goto(process.env.URL || 'http://127.0.0.1:' + local.address().port, {
    waitUntil: 'networkidle',
  })
  const shot = async (name, w = 1440, h = 1000, fullPage = false) => {
    await page.setViewportSize({ width: w, height: h })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: '.cache/' + name + '.png', fullPage })
  }
  await shot('hero')
  await shot('phone', 375, 812)
  await page.getByRole('button', { name: 'Try Demo' }).click({ timeout: 7000 })
  await page.locator('.lane').first().waitFor({ timeout: 8000 })
  await page.getByRole('button', { name: 'Find Shortest Disagreement' }).click()
  await shot('studio', 1440, 1000, true)
  await shot('studioMobile', 375, 812, true)
} finally {
  await browser.close()
  local.close()
  db.db.close()
}
