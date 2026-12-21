import type { Lang, Machine } from './models.ts'
import { translate } from './translations.ts'

/** A table is inert JSON. Every cell is either a denial or the index of a destination state. */
export type CustomModel = {
  kind: 'custom'
  name: string
  states: string[]
  events: { actor: string; action: string }[]
  rules: { label: string; cells: number[][] }[]
}

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return false
  return (
    Reflect.ownKeys(value).length === keys.length &&
    keys.every((key) => {
      const d = Object.getOwnPropertyDescriptor(value, key)
      return d?.enumerable && 'value' in d
    })
  )
}

// Array.every skips holes. Check each own index explicitly before examining values.
function list(value: unknown, min: number, max = min): value is unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) return false
  if (Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) {
    const d = Object.getOwnPropertyDescriptor(value, i)
    if (!d?.enumerable || !('value' in d)) return false
  }
  return true
}

function text(value: unknown, limit = 40): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= limit &&
    value.trim() === value &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)
  )
}

const folded = (value: string) => value.normalize('NFC').toLowerCase()

export function isCustomModel(value: unknown): value is CustomModel {
  if (
    !record(value, ['kind', 'name', 'states', 'events', 'rules']) ||
    value.kind !== 'custom' ||
    !text(value.name, 60)
  )
    return false
  const { states, events, rules } = value
  if (!list(states, 2, 6) || !list(events, 1, 6) || !list(rules, 2, 4)) return false

  const names = new Set<string>()
  for (const state of states) {
    if (!text(state) || names.has(folded(state))) return false
    names.add(folded(state))
  }
  const pairs = new Set<string>()
  for (const e of events) {
    if (!record(e, ['actor', 'action']) || !text(e.actor) || !text(e.action)) return false
    const key = JSON.stringify([folded(e.actor), folded(e.action)])
    if (pairs.has(key)) return false
    pairs.add(key)
  }
  const labels = new Set<string>()
  for (const r of rules) {
    if (!record(r, ['label', 'cells']) || !text(r.label) || labels.has(folded(r.label))) return false
    labels.add(folded(r.label))
    if (!list(r.cells, states.length)) return false
    for (const row of r.cells) {
      if (!list(row, events.length)) return false
      for (const cell of row) {
        if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < -1 || cell >= states.length)
          return false
      }
    }
  }
  return true
}

type Copy = {
  question: string
  consequence: string
  blocked: (state: string) => string
  unchanged: (state: string) => string
  changed: (from: string, to: string) => string
}
const copy: Record<Lang, Copy> = {
  en: {
    question: 'Which actors may perform each action, and what should the next state be?',
    consequence: 'The same request could be denied or move the process to a different state.',
    blocked: (s) => 'The rule blocks this action in “' + s + '”.',
    unchanged: (s) => 'The action is permitted. The state remains “' + s + '”.',
    changed: (a, b) => 'The state changes from “' + a + '” to “' + b + '”.',
  },
  am: {
    question: 'እያንዳንዱን ድርጊት ማን መፈጸም ይችላል? ቀጣዩ ሁኔታ ምን መሆን አለበት?',
    consequence: 'ተመሳሳይ ጥያቄ ውድቅ ሊሆን ወይም ሂደቱን ወደ ሌላ ሁኔታ ሊያሸጋግር ይችላል።',
    blocked: (s) => 'ደንቡ በ“' + s + '” ሁኔታ ይህን ድርጊት ይከለክላል።',
    unchanged: (s) => 'ድርጊቱ ተፈቅዷል። ሁኔታው “' + s + '” ሆኖ ይቆያል።',
    changed: (a, b) => 'ሁኔታው ከ“' + a + '” ወደ “' + b + '” ይቀየራል።',
  },
  om: {
    question: 'Gocha tokkoon tokkoon eenyu raawwachuu dandaʼa? Haalli itti aanu maal taʼuu qaba?',
    consequence: 'Gaaffiin wal fakkaatu didamuu ykn adeemsicha gara haala biraatti jijjiiruu dandaʼa.',
    blocked: (s) => 'Seerri kun haala “' + s + '” keessatti gocha kana ni dhowwa.',
    unchanged: (s) => 'Gochi hayyamame. Haalli “' + s + '” taʼee hafa.',
    changed: (a, b) => 'Haalli “' + a + '” irraa gara “' + b + '” jijjiirama.',
  },
  ti: {
    question: 'ንነፍሲ ወከፍ ተግባር መን ክፍጽሞ ይኽእል? ዝቕጽል ኩነት እንታይ ክኸውን ኣለዎ?',
    consequence: 'ሓደ ዓይነት ሕቶ ክንጸግ ወይ ነቲ መስርሕ ናብ ካልእ ኩነት ክቕይሮ ይኽእል።',
    blocked: (s) => 'እቲ ሕጊ ኣብ ኩነት “' + s + '” ነዚ ተግባር ይኽልክል።',
    unchanged: (s) => 'ተግባር ተፈቒዱ። ኩነት “' + s + '” ኮይኑ ይቕጽል።',
    changed: (a, b) => 'ኩነት ካብ “' + a + '” ናብ “' + b + '” ይቕየር።',
  },
}

type Probe = { source: number; event: number; target: number; path: string[] }

// Visit a state once via a shortest prefix, then exercise every outgoing event,
// including denials and self-loops. At most 36 probes, each at most 6 events.
function coverage(cells: number[][]): Probe[] {
  const paths = new Map<number, string[]>([[0, []]])
  const probes: Probe[] = []
  for (const [source, prefix] of paths) {
    cells[source].forEach((target, event) => {
      const path = [...prefix, 'e' + event]
      probes.push({ source, event, target, path })
      if (target >= 0 && !paths.has(target)) paths.set(target, path)
    })
  }
  return probes
}

export type CustomMachine = Machine & {
  custom: true
  cases: (id: string) => Machine['scenarios']
}

/** Compile only the validated decision table. User labels never become IDs or lookup keys. */
export function customMachine(input: CustomModel, lang: Lang): CustomMachine {
  if (!isCustomModel(input)) throw new RangeError('Invalid custom model')
  const { states, events, rules } = input
  const language = copy[lang]
  const eventLabel = (n: number) => events[n].actor + ' · ' + events[n].action
  const title = (p: Probe) => states[p.source] + ' · ' + eventLabel(p.event)
  const tests = rules.map(({ cells }) => coverage(cells))
  const differs = (p: Probe) => rules.some((r) => r.cells[p.source][p.event] !== p.target)
  const description = (i: number) => {
    const probes = tests[i]
    const example = probes.find(differs) ?? probes.find((p) => p.target >= 0) ?? probes[0]
    const verdict = translate(example.target === -1 ? 'Denied' : 'Allowed', lang)
    return (
      title(example) + ' → ' + verdict + (example.target === -1 ? '' : ' · ' + states[example.target])
    )
  }

  // Favor a distinguishing trace, then one direct action per event and a few
  // deeper examples. The acceptance suite uses the full per-rule coverage.
  const unique = new Map<string, Probe>()
  const candidates = tests.flat().sort((a, b) => a.path.length - b.path.length)
  const firstDifference = candidates.find(differs)
  if (firstDifference) unique.set(firstDifference.path.join(','), firstDifference)
  for (const p of candidates) {
    const key = p.path.join(',')
    if (!unique.has(key)) unique.set(key, p)
    if (unique.size === 12) break
  }
  const scenario = (p: Probe): Machine['scenarios'][number] => [
    title(p),
    p.target < 0 ? 'permission' : p.target === p.source ? 'boundary' : 'functional',
    ...p.path,
  ]
  return {
    custom: true,
    name: input.name,
    requirement: input.name,
    question: language.question,
    consequence: language.consequence,
    fixture: input.name,
    initial: 's0',
    rules: rules.map(({ label }, i) => ['r' + i, label, description(i), 'decision_table']),
    actions: Object.fromEntries(
      events.map(({ actor, action }, i) => [
        'e' + i,
        [actor, action, eventLabel(i)] as [string, string, string],
      ]),
    ),
    states: Object.fromEntries(states.map((label, i) => ['s' + i, label])),
    scenarios: [...unique.values()].map(scenario),
    cases: (id) => tests[Number(id.slice(1))].map(scenario),
    step(ruleId, state, eventId) {
      const source = Number(state.slice(1))
      const target = rules[Number(ruleId.slice(1))].cells[source][Number(eventId.slice(1))]
      if (target === -1)
        return {
          allowed: false,
          next: state,
          effect: 'denied',
          reason: language.blocked(states[source]),
        }
      const reason =
        target === source
          ? language.unchanged(states[source])
          : language.changed(states[source], states[target])
      return { allowed: true, next: 's' + target, effect: 's' + target, reason }
    },
  }
}
