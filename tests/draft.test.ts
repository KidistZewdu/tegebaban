import { expect, it } from 'vitest'
import { draftModel, removeState, trimModel } from '../packages/shared/draft'
import { dictionary, langs } from '../packages/translations'
import { builder } from '../packages/translations/builder'
import { isCustomModel, shortest, run } from '../packages/simulation-engine'

it('recognizes a role constraint and compares a second actor on the first action', () => {
  const d = draftModel('Only managers can approve requests.', 'en')
  expect(d.source).toBe('phrase')
  expect(d.domain.events[0]).toEqual({ actor: 'managers', action: 'approve requests' })
  expect(shortest(d.domain, ['r0', 'r1'])).toEqual(['e1'])
  expect(run(d.domain, ['r0', 'r1'], ['e1'])[0].results.map((r) => r.allowed)).toEqual([false, true])
})
it('supports repeats in positive statements, and falls back explicitly for unfamiliar or conditional prose', () => {
  const d = draftModel('A student may borrow a calculator.', 'en')
  expect(d.domain.events[0].actor).toBe('student')
  expect(shortest(d.domain, ['r0', 'r1'])).toEqual(['e0', 'e0'])
  for (const input of [
    'Orders require review',
    'Users can not see files',
    'Staff may leave after check-in',
    'a -> b',
    'A → Bob: X → B\nA → Bob: X → C',
  ])
    expect(draftModel(input, 'en').source).toBe('manual')
})
it.each(langs)('preserves authored labels and supports arrow paths in %s', (lang) => {
  const t = dictionary(lang)
  const a = draftModel(t('examplePath') + '\n' + t('returnPath').replaceAll('→', '->'), lang)
  expect(a.source).toBe('path')
  expect(isCustomModel(a.domain)).toBe(true)
  expect(a.domain.rules[0].cells).toEqual([
    [1, -1],
    [-1, 0],
  ])
  expect(shortest(a.domain, ['r0', 'r1'])).toEqual(['e0', 'e0'])
})
it('removing a state keeps existing event bindings and denies obsolete destinations', () => {
  const d = draftModel('A → A: x → B\nB → B: y → C\nC → C: z → C', 'en').domain
  const result = removeState(d, 1)
  expect(result.rules[0].cells).toEqual([
    [-1, -1, -1],
    [-1, -1, 1],
  ])
  expect(trimModel({ ...result, name: ' new ' }).name).toBe('new')
  expect(d.states).toHaveLength(3)
})
it('ships all model editor copy in four languages', () => {
  for (const line of builder.trim().split('\n')) {
    const values = line.split('|')
    expect(values).toHaveLength(5)
    expect(values.every(Boolean)).toBe(true)
  }
})
