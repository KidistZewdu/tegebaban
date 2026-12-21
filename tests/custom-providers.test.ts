import { afterEach, describe, expect, it, vi } from 'vitest'
import { analyze, interpret, openAIProvider } from '../packages/ai-service/index'
import { kinds, projectReport, renderReport } from '../packages/report-generator/index'
import type { Project } from '../packages/shared/api'
import { generateTests, type CustomModel } from '../packages/simulation-engine/index'

function library(count = 2): CustomModel {
  return {
    kind: 'custom',
    name: 'Library loans',
    states: ['Available', 'Borrowed', 'Reserved'],
    events: [
      { actor: 'Student', action: 'Check out' },
      { actor: 'Librarian', action: 'Release' },
    ],
    rules: [
      {
        label: 'Direct loan',
        cells: [
          [1, -1],
          [-1, 0],
          [-1, 0],
        ],
      },
      {
        label: 'Staff review',
        cells: [
          [2, -1],
          [-1, 0],
          [-1, 1],
        ],
      },
      {
        label: 'ማረጋገጫ ያስፈልጋል',
        cells: [
          [-1, 1],
          [-1, 0],
          [-1, 0],
        ],
      },
      {
        label: 'Self checkout',
        cells: [
          [1, -1],
          [1, 0],
          [-1, 0],
        ],
      },
    ].slice(0, count),
  }
}

function fixture(): Project {
  const domain = library()
  const at = '2026-01-01T00:00:00.000Z'
  return {
    id: 4,
    name: 'Library',
    description: '',
    objectives: '',
    appType: 'Web',
    languages: ['en', 'am', 'ti', 'om'],
    ownerId: 1,
    role: 'admin',
    members: [],
    demo: true,
    requirements: [
      {
        id: 12,
        authorId: 1,
        projectId: 4,
        version: 1,
        at,
        domain,
        lang: 'en',
        text: 'A student may request a loan.',
        mode: 'team',
        structured: {},
        status: 'approved',
        responded: 1,
        required: 1,
        mine: true,
        conflict: true,
        shortest: ['e0'],
        analysis: null,
        analysisLang: null,
        lastRun: null,
        answers: [
          {
            id: 5,
            userId: 1,
            name: 'Member',
            role: 'client',
            text: 'Human response',
            lang: 'en',
            ruleId: 'r0',
            source: 'human',
            uncertain: false,
            at,
          },
          {
            id: 6,
            userId: null,
            name: 'Agent',
            role: 'ai',
            text: 'Agent response',
            lang: 'en',
            ruleId: 'r1',
            source: 'demo',
            uncertain: false,
            at,
          },
        ],
        comments: [],
        translations: [],
        versions: [],
        decisions: [
          {
            id: 7,
            ruleId: 'r1',
            text: 'Use a staff queue.',
            name: 'Member',
            at,
            votes: [],
            status: 'approved',
            version: 1,
          },
        ],
        tests: generateTests(domain, 'r1').map((tc, index) => ({
          ...tc,
          id: index + 1,
          requirementId: 12,
          decisionId: 7,
          version: 1,
          status: 'draft',
          edited: false,
        })),
      },
    ],
  }
}

describe('Local custom model provider', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
  it('uses Unicode rule labels and initial destinations without claiming certainty', async () => {
    for (const count of [2, 3, 4]) {
      const domain = library(count)
      const rule = domain.rules.at(-1)!
      const answer = await interpret(
        domain,
        'Choose ' + rule.label.toUpperCase() + '!',
        count === 3 ? 'am' : 'en',
        true,
      )
      expect(answer).toMatchObject({ ruleId: 'r' + (count - 1), source: 'demo', uncertain: true })
      expect(answer.text).toContain(rule.label)
    }
    expect((await interpret(library(), 'Mark the item Reserved.', 'en', true)).ruleId).toBe('r1')
    expect((await interpret(library(), 'This wording matches neither option.', 'en', true)).ruleId).toBe(
      'r0',
    )
    expect((await interpret(library(4), 'Staff review or self checkout?', 'en', true)).ruleId).toBe('r0')
  })
  it('keeps both operations local even if the server has an enabled hosted provider', async () => {
    const network = vi.fn()
    vi.stubGlobal('fetch', network)
    vi.stubEnv('OPENAI_ENABLED', 'true')
    vi.stubEnv('OPENAI_API_KEY', 'fake-test-key')
    const domain = library()
    const original = 'Require staff review.'
    const answer = await interpret(domain, original, 'en')
    expect(answer).toMatchObject({ source: 'demo', ruleId: 'r1', uncertain: true })
    const answers = [
      { text: 'Direct loan', ruleId: 'r0', role: 'client' },
      { ...answer, role: 'ai' },
    ]
    const analysis = await analyze(domain, original, answers, 'en')
    expect(analysis.source).toBe('demo')
    expect(analysis.summary).toContain('Staff review')
    expect(analysis.summary).toContain('Direct loan')
    expect(analysis.tests.length).toBeGreaterThan(0)
    const hosted = openAIProvider('fake', 'test', network)
    const context = { domain, original, lang: 'en' as const }
    await expect(hosted.interpret(context)).rejects.toThrow('providerUnavailable')
    await expect(hosted.analyze({ ...context, answers })).rejects.toThrow('providerUnavailable')
    expect(network).not.toHaveBeenCalled()
  })
  it('bounds analysis lists for a dense six-state model and rejects invalid rule references', async () => {
    const model = library()
    model.states = Array.from({ length: 6 }, (_, i) => 'State ' + i)
    model.events = model.states.map((_, i) => ({ actor: 'User', action: 'Event ' + i }))
    for (const [i, rule] of model.rules.entries()) {
      rule.cells = model.states.map((_, s) =>
        model.events.map((_, e) => (e === 0 ? (s + 1) % 6 : i === 0 ? -1 : s)),
      )
    }
    const answers = [
      { ruleId: 'r0', text: 'First' },
      { ruleId: 'r1', text: 'Second' },
    ]
    const analysis = await analyze(model, 'Try all six events', answers, 'en', true)
    expect(analysis.edgeCases.length).toBeLessThanOrEqual(12)
    await expect(
      analyze(model, 'Try all six events', [{ ruleId: 'r9', text: 'Unknown' }], 'en', true),
    ).rejects.toThrow()
  })
})

describe('Custom model reports', () => {
  it('includes named states, actors, actions, alternatives, approvals and generated checks', async () => {
    const p = fixture()
    for (const kind of kinds) expect(projectReport(p, kind, 'en').rows.length).toBeGreaterThan(0)
    const specification = projectReport(p, 'srs', 'am').rows[0]
    for (const name of [
      'Student',
      'Check out',
      'Librarian',
      'Release',
      'Available',
      'Reserved',
      'Direct loan',
      'Staff review',
    ])
      expect(specification.domain).toContain(name)
    expect(specification.rule).toContain('r1 · Staff review')
    const conflict = projectReport(p, 'conflicts', 'en').rows[0]
    expect(conflict.scenario).toContain('Check out')
    expect(conflict.consequences).toContain('Borrowed')
    expect(conflict.consequences).toContain('Reserved')
    expect(projectReport(p, 'security', 'en').rows[0].privacy).toContain('manually')
    const feature = await renderReport(p, 'tests', 'feature', 'en')
    expect(feature.file.toString()).toContain('@REQ-12')
    expect(feature.file.toString()).toContain('Check out')
  })
  it('never exports unexposed interpretations or decision references while collecting', () => {
    const p = fixture()
    p.requirements[0].status = 'collecting'
    for (const kind of kinds) {
      const output = JSON.stringify(projectReport(p, kind, 'en'))
      expect(output).not.toMatch(/Human response|Agent response|Use a staff queue|Staff review/)
    }
  })
})
