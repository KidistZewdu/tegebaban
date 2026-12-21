import { describe, it, expect } from 'vitest'
import {
  run,
  shortest,
  domains,
  model,
  generateTests,
  describeRule,
  type Domain,
} from '../packages/simulation-engine'
import { machines } from '../packages/simulation-engine/models'
import { translate } from '../packages/simulation-engine/translations'
import { strings } from '../packages/translations/strings'

const ids = (d: Domain) => model(d).rules.map((r) => r.id)
const final = (d: Domain, events: string[]) => run(d, ids(d), events).at(-1)!
const allowed = (d: Domain, ...events: string[]) => final(d, events).results.map((r) => r.allowed)
const locales = ['am', 'om', 'ti'] as const

describe('ticket model', () => {
  it('implements the five example scenarios in order', () => {
    const cases = model('ticket').scenarios.slice(0, 5)
    expect(cases.map(({ events }) => allowed('ticket', ...events))).toEqual([
      [true, true, true],
      [true, false, true],
      [false, false, true],
      [false, false, false],
      [false, true, true],
    ])
    expect(cases.map(({ events }) => final('ticket', events).diverged)).toEqual([
      false,
      true,
      true,
      false,
      true,
    ])
  })
  it('discovers a one-action witness or a three-action re-entry witness', () => {
    expect(shortest('ticket', ids('ticket'))).toEqual(['friend'])
    expect(shortest('ticket', ['holder', 'single', 'single'])).toEqual(['enter', 'leave', 'enter'])
  })
  it('blocks actors from checking each other out and preserves state through rejected events', () => {
    expect(final('ticket', ['enter', 'friendLeave', 'friend']).results.map((r) => r.code)).toEqual([
      'kidist',
      'kidist',
      'kidist',
    ])
    expect(allowed('ticket', 'friend', 'friendLeave', 'enter')).toEqual([true, false, true])
  })
})

describe('deterministic state models', () => {
  it('handles payment races and the exact interval of an unpaid hold', () => {
    expect(allowed('seat', 'bookA', 'bookB', 'payB')).toEqual([false, true, false])
    expect(allowed('seat', 'bookB', 'wait9', 'bookA')).toEqual([false, true, false])
    expect(allowed('seat', 'bookB', 'wait9', 'wait1', 'bookA')).toEqual([false, true, true])
    expect(allowed('seat', 'bookB', 'wait9', 'wait1', 'payB')).toEqual([true, true, false])
    expect(allowed('seat', 'bookA', 'payA', 'wait9', 'wait1', 'bookB')).toEqual([false, false, false])
    expect(allowed('seat', 'bookA', 'bookB', 'payB', 'payA')).toEqual([true, false, true])
  })
  it('handles appointment dependencies', () => {
    expect(allowed('appointment', 'book', 'visit')).toEqual([true, false, false])
    expect(allowed('appointment', 'book', 'pay', 'visit')).toEqual([true, false, true])
    expect(allowed('appointment', 'book', 'confirm', 'visit')).toEqual([true, true, false])
    expect(allowed('appointment', 'book', 'cancel', 'visit')).toEqual([false, false, false])
  })
  it('disagrees on the refund destination even when approval is unanimous', () => {
    const s = final('order', ['cancel', 'refund'])
    expect(s.results.map((r) => r.effect)).toEqual(['cash', 'cash', 'credit'])
    expect(s.diverged).toBe(true)
    expect(allowed('order', 'pack', 'cancel')).toEqual([true, false, true])
    expect(allowed('order', 'pack', 'ship', 'cancel')).toEqual([false, false, false])
    expect(allowed('order', 'cancel', 'refund', 'refund')).toEqual([false, false, false])
  })
  it('checks qualifications, availability, withdrawal and re-registration', () => {
    expect(allowed('course', 'waive', 'enroll')).toEqual([false, true, false])
    expect(allowed('course', 'pass', 'fill', 'enroll')).toEqual([false, false, true])
    expect(allowed('course', 'pass', 'enroll', 'drop', 'enroll')).toEqual([true, true, true])
  })
  it('distinguishes link access from invitation and revokes both', () => {
    expect(shortest('file', ['invited', 'link'])).toEqual(['share', 'openGuest'])
    expect(allowed('file', 'share', 'openOther')).toEqual([false, false, true])
    expect(allowed('file', 'share', 'download')).toEqual([false, false, false])
    expect(allowed('file', 'invite', 'download')).toEqual([false, true, true])
    expect(allowed('file', 'invite', 'share', 'revoke', 'openGuest')).toEqual([false, false, false])
  })
  it('rejects events, domains and rules outside the finite catalogue', () => {
    expect(() => model('constructor' as Domain)).toThrow(RangeError)
    expect(() => shortest('seat', ['owner'])).toThrow(RangeError)
    expect(() => generateTests('seat', 'toString')).toThrow(RangeError)
    expect(() => run('ticket', [], [])).toThrow(RangeError)
    expect(() => run('ticket', ['owner'], ['__proto__'])).toThrow(RangeError)
  })
})

describe.each(domains)('%s', (domain) => {
  const rules = ids(domain)
  const machine = machines[domain]
  it('finds a shortest trace for every differing pair and none for identical rules', () => {
    const events = Object.keys(machine.actions)
    for (const [i, a] of rules.entries()) {
      expect(shortest(domain, [a, a, a])).toBeNull()
      for (const b of rules.slice(i + 1)) {
        const pair = [a, b]
        const witness = shortest(domain, pair)!
        expect(witness).not.toBeNull()
        expect(run(domain, pair, witness).at(-1)?.diverged).toBe(true)
        // An exhaustive oracle for every strictly shorter trace, with no pruning.
        let paths: string[][] = [[]]
        for (let depth = 1; depth < witness.length; depth++) {
          paths = paths.flatMap((path) => events.map((e) => [...path, e]))
          for (const path of paths)
            expect(run(domain, pair, path).some((step) => step.diverged)).toBe(false)
        }
      }
    }
  })
  it('exports the exact permission relation over reachable states', () => {
    for (const rule of rules) {
      const table = describeRule(domain, rule)
      for (const state of table.states) {
        for (const event of table.events) {
          const result = machine.step(rule, state, event)
          expect(table.states).toContain(result.next)
          expect(table.permissions[event]?.includes(state) ?? false).toBe(result.allowed)
          if (!result.allowed) expect(result.next).toBe(state)
          if (event === 'details') expect(result.allowed).toBe(false)
        }
      }
    }
  })
  it('translates all reachable reasons, labels and tests while preserving model identity', () => {
    const phrases = [
      machine.name,
      machine.requirement,
      machine.question,
      machine.consequence,
      ...Object.values(machine.states),
      ...Object.values(machine.actions).map((a) => a[2]),
      ...machine.rules.flatMap((r) => [r[1], r[2]]),
      ...machine.scenarios.map((s) => s[0]),
    ]
    for (const rule of rules) {
      for (const state of describeRule(domain, rule).states) {
        for (const event of Object.keys(machine.actions))
          phrases.push(machine.step(rule, state, event).reason)
      }
      const en = generateTests(domain, rule)
      expect(new Set(en.map((t) => t.category))).toEqual(
        new Set(['positive', 'negative', 'functional', 'boundary', 'permission', 'privacy', 'business']),
      )
      for (const lang of locales) {
        const tests = generateTests(domain, rule, lang)
        expect(tests.map((t) => [t.events, t.allowed])).toEqual(en.map((t) => [t.events, t.allowed]))
        for (const [i, t] of tests.entries()) {
          expect(t.expected).not.toBe(en[i].expected)
          expect(t.expected).not.toMatch(/undefined|\{\d+\}/)
          const trace = run(domain, [rule], t.events, lang)
          expect(trace.at(-1)?.results[0].allowed).toBe(t.allowed)
          expect(trace.map((s) => s.results[0].code)).toEqual(
            run(domain, [rule], t.events).map((s) => s.results[0].code),
          )
        }
      }
    }
    for (const source of new Set(phrases))
      for (const lang of locales) expect(translate(source, lang), source).not.toBe(source)
  })
})

it('ships all core UI terms in English, Amharic, Afaan Oromoo and Tigrinya', () => {
  const keys = new Set()
  for (const line of strings.trim().split('\n')) {
    const columns = line.trim().split('|')
    expect(columns, line).toHaveLength(5)
    expect(
      columns.every((c) => c.trim().length > 0),
      line,
    ).toBe(true)
    expect(keys.has(columns[0])).toBe(false)
    keys.add(columns[0])
  }
})
