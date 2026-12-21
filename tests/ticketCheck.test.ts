import { describe, it, expect } from 'vitest'
import { generateTests, model, run } from '../packages/simulation-engine/index'
import { checkTicket } from '../packages/simulation-engine/ticketCheck'

const rules = ['owner', 'single', 'holder']
const requirements: { title: string; events: string[]; expected: boolean[] }[] = [
  { title: 'Kidist enters', events: ['enter'], expected: [true, true, true] },
  { title: 'Kidist returns', events: ['enter', 'leave', 'enter'], expected: [true, false, true] },
  {
    title: 'Kidist hands off after leaving',
    events: ['enter', 'leave', 'friend'],
    expected: [false, false, true],
  },
  {
    title: 'A friend enters while Kidist is inside',
    events: ['enter', 'friend'],
    expected: [false, false, false],
  },
  { title: 'A friend presents an unused ticket', events: ['friend'], expected: [false, true, true] },
]

describe('independent festival gate', () => {
  it.each(requirements)('$title', ({ events, expected }) => {
    expect(rules.map((rule) => checkTicket(rule, events))).toEqual(expected)
    expect(
      run('ticket', rules, events)
        .at(-1)!
        .results.map((r) => r.allowed),
    ).toEqual(expected)
  })
  it.each(rules)('executes every generated %s case with a clean gate in each language', (rule) => {
    for (const lang of ['en', 'am', 'om', 'ti'] as const) {
      const cases = generateTests('ticket', rule, lang)
      expect(cases.map((c) => c.events)).toEqual(model('ticket', lang).scenarios.map((s) => s.events))
      for (const row of cases) {
        expect(checkTicket(rule, row.events), row.title).toBe(row.allowed)
      }
    }
  })
  it('checks all action sequences up to five events including denied exits and repeated scans', () => {
    const events = ['enter', 'leave', 'friend', 'friendLeave', 'details']
    let prefixes: string[][] = [[]]
    let checked = 0
    for (let length = 1; length <= 5; length++) {
      prefixes = prefixes.flatMap((prefix) => events.map((event) => [...prefix, event]))
      for (const trace of prefixes) {
        const expected = run('ticket', rules, trace)
          .at(-1)!
          .results.map((r) => r.allowed)
        expect(
          rules.map((rule) => checkTicket(rule, trace)),
          trace.join(', '),
        ).toEqual(expected)
        checked++
      }
    }
    expect(checked).toBe(3905)
  })
  it('rejects malformed inputs instead of defaulting to an open gate', () => {
    expect(() => checkTicket('other', ['enter'])).toThrow(RangeError)
    expect(() => checkTicket('holder', ['unknown'])).toThrow(RangeError)
    expect(() => checkTicket('owner', [])).toThrow(RangeError)
  })
})
