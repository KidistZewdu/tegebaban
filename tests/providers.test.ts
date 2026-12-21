import { afterEach, describe, expect, it, vi } from 'vitest'
import { Store } from '../apps/api/store'
import { Workflow } from '../apps/api/workflow'
import {
  aiEnabled,
  analyze,
  interpret,
  translate,
  openAIProvider,
  securityReview,
} from '../packages/ai-service/index'
import { domains, model, type Lang } from '../packages/simulation-engine/index'
import { kinds, renderReport, projectReport } from '../packages/report-generator/index'

const langs: Lang[] = ['en', 'am', 'om', 'ti']
function sample() {
  const store = new Store()
  try {
    const owner = new Workflow(store).seed('en')
    return store.state(owner, false).projects[0]
  } finally {
    store.db.close()
  }
}
const context = { domain: 'ticket', lang: 'am', original: 'One ticket is valid for one person.' } as const
function completed(value: unknown) {
  return Response.json({
    status: 'completed',
    output: [
      { type: 'reasoning' },
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] },
    ],
  })
}

describe('Provider boundaries', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })
  it('requires explicit opt-in and can force demo for all three operations', async () => {
    const network = vi.fn()
    vi.stubGlobal('fetch', network)
    vi.stubEnv('OPENAI_API_KEY', 'test-only')
    vi.stubEnv('OPENAI_ENABLED', 'false')
    expect(aiEnabled()).toBe(false)
    expect((await interpret('ticket', 'Example', 'en')).uncertain).toBe(true)
    vi.stubEnv('OPENAI_ENABLED', 'true')
    expect(aiEnabled()).toBe(true)
    const a = await interpret('ticket', context.original, 'en', true)
    expect(a).toMatchObject({ source: 'demo', ruleId: 'holder', uncertain: false })
    await analyze('ticket', context.original, [a], 'en', true)
    await translate(context.original, 'en', 'am', true)
    expect(network).not.toHaveBeenCalled()
  })
  it('translates templates in four languages and rejects unknown prose offline', async () => {
    for (const domain of domains)
      for (const lang of langs) {
        const original = model(domain).requirement
        expect(await translate(original, 'en', lang, true)).toEqual({
          source: 'demo',
          text: model(domain, lang).requirement,
        })
        const rule = model(domain, lang).rules[1]
        expect((await translate(rule.description, lang, 'en', true)).text).toBe(
          model(domain).rules[1].description,
        )
      }
    await expect(translate('Unknown words', 'en', 'am', true)).rejects.toThrow('translationUnavailable')
  })
  it('compares model behavior, independent of language, and flags different access rules', async () => {
    for (const domain of domains)
      for (const lang of langs) {
        const m = model(domain, lang)
        const human = { ruleId: m.rules[0].id, text: m.rules[0].description }
        const same = { ruleId: human.ruleId, text: model(domain, 'en').rules[0].description }
        const other = { ruleId: m.rules[1].id, text: m.rules[1].description }
        const compatible = await analyze(domain, m.requirement, [human, same], lang, true)
        const conflicting = await analyze(domain, m.requirement, [human, other], lang, true)
        expect(conflicting.summary).not.toBe(compatible.summary)
        expect(conflicting.security).toEqual(securityReview(m.requirement, true, lang))
        expect(conflicting.questions).toContain(m.question)
        expect(conflicting.tests.length).toBeGreaterThan(1)
      }
  })
  it('requests a strict schema and keeps human answers out of independent interpretation', async () => {
    const answer = { ruleId: 'owner', text: 'ለባለቤቱ ብቻ።', uncertain: true }
    const request = vi.fn<typeof fetch>(async () => completed(answer))
    const provider = openAIProvider('fake', 'test-model', request)
    const attempt = {
      ...context,
      answers: [{ text: 'private submission' }],
      email: 'private@example.test',
    }
    expect(await provider.interpret(attempt)).toEqual(answer)
    const [url, options] = request.mock.calls[0]
    expect(url).toBe('https://api.openai.com/v1/responses')
    const payload = JSON.parse(String(options?.body))
    expect(payload).toMatchObject({
      store: false,
      model: 'test-model',
      text: {
        format: {
          strict: true,
          type: 'json_schema',
          schema: {
            additionalProperties: false,
            properties: { ruleId: { enum: ['owner', 'single', 'holder'] } },
          },
        },
      },
    })
    expect(JSON.parse(payload.input)).toEqual({
      original: context.original,
      rules: model('ticket', 'am').rules,
    })
    expect(options?.body).not.toContain('private')
  })
  it('questions an AI assumption that conflicts with a participant', async () => {
    const inputs = [
      { ruleId: 'owner', text: 'Only Kidist', role: 'client' },
      { ruleId: 'holder', text: 'One at a time', role: 'ai' },
    ]
    const result = await analyze('ticket', context.original, inputs, 'en', true)
    expect(result.questions.join(' ')).toContain(model('ticket').rules[2].description)
    expect(result.summary).toContain('Denied')
    expect(result.summary).toContain('Allowed')
  })
  it('rejects invalid rules, extra properties, refusals, incomplete responses and vendor failures', async () => {
    const responses = [
      completed({ ruleId: 'unknown', text: 'rule', uncertain: true }),
      completed({ ruleId: 'holder', text: 'rule', uncertain: false, code: 'ignored' }),
      Response.json({
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'refusal' }] }],
      }),
      Response.json({ status: 'incomplete', output: [] }),
      new Response('vendor error', { status: 429 }),
    ]
    for (const result of responses) {
      const provider = openAIProvider('fake', 'test-model', async () => result)
      await expect(provider.interpret(context)).rejects.toThrow(/^providerUnavailable$/)
    }
  })
  it('omits participant identity and validates online translation', async () => {
    const answer = {
      ruleId: 'owner',
      text: 'An owner may re-enter.',
      userId: 1234,
      name: 'Private participant',
    }
    const sampleAnalysis = await analyze('ticket', context.original, [answer], 'en', true)
    const { source, ...analysis } = sampleAnalysis
    expect(source).toBe('demo')
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(completed(analysis))
      .mockResolvedValueOnce(completed({ text: 'ትርጉም' }))
    vi.stubGlobal('fetch', request)
    vi.stubEnv('OPENAI_ENABLED', 'true')
    vi.stubEnv('OPENAI_API_KEY', 'test-only')
    const result = await analyze('ticket', context.original, [answer], 'en')
    expect(result.source).toBe('openai')
    expect(request.mock.calls[0][1]?.body).not.toContain('Private participant')
    expect(await translate(context.original, 'en', 'am')).toEqual({ text: 'ትርጉም', source: 'openai' })
  })
})

describe('Project reports', () => {
  it('projects each report into four languages and exposes stable requirement IDs', () => {
    const project = sample()
    for (const kind of kinds) {
      const docs = langs.map((lang) => projectReport(project, kind, lang))
      expect(new Set(docs.map((d) => d.title)).size).toBe(4)
      for (const doc of docs) {
        expect(doc.rows.length).toBeGreaterThan(0)
        expect(doc.rows[0].requirementId).toMatch(/^REQ-\d+$/)
        expect(Object.keys(doc.rows[0])).toEqual(Object.keys(doc.columns))
      }
    }
    const conflicts = projectReport(project, 'conflicts', 'am')
    expect(conflicts.rows[0].translation).toContain(model('ticket', 'am').requirement)
    expect(conflicts.rows[0].scenario).toContain(
      model('ticket', 'am').events.find((e) => e.id === 'friend')!.label,
    )
  })
  it('suppresses closed answers and superseded decisions and cases in every projection', () => {
    const p = sample()
    const req = p.requirements.find((r) => r.domain === 'file')!
    req.status = 'collecting'
    req.answers[0].text = 'hidden-answer'
    req.decisions[0].text = 'hidden-proposal'
    req.tests[0].title = 'hidden-test'
    req.tests[0].edited = true
    const hidden = projectReport(p, 'security', 'en').rows.find(
      (row) => row.requirementId === 'REQ-' + req.id,
    )
    expect(hidden?.permissions).toBe('')
    expect(hidden?.privacy).toBe('')
    for (const kind of kinds)
      expect(JSON.stringify(projectReport(p, kind, 'en'))).not.toContain('hidden-')
    req.status = 'revealed'
    req.version++
    expect(projectReport(p, 'tests', 'en').rows).toHaveLength(0)
    expect(JSON.stringify(projectReport(p, 'agreement', 'en'))).not.toContain('hidden-proposal')
  })
  it('compares permission and privacy evidence for disclosed policies', () => {
    const ticket = projectReport(sample(), 'security', 'en').rows[0]
    expect(ticket.permissions).toContain('Friend enters')
    expect(ticket.permissions).toContain('Allowed')
    expect(ticket.permissions).toContain('Denied')
    expect(ticket.privacy).toContain('Contact details are private.')
  })
  it('preserves edits, neutralizes spreadsheet formulas and prevents Gherkin step injection', async () => {
    const p = sample()
    const cases = p.requirements.find((r) => r.domain === 'file')!.tests
    Object.assign(cases[0], { edited: true, title: '=1+1', expected: 'ይፈቀዳል\n    Then extra step' })
    const row = projectReport(p, 'tests', 'am').rows[0]
    expect(row.title).toBe('=1+1')
    const csv = await renderReport(p, 'tests', 'csv', 'am')
    expect(csv.file.toString()).toContain('"\'=1+1"')
    const feature = (await renderReport(p, 'tests', 'feature', 'am')).file.toString()
    expect(feature).toContain('@REQ-')
    expect(feature.match(/^    Then /gm)).toHaveLength(cases.length)
    await expect(renderReport(p, 'summary', 'feature', 'en')).rejects.toThrow('invalidReport')
  })
  it('round trips XLSX and JSON and emits real PDF and Word packages with embedded fonts', async () => {
    const p = sample()
    const json = JSON.parse((await renderReport(p, 'tests', 'json', 'ti')).file.toString())
    const pdf = await renderReport(p, 'tests', 'pdf', 'ti')
    expect(pdf.file.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.file.includes('/FontFile2')).toBe(true)
    const word = await renderReport(p, 'tests', 'docx', 'ti')
    expect(word.file.includes('word/document.xml')).toBe(true)
    expect(word.file.includes('word/fonts/font1.odttf')).toBe(true)
    const xlsx = await renderReport(p, 'tests', 'xlsx', 'ti')
    const { default: Excel } = await import('exceljs')
    const book = new Excel.Workbook()
    await book.xlsx.load(Uint8Array.from(xlsx.file).buffer)
    const sheet = book.worksheets[0]
    expect(sheet.getRow(3).getCell(1).text).toBe(json.rows[0].id)
    expect(sheet.getRow(3).getCell(5).text).toBe(json.rows[0].title)
    expect(sheet.rowCount).toBe(json.rows.length + 2)
  })
  it('creates one section per selected language, preserving the primary choice first', async () => {
    const project = sample()
    project.requirements = project.requirements.slice(0, 1)
    for (const format of ['docx', 'pdf'] as const) {
      const report = await renderReport(project, 'conflicts', format, 'am', langs)
      expect(report.filename).toBe('tegebaban-' + project.id + '-conflicts-am-en-om-ti.' + format)
      if (format === 'pdf')
        expect(report.file.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(4)
    }
    await expect(renderReport(project, 'summary', 'csv', 'ti', langs)).rejects.toThrow('invalidReport')
  })
})
