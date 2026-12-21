import type { CustomModel, Lang } from '../simulation-engine'
import { dictionary } from '../translations'

// A small, local grammar. It proposes two editable hypotheses, never a decision.
// In any language each line can give a path: From → Actor: Action → To.
type Edge = { from: number; event: number; to: number }
export type Draft = { domain: CustomModel; source: 'path' | 'phrase' | 'manual' | 'saved' }

export function draftModel(text: string, lang: Lang): Draft {
  const t = dictionary(lang)
  const clean = (s: string) => s.trim().replace(/\s+/gu, ' ')
  const label = (s: string) =>
    clean(s)
      .slice(0, 40)
      .replace(/[\uD800-\uDBFF]$/, '')
      .trim()
  const words = text.trim()
  const states: string[] = []
  const events: CustomModel['events'] = []
  const edges: Edge[] = []
  const state = (name: string) => {
    if (!states.includes(name)) states.push(name)
    return states.indexOf(name)
  }
  const lines = words.split(/\r?\n/).map(clean).filter(Boolean)
  let path = lines.length > 0 && lines.length <= 36
  for (const line of lines.slice(0, 36)) {
    const parts = line.split(/\s*(?:->|→)\s*/u)
    const pair = parts[1]?.split(/\s*[:፡]\s*/u)
    if (
      parts.length !== 3 ||
      pair?.length !== 2 ||
      [parts[0], ...pair, parts[2]].some((x) => !x || x.length > 40)
    ) {
      path = false
      break
    }
    const [actor, action] = pair
    let event = events.findIndex((e) => e.actor === actor && e.action === action)
    if (event < 0) event = events.push({ actor, action }) - 1
    const from = state(parts[0]),
      to = state(parts[2])
    if (edges.some((e) => e.from === from && e.event === event)) path = false
    edges.push({ from, event, to })
  }
  // The second hypothesis permits an immediate repeat of the first step.
  // If that step is already defined, compare against denying it instead.
  if (path && events.length <= 6 && states.length >= 2 && states.length <= 6) {
    const cells = states.map(() => events.map(() => -1))
    for (const { from, event, to } of edges) cells[from][event] = to
    const other = cells.map((row) => row.slice())
    const { to, event } = edges[0]
    const allowRepeat = other[to][event] === -1
    other[to][event] = allowRepeat ? to : -1
    return {
      source: 'path',
      domain: {
        kind: 'custom',
        name: events[0].action,
        states,
        events,
        rules: [
          { label: t('asWritten'), cells },
          { label: t(allowRepeat ? 'repeatYes' : 'repeatNo'), cells: other },
        ],
      },
    }
  }
  const phrase = clean(words.replace(/[.።!?]+$/u, ''))
  const match =
    !/[.።!?\n→]/u.test(phrase) && !words.includes('\n') && !phrase.includes('->')
      ? /^(only\s+)?(?:a\s+|an\s+|the\s+)?(.{1,40}?)\s+(?:can|may|must|shall|should|is allowed to|are allowed to)\s+(.{1,40})$/iu.exec(
          phrase,
        )
      : null
  const recognized =
    match &&
    !/\b(?:not|never|only|after|before|until|if|unless|except|when|then|without)\b/i.test(match[3])
  const actor = recognized ? label(match[2]) : t('draftActor')
  const action = recognized ? label(match[3]) : t('draftAction')
  const only = recognized && !!match[1] && actor !== t('anotherActor')
  return {
    source: recognized ? 'phrase' : 'manual',
    domain: {
      kind: 'custom',
      name: recognized ? action : t('customModel'),
      states: [t('draftInitial'), t('draftEnd')],
      events: only
        ? [
            { actor, action },
            { actor: t('anotherActor'), action },
          ]
        : [{ actor, action }],
      rules: only
        ? [
            {
              label: t('restricted'),
              cells: [
                [1, -1],
                [-1, -1],
              ],
            },
            {
              label: t('openAccess'),
              cells: [
                [1, 1],
                [-1, -1],
              ],
            },
          ]
        : [
            { label: t('repeatNo'), cells: [[1], [-1]] },
            { label: t('repeatYes'), cells: [[1], [1]] },
          ],
    },
  }
}

export function trimModel(d: CustomModel): CustomModel {
  return {
    ...d,
    name: d.name.trim(),
    states: d.states.map((s) => s.trim()),
    events: d.events.map((e) => ({ actor: e.actor.trim(), action: e.action.trim() })),
    rules: d.rules.map((r) => ({ ...r, label: r.label.trim() })),
  }
}

// An action pointing to a removed state must become denied, not silently point to
// the next item. Keep all of the other cells bound to their original targets.
export function removeState(d: CustomModel, index: number): CustomModel {
  if (index === 0 || d.states.length <= 2) return d
  return {
    ...d,
    states: d.states.filter((_, i) => i !== index),
    rules: d.rules.map((r) => ({
      ...r,
      cells: r.cells
        .filter((_, i) => i !== index)
        .map((row) => row.map((n) => (n === index ? -1 : n > index ? n - 1 : n))),
    })),
  }
}
