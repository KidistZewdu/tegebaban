import { describe, expect, it } from 'vitest'
import {
  describeRule,
  domains,
  generateTests,
  isCustomModel,
  model,
  run,
  shortest,
  type CustomModel,
  type Preset,
} from '../packages/simulation-engine/index.ts'

function workflow(): CustomModel {
  return {
    kind: 'custom',
    name: 'Purchase requests',
    states: ['Draft', 'Pending', 'Approved', 'Archived'],
    events: [
      { actor: 'Staff', action: 'Submit' },
      { actor: 'Manager', action: 'Approve' },
      { actor: 'Staff', action: 'Withdraw' },
    ],
    rules: [
      {
        label: 'Withdraw until approval',
        cells: [
          [1, -1, -1],
          [1, 2, 0],
          [-1, 2, -1],
          [-1, -1, -1],
        ],
      },
      {
        label: 'Withdraw anytime',
        cells: [
          [1, -1, -1],
          [1, 2, 0],
          [-1, 2, 0],
          [-1, -1, -1],
        ],
      },
    ],
  }
}

const languages = ['en', 'am', 'om', 'ti'] as const

describe('custom table validation', () => {
  it('keeps the preset menu separate and accepts the smallest valid identical tables', () => {
    const presets: Preset[] = domains
    expect(presets).toHaveLength(6)
    expect(
      isCustomModel({
        kind: 'custom',
        name: 'A',
        states: ['A', 'B'],
        events: [{ actor: 'Owner', action: 'Enter' }],
        rules: [
          { label: 'First', cells: [[0], [-1]] },
          { label: 'Second', cells: [[0], [-1]] },
        ],
      }),
    ).toBe(true)
  })
  it('validates JSON shape, text, sizes, uniqueness and exact matrix dimensions', () => {
    const d = workflow()
    const r = d.rules[0]
    const e = d.events[0]
    const broken: unknown[] = [
      null,
      true,
      3,
      [],
      {},
      'custom',
      { ...d, kind: 'domain' },
      { ...d, debug: true },
      ...['', ' ', ' x', 'x ', 'a\nb', 'a\u0000b', 'a\u202eb', 'a'.repeat(61)].map((name) => ({
        ...d,
        name,
      })),
      ...[
        [],
        ['A'],
        ['A', 'a'],
        ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
        ['A', 'B', 'C', 'á'.repeat(41)],
        ['A', 'B', 'é', 'e\u0301'],
        ['A', 'B', 'C', 1],
      ].map((states) => ({ ...d, states })),
      { ...d, events: [] },
      { ...d, events: [e, e, d.events[2]] },
      { ...d, events: [{ ...e, actor: ' ' }, ...d.events.slice(1)] },
      { ...d, events: [{ ...e, action: 'x'.repeat(41) }, ...d.events.slice(1)] },
      { ...d, events: [{ ...e, code: 'noop' }, ...d.events.slice(1)] },
      { ...d, rules: [r] },
      { ...d, rules: [r, r] },
      { ...d, rules: Array.from({ length: 5 }, (_, i) => ({ ...r, label: String(i) })) },
      { ...d, rules: [r, { ...r, label: ' ' }] },
      { ...d, rules: [r, { ...r, label: 'x'.repeat(41) }] },
      { ...d, rules: [{ ...r, fn: 'noop' }, d.rules[1]] },
      ...[
        null,
        [],
        r.cells.slice(1),
        [...r.cells, r.cells[0]],
        [[], ...r.cells.slice(1)],
        [new Array(3), ...r.cells.slice(1)],
        new Array(4),
        ...[4, -2, 0.1, Infinity, NaN, true, '1', null, {}].map((cell) => [
          [1, cell, -1],
          ...r.cells.slice(1),
        ]),
      ].map((cells) => ({ ...d, rules: [{ ...r, cells }, d.rules[1]] })),
    ]
    for (const item of broken) expect(isCustomModel(item), JSON.stringify(item)).toBe(false)
  })
  it('rejects unknown IDs and malformed tables at every public entry point', () => {
    const d = workflow()
    expect(() => shortest(d, ['r0', '0'])).toThrow(RangeError)
    expect(() => run(d, ['r0'], ['__proto__'])).toThrow(RangeError)
    expect(() => generateTests(d, 'r02')).toThrow(RangeError)
    expect(() => describeRule(d, 'r2')).toThrow(RangeError)
    d.rules[0].cells[0][0] = 10
    expect(() => model(d)).toThrow(RangeError)
    expect(() => run(d, ['r0'], ['e0'])).toThrow(RangeError)
    expect(() => shortest(d, ['r0'])).toThrow(RangeError)
    expect(() => generateTests(d, 'r0')).toThrow(RangeError)
    expect(() => describeRule(d, 'r0')).toThrow(RangeError)
  })
})

describe('custom simulations', () => {
  it('searches through loops to a shortest disagreement and replays denials without mutation', () => {
    const d = workflow()
    const before = structuredClone(d)
    const path = shortest(d, ['r0', 'r1', 'r1'])
    expect(path).toEqual(['e0', 'e1', 'e2'])
    expect(model(d).scenarios[0].events).toEqual(path)
    expect(model(d).rules[0].description).toContain('Withdraw')
    const steps = run(d, ['r0', 'r1'], [...path!, 'e1'])
    expect(steps.map((s) => s.diverged)).toEqual([false, false, true, true])
    expect(steps[2].results[0]).toMatchObject({ allowed: false, code: 's2', effect: 'denied' })
    expect(steps[2].results[1]).toMatchObject({ allowed: true, code: 's0', effect: 's0' })
    expect(steps[3].results[0]).toMatchObject({ allowed: true, code: 's2' })
    expect(steps[3].results[1]).toMatchObject({ allowed: false, code: 's0' })
    expect(d).toEqual(before)
  })
  it('ignores unreachable differences and compares allowed destinations', () => {
    const d = workflow()
    d.rules[1].cells = structuredClone(d.rules[0].cells)
    d.rules[1].cells[3][2] = 0
    expect(shortest(d, ['r0', 'r1'])).toBeNull()
    d.rules[1].cells[0][0] = 0
    expect(shortest(d, ['r0', 'r1'])).toEqual(['e0'])
    const [step] = run(d, ['r0', 'r1'], ['e0'])
    expect(step.results.every((r) => r.allowed)).toBe(true)
    expect(step.diverged).toBe(true)
  })
  it('enumerates only reachable states and covers every event from each exactly once', () => {
    const d = workflow()
    const graph = describeRule(d, 'r0')
    expect(graph.states).toEqual(['s0', 's1', 's2'])
    expect(graph.permissions.e2).toEqual(['s1'])
    expect(graph.transitions).toContainEqual({ from: 's1', event: 'e2', to: 's0', effect: 's0' })
    expect(graph.actors).toEqual(['Staff', 'Manager'])
    const cases = generateTests(d, 'r0')
    const observed = new Set<string>()
    for (const row of cases) {
      const trace = run(d, ['r0'], row.events)
      const before = trace.at(-2)?.results[0].code ?? 's0'
      const last = trace.at(-1)!
      observed.add(before + last.event)
      expect(last.results[0].allowed).toBe(row.allowed)
      expect(row.expected).toContain(last.results[0].state)
      expect(trace.slice(0, -1).every((s) => s.results[0].allowed)).toBe(true)
    }
    expect(observed).toEqual(new Set(graph.states.flatMap((s) => graph.events.map((e) => s + e))))
    expect(cases).toHaveLength(9)
  })
  it('preserves user labels exactly, even when they match translation keys or state tokens', () => {
    const d = workflow()
    d.name = 'Open'
    d.rules[0].label = 'Allowed'
    d.states = ['Open', 'Held · {0} · {1} min', 'የጸደቀ', 'Unused']
    d.events[0] = { actor: 'ገዢ', action: 'Submit' }
    const questions = new Set<string>()
    const reasons = new Set<string>()
    for (const lang of languages) {
      const m = model(d, lang)
      expect(m.name).toBe('Open')
      expect(m.rules[0].label).toBe('Allowed')
      expect(m.initial).toBe('Open')
      expect(m.events[0].label).toBe('ገዢ · Submit')
      const step = run(d, ['r0'], ['e0'], lang)[0].results[0]
      expect(step.state).toBe(d.states[1])
      expect(describeRule(d, 'r0', lang).stateLabels.s2).toBe('የጸደቀ')
      expect(generateTests(d, 'r0', lang)[0].steps).toBe('ገዢ · Submit')
      questions.add(m.question)
      reasons.add(step.reason)
    }
    expect(questions.size).toBe(4)
    expect(reasons.size).toBe(4)
  })
  it('bounds search and test generation at maximum model dimensions', () => {
    const states = Array.from({ length: 6 }, (_, i) => String(i).repeat(40))
    const d: CustomModel = {
      kind: 'custom',
      name: 'A'.repeat(60),
      states,
      events: states.map((action) => ({ actor: 'B'.repeat(40), action })),
      rules: states.slice(0, 4).map((label) => ({
        label,
        cells: states.map((_, i) => states.map((_, j) => (j === 0 ? (i + 1) % 6 : -1))),
      })),
    }
    expect(isCustomModel(d)).toBe(true)
    expect(shortest(d, ['r0', 'r1', 'r2', 'r3'])).toBeNull()
    expect(model(d).scenarios.length).toBeLessThanOrEqual(12)
    const cases = generateTests(d, 'r3')
    expect(cases).toHaveLength(36)
    expect(Math.max(...cases.map((row) => row.events.length))).toBe(6)
  })
})
