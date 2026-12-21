import { machines, type Domain as Preset, type Machine, type Lang, type Transition } from './models.ts'
import { customMachine, type CustomMachine, type CustomModel } from './custom.ts'
import { translate } from './translations.ts'

export type { Domain as Preset, Lang, Category } from './models.ts'
export { type CustomModel, isCustomModel } from './custom.ts'
export type Domain = Preset | CustomModel
export const domains: Preset[] = ['ticket', 'appointment', 'seat', 'order', 'course', 'file']

type Selected = Machine | CustomMachine

function select(
  domain: Domain,
  rules: string[] = [],
  events: string[] = [],
  lang: Lang = 'en',
): Selected {
  if (typeof domain === 'string' && !domains.includes(domain)) throw new RangeError('Invalid domain')
  const machine = typeof domain === 'string' ? machines[domain] : customMachine(domain, lang)
  if (rules.some((id) => !machine.rules.some(([rule]) => rule === id)))
    throw new RangeError('Invalid rule')
  if (events.some((id) => typeof id !== 'string' || !Object.hasOwn(machine.actions, id)))
    throw new RangeError('Invalid event')
  return machine
}

// Only preset strings are catalogue keys. A designer may legitimately name
// an object "Open", "{0}" or "Allowed" without opting into translation.
function display(machine: Selected, text: string, lang: Lang) {
  return 'custom' in machine ? text : translate(text, lang)
}

function stateLabel(machine: Selected, code: string, lang: Lang) {
  if ('custom' in machine) return machine.states[code]
  const [key, name, minutes] = code.split(':')
  const label = translate(machine.states[key], lang)
  if (name && machine === machines.course) return label + ' · ' + translate(machine.states[name], lang)
  return label.replace('{0}', name === 'AB' ? 'A + B' : name).replace('{1}', minutes)
}

export function model(domain: Domain, lang: Lang = 'en') {
  const machine = select(domain, [], [], lang)
  const t = (s: string) => display(machine, s, lang)
  return {
    name: t(machine.name),
    requirement: t(machine.requirement),
    question: t(machine.question),
    consequence: t(machine.consequence),
    rules: machine.rules.map(([id, label, description]) => ({
      id,
      label: t(label),
      description: t(description),
    })),
    events: Object.entries(machine.actions).map(([id, [, , label]]) => ({ id, label: t(label) })),
    scenarios: machine.scenarios.map(([name, , ...events]) => ({ name: t(name), events })),
    initial: stateLabel(machine, machine.initial, lang),
  }
}

// Comparison uses the outcome of the current action, never a translated
// string. E.g. exiting is the same action even if a future re-entry is denied.
function differs(transitions: Transition[]) {
  return transitions.some(
    (t) => t.allowed !== transitions[0].allowed || t.effect !== transitions[0].effect,
  )
}

export function run(domain: Domain, rules: string[], events: string[], lang: Lang = 'en') {
  const machine = select(domain, rules, events, lang)
  if (!rules.length) throw new RangeError('No rules')
  return trace(machine, rules, events, lang)
}

function trace(machine: Selected, rules: string[], events: string[], lang: Lang) {
  const states = rules.map(() => machine.initial)
  return events.map((event) => {
    const transitions = rules.map((rule, i) => machine.step(rule, states[i], event))
    const results = transitions.map(({ allowed, next, reason, effect }, i) => {
      states[i] = next
      return {
        allowed,
        reason: display(machine, reason, lang),
        state: stateLabel(machine, next, lang),
        code: next,
        effect,
      }
    })
    return { event, diverged: differs(transitions), results }
  })
}

// BFS on the synchronous product of finite machines. Every edge has unit
// cost. Check an edge's outputs *before* pruning repeated state tuples, since
// read-only actions can disagree while leaving every state unchanged.
export function shortest(domain: Domain, rules: string[]): string[] | null {
  const machine = select(domain, rules)
  const distinct = [...new Set(rules)]
  if (distinct.length < 2) return null
  const queue = [{ states: distinct.map(() => machine.initial), path: [] as string[] }]
  const visited = new Set([JSON.stringify(queue[0].states)])
  for (let head = 0; head < queue.length; head++) {
    const { states, path } = queue[head]
    for (const event of Object.keys(machine.actions)) {
      const moves = distinct.map((rule, i) => machine.step(rule, states[i], event))
      if (differs(moves)) return [...path, event]
      const next = moves.map((t) => t.next)
      const key = JSON.stringify(next)
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ states: next, path: [...path, event] })
    }
  }
  return null
}

export function describeRule(domain: Domain, ruleId: string, lang: Lang = 'en') {
  const machine = select(domain, [ruleId], [], lang)
  const [id, label, description, ...constraints] = machine.rules.find(([id]) => id === ruleId)!
  const actions = Object.entries(machine.actions).map(([event, [actor, action]]) => ({
    event,
    actor,
    action,
  }))
  const states = new Set([machine.initial])
  const outcomes = new Set<string>()
  const exceptions = new Set<string>()
  const permissions: Record<string, string[]> = {}
  // A permission lists the exact reachable states in which the event is valid.
  // The event definition binds it to an actor and action.
  const transitions: { from: string; event: string; to: string; effect: string }[] = []
  for (const state of states) {
    for (const { event } of actions) {
      const t = machine.step(ruleId, state, event)
      if (t.allowed) {
        states.add(t.next)
        outcomes.add(t.effect)
        ;(permissions[event] ??= []).push(state)
        transitions.push({ from: state, event, to: t.next, effect: t.effect })
      } else exceptions.add(event)
    }
  }
  return {
    id,
    domain,
    label: display(machine, label, lang),
    description: display(machine, description, lang),
    actors: [...new Set(actions.map((a) => a.actor))],
    actions,
    preconditions: { initial: machine.initial, fixture: machine.fixture },
    states: [...states],
    stateLabels: Object.fromEntries([...states].map((code) => [code, stateLabel(machine, code, lang)])),
    events: Object.keys(machine.actions),
    expectedOutcomes: [...outcomes],
    constraints,
    permissions,
    exceptions: [...exceptions],
    transitions,
    defaultOutcome: 'denied',
  }
}

export function generateTests(domain: Domain, ruleId: string, lang: Lang = 'en') {
  const machine = select(domain, [ruleId], [], lang)
  const t = (s: string) => display(machine, s, lang)
  const scenarios = 'custom' in machine ? machine.cases(ruleId) : machine.scenarios
  return scenarios.map(([name, category, ...events]) => {
    const steps = trace(machine, [ruleId], events, lang)
    const { allowed, state, reason } = steps[steps.length - 1].results[0]
    return {
      title: t(name),
      category,
      preconditions: stateLabel(machine, machine.initial, lang),
      events,
      steps: events.map((event) => t(machine.actions[event][2])).join(' → '),
      data: machine.fixture + ' · ' + ruleId,
      expected: translate(allowed ? 'Allowed' : 'Denied', lang) + ' · ' + state + ' · ' + reason,
      priority: category === 'functional' || category === 'positive' ? 'Medium' : 'High',
      allowed,
    }
  })
}
