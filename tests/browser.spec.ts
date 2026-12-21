import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { model } from '../packages/simulation-engine'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const start = async (p: Page) => {
  await p.goto('/')
  await button(p, 'Try Demo').click()
  await expect(p.locator('.lane')).toHaveCount(3)
}
const tab = (p: Page, name: string) =>
  p.locator('.tabs').getByRole('button', { name, exact: true }).click()
const nav = (p: Page, name: string) =>
  p.locator('aside').getByRole('button', { name, exact: true }).click()
const signup = async (p: Page, id: string) => {
  await button(p, 'Get started').first().click()
  await p.locator('input[name=name]').fill(id)
  await p.locator('input[name=email]').fill(id + '@example.org')
  await p.locator('input[name=password]').fill('browserTesting!')
  await button(p, 'Create account').click()
  await expect(p.getByRole('heading', { name: 'Create project' })).toBeVisible()
}
const nextState = async (p: Page, action: () => Promise<unknown>) => {
  const ready = p.waitForResponse((r) => r.url().endsWith('/api/state') && r.status() === 200)
  await action()
  await ready
  await expect(p.locator('.busy')).toHaveCount(0)
}
test('festival truth table, replay, search, editable rules and saving', async ({ page: p }) => {
  await start(p)
  const outcomes = [
    ['Allow', 'Allow', 'Allow'],
    ['Allow', 'Deny', 'Allow'],
    ['Deny', 'Deny', 'Allow'],
    ['Deny', 'Deny', 'Deny'],
    ['Deny', 'Allow', 'Allow'],
  ]
  for (const [index, expected] of outcomes.entries()) {
    await p.getByLabel('Scenario', { exact: true }).selectOption(String(index))
    await button(p, 'Run simulation').click()
    await expect(p.locator('.outcome b')).toHaveText(expected)
  }
  await button(p, 'Find Shortest Disagreement').click()
  await expect(p.locator('.studio .notice')).toContainText('Friend enters')
  await button(p, 'Edit rules').click()
  for (const select of await p.locator('.lane select').all()) await select.selectOption('owner')
  await button(p, 'Find Shortest Disagreement').click()
  await expect(p.locator('.studio .notice')).toContainText('All rules agree')
  await button(p, 'Restore original rules').click()
  await p.getByLabel('Scenario', { exact: true }).selectOption('1')
  await button(p, 'Step').click()
  await button(p, 'Step').click()
  await button(p, 'Step').click()
  await expect(p.locator('.outcome b')).toHaveText(outcomes[1])
  await button(p, 'Replay').click()
  await expect(p.locator('.eventline')).toContainText('3 / 3')
  await nextState(p, () => button(p, 'Save simulation').click())
  await p.reload()
  await expect(p.locator('.outcome b')).toHaveText(outcomes[1])
  await button(p, 'Reset').click()
  await expect(p.locator('.outcome b')).toHaveCount(0)
})
test('analysis, discussion, approval, executable tests, Gherkin and multilingual PDF', async ({
  page: p,
}) => {
  await start(p)
  await tab(p, 'Analysis')
  await p.getByRole('button', { name: /Analyze requirement/ }).click()
  await expect(p.getByRole('heading', { name: 'Security review' })).toBeVisible()
  await tab(p, 'Simulation studio')
  await button(p, 'Use this interpretation').first().click()
  await tab(p, 'Resolution')
  await p.locator('[name=comment]').fill('Match the ID to the owner at the turnstile.')
  await button(p, 'Add comment').click()
  await expect(p.getByText(/Match the ID/)).toBeVisible()
  await expect(p.locator('select[name=rule]')).toHaveValue('owner')
  await button(p, 'Propose resolution').click()
  await p.locator('[name=reason]').fill('Campus rules require a matching ID.')
  await button(p, 'Approve and generate tests').click()
  await expect(p.getByText('Campus rules require a matching ID.')).toBeVisible()
  await tab(p, 'Test cases')
  await button(p, 'Run tests').click()
  await expect(p.locator('.test')).toHaveCount(7)
  await expect(p.getByText('Passed', { exact: true })).toHaveCount(7)
  const feature = p.waitForEvent('download')
  await button(p, 'Download').click()
  const f = await feature
  expect(f.suggestedFilename()).toMatch(/feature$/)
  expect(await readFile(await f.path(), 'utf8')).toContain('Scenario:')
  await p.locator('.test>summary').first().click()
  await p
    .locator('.test[open]')
    .getByText(/Edit test ·/)
    .click()
  await p.locator('.test[open] [name=title]').fill('Verify ID at the entrance')
  await button(p, 'Save').click()
  await expect(p.getByRole('heading', { name: 'Verify ID at the entrance' })).toBeVisible()
  await nav(p, 'Reports')
  await p.locator('input[name=all]').check()
  const pdf = p.waitForEvent('download')
  await button(p, 'Download').click()
  expect((await readFile(await (await pdf).path())).subarray(0, 4).toString()).toBe('%PDF')
})
test('mobile languages, themes, no horizontal page overflow, preserved events and drafts', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 720 })
  const fit = async () =>
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await p.goto('/')
  await fit()
  await button(p, 'Switch theme').click()
  await button(p, 'Try Demo').click()
  await button(p, 'Friend enters').click()
  for (const l of ['am', 'om', 'ti', 'en'] as const) {
    await nextState(p, () => p.locator('.top .language select').selectOption(l))
    await expect(p.locator('.req h2')).toContainText(model('ticket', l).requirement)
    await expect(p.locator('.outcome.bad')).toHaveCount(1)
    await expect(p.locator('.outcome.good')).toHaveCount(2)
    await fit()
  }
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(p, 'Menu').click()
  await nav(p, 'Requirements')
  await button(p, 'New requirement').click()
  await p.locator('[name=text]:visible').fill('Keep my requirement')
  await nextState(p, () => p.locator('.top .language select').selectOption('am'))
  await expect(p.locator('[name=text]:visible')).toHaveValue('Keep my requirement')
  await fit()
})
test('sign up, create project, pass the phone privately, reveal, log in again', async ({ page: p }) => {
  await p.goto('/')
  await signup(p, 'phone')
  await p.locator('input[name=name]').fill('Gate project')
  await button(p, 'Create project').click()
  await button(p, 'New requirement').click()
  await button(p, 'Use template').click()
  await p.getByRole('button', { name: /Pass the phone/ }).click()
  await button(p, 'New requirement').click()
  for (const [i, name] of ['Kidist', 'Teddy'].entries()) {
    if (i) {
      await button(p, 'Start next response').click()
      await expect(p.locator('[name=text]:visible')).toHaveValue('')
      await expect(p.locator('body')).not.toContainText('confidential-0')
    }
    await p.locator('[name=name]').fill(name)
    await p.locator('[name=text]:visible').fill('confidential-' + i)
    await p.locator('button.choice').nth(i).click()
    await nextState(p, () => button(p, 'Submit interpretation').click())
    const sealed = await (await p.request.get('/api/state')).text()
    expect(sealed).not.toContain('confidential-')
  }
  await button(p, 'Reveal answers').click()
  await expect(p.locator('.answers')).toContainText('confidential-0')
  await expect(p.locator('.answers')).toContainText('confidential-1')
  await nav(p, 'Sign out')
  await button(p, 'Sign in').click()
  await p.locator('[name=email]').fill('phone@example.org')
  await p.locator('[name=password]').fill('browserTesting!')
  await button(p, 'Sign in').click()
  await expect(p.locator('.metrics')).toContainText('Unresolved disagreements')
})
test('redeem single-use invitation, independent team answers, review changes and role restrictions', async ({
  page: a,
  browser,
}) => {
  await a.goto('/')
  await signup(a, 'owner')
  await a.locator('input[name=name]').fill('Policy team')
  await button(a, 'Create project').click()
  await expect(a.getByRole('heading', { name: 'Policy team' })).toBeVisible()
  await nav(a, 'Team')
  await button(a, 'Invite member').click()
  const invite = await a.locator('input[readonly]').inputValue()
  const b = await browser.newPage()
  await b.goto(invite)
  await button(b, 'Get started').click()
  await b.locator('[name=name]').fill('Dev')
  await b.locator('[name=email]').fill('dev@example.org')
  await b.locator('[name=password]').fill('browserTesting!')
  await button(b, 'Create account').click()
  await button(b, 'Join project').click()
  await expect(b.getByRole('heading', { name: 'Policy team' })).toBeVisible()
  await nav(a, 'Requirements')
  await button(a, 'New requirement').click()
  await button(a, 'Use template').click()
  await button(a, 'New requirement').click()
  await expect(a.getByText('0 / 2')).toBeVisible()
  await expect(b.locator('main')).toContainText('One ticket is valid')
  await b.goto(a.url())
  await b.getByLabel('Explain in your own words').fill('An unfinished answer')
  for (const [i, p] of [a, b].entries()) {
    if (i) {
      await expect(b.getByText('1 / 2')).toBeVisible()
      await expect(b.getByLabel('Explain in your own words')).toHaveValue('An unfinished answer')
    }
    await p.getByLabel('Explain in your own words').fill('my-private-choice-' + i)
    await p.locator('.choice').nth(i).click()
    await nextState(p, () => button(p, 'Submit interpretation').click())
  }
  await button(a, 'Reveal answers').click()
  await expect(a.locator('.answers')).toBeVisible()
  await tab(a, 'Resolution')
  await a.locator('select[name=rule]').selectOption('owner')
  await button(a, 'Propose resolution').click()
  await expect(b.locator('.answers')).toBeVisible()
  await tab(b, 'Resolution')
  await expect(button(b, 'Approve and generate tests')).toHaveCount(0)
  await a.locator('[name=reason]').fill('Use account identity')
  await button(a, 'Approve and generate tests').click()
  await expect(a.getByText('Use account identity')).toBeVisible()
  await button(a, 'Revise requirement').click()
  await expect(a.getByRole('heading', { name: 'Revise requirement' })).toBeVisible()
  await a.locator('textarea[name=text]:visible').fill('The owner must show a university ID.')
  await button(a, 'Save').click()
  await expect(a.locator('.req h2')).toContainText('university ID')
  await tab(a, 'Test cases')
  await expect(a.getByText('Needs review', { exact: true })).toHaveCount(7)
  await b.close()
})
test('all six domains simulate and expose behavioral differences', async ({ page: p }) => {
  await start(p)
  const ids = await p
    .locator('.reqpick option')
    .evaluateAll((options) => options.map((v) => (v as HTMLOptionElement).value))
  expect(ids).toHaveLength(6)
  for (const id of ids) {
    await p.locator('.reqpick select').selectOption(id)
    await button(p, 'Find Shortest Disagreement').click()
    await expect(p.locator('.arena .pill')).toHaveText('Different outcomes')
    await expect(p.locator('.outcome b')).toHaveCount(3)
  }
})

test('two open editors cannot overwrite a newer version', async ({ page: p }) => {
  await start(p)
  await button(p, 'Revise requirement').click()
  const second = await p.context().newPage()
  await second.goto(p.url())
  await second
    .getByRole('textbox', { name: 'Requirement', exact: true })
    .fill('A separate draft to preserve')
  await p
    .getByRole('textbox', { name: 'Requirement', exact: true })
    .fill('An owner must bring a photo ID')
  await button(p, 'Save').click()
  await expect(p.locator('.req h2')).toContainText('photo ID')
  await second.bringToFront()
  await button(second, 'Save').click()
  await expect(second.getByText(/The requirement has changed/).first()).toBeVisible()
  await expect(second.getByRole('textbox', { name: 'Requirement', exact: true })).toHaveValue(
    'A separate draft to preserve',
  )
  await p.reload()
  await expect(p.locator('.req h2')).toContainText('photo ID')
  await second.close()
})
test('questionnaire, human-reviewed translation and uncertain preset require review', async ({
  page: p,
}) => {
  await start(p)
  await nav(p, 'Requirements')
  await button(p, 'New requirement').click()
  await button(p, 'Questionnaire').click()
  await p.locator('[name=actor]').fill('Owner')
  await p.locator('[name=action]').fill('Show an ID card')
  await p.locator('[name=text]').fill('Show a student card at the entrance.')
  await button(p, 'New requirement').click()
  await p.getByLabel('Explain in your own words').fill('Only the registered owner is admitted')
  await p.locator('button.choice').first().click()
  await button(p, 'Submit interpretation').click()
  await button(p, 'Reveal answers').click()
  await expect(p.getByText('Confirm the proposed rule before continuing.')).toBeVisible()
  await button(p, 'Confirm rule').click()
  await expect(button(p, 'Confirm rule')).toHaveCount(0)
  await p.locator('.req summary.muted').click()
  await p.locator('.req .translation summary').click()
  await p.locator('.req [name=text]').fill('በመግቢያው ላይ የተማሪ መታወቂያ ያሳዩ።')
  await button(p, 'Save · Reviewed').click()
  await expect(p.locator('.req .translation p').last()).toHaveText('በመግቢያው ላይ የተማሪ መታወቂያ ያሳዩ።')
})

test('rule decision table and review cycle keep proposals separate from approval', async ({
  page: p,
}) => {
  await start(p)
  await tab(p, 'Interpretations')
  const table = p.locator('.ruleTable').first()
  await table.locator('summary').first().click()
  await table.getByRole('button', { name: 'Kidist inside' }).click()
  await expect(table.locator('select')).toHaveValue('kidist')
  await tab(p, 'Resolution')
  for (const [rule, action] of [
    ['owner', 'Reject'],
    ['single', 'Request changes'],
    ['holder', 'Approve and generate tests'],
  ]) {
    await p.locator('select[name=rule]').selectOption(rule)
    await button(p, 'Propose resolution').click()
    await p.locator('textarea[name=reason]').fill('Review for ' + rule)
    await button(p, action).click()
    await expect(p.getByText('Review for ' + rule)).toBeVisible()
  }
  await expect(p.locator('.split article.panel')).toHaveCount(3)
})
