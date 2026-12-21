import { securityReview, templateTranslation } from '../ai-service/index'
import {
  model,
  generateTests,
  run,
  isCustomModel,
  type CustomModel,
  type Lang,
} from '../simulation-engine/index'
import { translate as term } from '../simulation-engine/translations'
import type { Project, TestCase } from '../shared/api'
import { label, type Label } from './labels'

export const kinds = [
  'srs',
  'conflicts',
  'agreement',
  'acceptance',
  'tests',
  'traceability',
  'security',
  'summary',
] as const
export const formats = ['pdf', 'docx', 'csv', 'json', 'xlsx', 'feature'] as const
export type ReportKind = (typeof kinds)[number]
export type Format = (typeof formats)[number]
const mime = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  feature: 'text/plain; charset=utf-8',
}

const base = ['requirementId', 'version', 'original', 'translation', 'status'] as const
const fields: Record<ReportKind, readonly Label[]> = {
  summary: [...base, 'domain', 'responses', 'conflict', 'tests'],
  srs: [...base, 'domain', 'questionnaire', 'decision', 'rule', 'acceptance'],
  conflicts: [...base, 'answers', 'scenario', 'consequences', 'question', 'decision'],
  agreement: [...base, 'answers', 'decision', 'rule', 'votes'],
  traceability: [...base, 'decisionId', 'rule', 'tests'],
  security: [...base, 'rule', 'findings', 'permissions', 'privacy'],
  acceptance: ['id', 'requirementId', 'version', 'title', 'preconditions', 'steps', 'expected', 'status'],
  tests: [
    'id',
    'requirementId',
    'version',
    'decisionId',
    'title',
    'category',
    'preconditions',
    'steps',
    'data',
    'expected',
    'priority',
    'status',
  ],
}
type RecordRow = Record<string, string>
export type Report = {
  kind: ReportKind
  title: string
  projectId: number
  project: string
  lang: Lang
  generatedAt: string
  details: RecordRow
  columns: RecordRow
  rows: RecordRow[]
}

// The specification prints the author's model, independently of which
// participant chose which alternative. The decision is a separate field.
function specification(domain: CustomModel, lang: Lang, disclosed: boolean) {
  const lines = [
    domain.name,
    label(lang, 'initial') + ' · ' + domain.states[0],
    ...domain.events.map(({ actor, action }, i) => 'e' + i + ' · ' + actor + ' · ' + action),
  ]
  if (disclosed) {
    lines.push(label(lang, 'alternatives'))
    for (const [i, rule] of domain.rules.entries()) {
      lines.push('r' + i + ' · ' + rule.label)
      for (const [start, cells] of rule.cells.entries()) {
        const row = cells.map(
          (end, event) =>
            'e' +
            event +
            ' → ' +
            (end === -1 ? term('Denied', lang) : term('Allowed', lang) + ' · ' + domain.states[end]),
        )
        lines.push([domain.states[start], ...row].join(' | '))
      }
    }
  }
  return lines.join('\n')
}

// Only re-localize tests still identical to the generated template. A human
// edit is authoritative even when it uses a different language from the report.
function localTest(tc: TestCase, templates: ReturnType<typeof generateTests>) {
  if (tc.edited) return tc
  const generated = templates.find(
    (candidate) =>
      candidate.category === tc.category &&
      JSON.stringify(candidate.events) === JSON.stringify(tc.events),
  )
  if (!generated) return tc
  return {
    ...tc,
    title: generated.title,
    preconditions: generated.preconditions,
    steps: generated.steps,
    expected: generated.expected,
  }
}

// The report is projected from an already authorized project. Never serialize
// the input graph, even for JSON. This prevents exposing closed-room answers.
export function projectReport(project: Project, kind: ReportKind, lang: Lang): Report {
  const t = (key: Label) => label(lang, key)
  const columns = Object.fromEntries(fields[kind].map((key) => [key, t(key)]))
  const rows: RecordRow[] = []
  const emit = (values: Partial<Record<Label, string>>) => {
    rows.push(Object.fromEntries(fields[kind].map((key) => [key, values[key] ?? ''])))
  }
  let testCount = 0
  for (const r of project.requirements) {
    const open = r.status !== 'collecting'
    const custom = isCustomModel(r.domain) ? r.domain : null
    const m = model(r.domain, lang)
    const current = open ? r.decisions.filter((d) => d.version === r.version) : []
    const approved = current.find((d) => d.status === 'approved')
    const templates = approved ? generateTests(r.domain, approved.ruleId, lang) : []
    const tests = r.tests
      .filter(
        (tc) =>
          approved && tc.decisionId === approved.id && tc.version === r.version && tc.status !== 'review',
      )
      .map((tc) => localTest(tc, templates))
    testCount += tests.length
    const requirementId = 'REQ-' + r.id,
      version = String(r.version)
    const identity = { requirementId, version }
    if (kind === 'tests' || kind === 'acceptance') {
      for (const tc of tests)
        emit({
          ...identity,
          id: 'TC-' + tc.id,
          decisionId: 'D-' + tc.decisionId,
          category: tc.category,
          title: tc.title,
          preconditions: tc.preconditions,
          steps: tc.steps,
          data: tc.data,
          expected: tc.expected,
          priority: ['High', 'Medium', 'Low'].includes(tc.priority)
            ? t(tc.priority as 'High' | 'Low' | 'Medium')
            : tc.priority,
          status: t(tc.status),
        })
      continue
    }
    if (kind === 'conflicts' && (!open || !r.conflict)) continue

    function translation(answerId: number | null, text: string, from: Lang) {
      if (lang === from) return ''
      const row = r.translations.find((tr) => tr.answerId === answerId && tr.lang === lang)
      if (row) return t(row.source) + ' · ' + row.text
      if (custom) return ''
      const template = templateTranslation(text, from, lang)
      return template ? t('demo') + ' · ' + template : ''
    }
    const basics = {
      ...identity,
      original: r.text,
      translation: translation(null, r.text, r.lang),
      status: t(r.status),
    }
    const reference = (id: string) =>
      custom ? id + ' · ' + m.rules.find((rule) => rule.id === id)!.label : id
    const rule = (id: string) =>
      reference(id) + ' · ' + m.rules.find((rule) => rule.id === id)?.description
    const decision = approved ?? current.find((d) => d.status === 'pending')
    const decisionInfo = decision
      ? {
          decisionId: 'D-' + decision.id,
          decision: [
            'D-' + decision.id,
            t(decision.status),
            decision.name,
            decision.at,
            decision.text,
          ].join(' · '),
          rule: rule(decision.ruleId),
        }
      : {}
    if (kind === 'summary') {
      emit({
        ...basics,
        domain: m.name,
        responses: r.responded + '/' + r.required,
        conflict: open ? t(r.conflict ? 'yes' : 'no') : '',
        tests: String(tests.length),
      })
    } else if (kind === 'traceability') {
      emit({
        ...basics,
        ...decisionInfo,
        tests: tests.map((tc) => 'TC-' + tc.id + ' · ' + t(tc.status)).join('\n'),
      })
    } else if (kind === 'srs') {
      emit({
        ...basics,
        ...decisionInfo,
        domain: custom ? specification(custom, lang, open) : m.name,
        questionnaire: Object.entries(r.structured)
          .map(([k, v]) => k + ' · ' + v)
          .join('\n'),
        acceptance: tests.map((tc) => 'TC-' + tc.id + ' · ' + tc.steps + ' → ' + tc.expected).join('\n'),
      })
    } else if (kind === 'security') {
      const prompts = securityReview(r.text, open && r.conflict, lang)
      if (open && r.analysis?.source === 'openai' && r.analysisLang === lang)
        prompts.push(...r.analysis.security.map((s) => t('openai') + ' · ' + s))
      // Give reviewers concrete outcomes for the same access-sensitive action
      // under each disclosed policy. These checks use only synthetic fixtures.
      const policies = new Set(open ? r.answers.map((a) => a.ruleId) : [])
      if (decision) policies.add(decision.ruleId)
      const checks = [...policies].flatMap((id) =>
        generateTests(r.domain, id, lang).map((tc) => ({ id, ...tc })),
      )
      const evidence = (category: 'permission' | 'privacy') =>
        checks
          .filter((tc) => tc.category === category)
          .map((tc) => reference(tc.id) + ' · ' + tc.steps + ' → ' + tc.expected)
          .join('\n')
      emit({
        ...basics,
        ...decisionInfo,
        findings: prompts.join('\n'),
        permissions: evidence('permission'),
        privacy: custom && open ? t('manualPrivacy') : evidence('privacy'),
      })
    } else {
      const answers = open
        ? r.answers
            .map((a) =>
              [
                [a.name, a.role, t(a.source), reference(a.ruleId), a.uncertain ? t('review') : '']
                  .filter(Boolean)
                  .join(' · '),
                a.text,
                translation(a.id, a.text, a.lang),
              ]
                .filter(Boolean)
                .join('\n'),
            )
            .join('\n')
        : ''
      if (kind === 'agreement') {
        if (!current.length) emit({ ...basics, answers })
        for (const d of current)
          emit({
            ...basics,
            answers,
            decision: ['D-' + d.id, t(d.status), d.name, d.at, d.text].join(' · '),
            rule: rule(d.ruleId),
            votes: d.votes
              .map((v) =>
                [
                  v.name,
                  t(v.action === 'approve' ? 'approved' : v.action === 'reject' ? 'rejected' : 'changes'),
                  v.at,
                  v.reason,
                ].join(' · '),
              )
              .join('\n'),
          })
      } else {
        const path = r.shortest ?? []
        const results = r.answers.length
          ? run(
              r.domain,
              r.answers.map((a) => a.ruleId),
              path,
              lang,
            ).at(-1)?.results
          : []
        emit({
          ...basics,
          ...decisionInfo,
          answers,
          scenario: path.map((id) => m.events.find((e) => e.id === id)?.label).join(' → '),
          consequences: [
            m.consequence,
            ...(results ?? []).map((result, i) =>
              [
                r.answers[i].name,
                term(result.allowed ? 'Allowed' : 'Denied', lang),
                custom ? result.state : '',
                result.reason,
              ]
                .filter(Boolean)
                .join(' · '),
            ),
          ].join('\n'),
          question: m.question,
        })
      }
    }
  }
  const details: RecordRow = {}
  if (kind === 'summary' || kind === 'srs') {
    if (project.description) details[t('scope')] = project.description
    if (project.objectives) details[t('objective')] = project.objectives
    if (project.appType) details[t('applicationType')] = project.appType
    details[t('languages')] = project.languages.map((code) => label(code, 'language')).join(' · ')
    details[t('requirementCount')] = String(project.requirements.length)
    details[t('approved')] = String(project.requirements.filter((r) => r.status === 'approved').length)
    details[t('tests')] = String(testCount)
  }
  return {
    kind,
    title: t(kind),
    projectId: project.id,
    project: project.name,
    lang,
    generatedAt: new Date().toISOString(),
    details,
    columns,
    rows,
  }
}

function csv(data: Report) {
  const cell = (value: string) => {
    const safe = /^\s*[=+\-@＝＋－＠\t\r\n]/u.test(value) ? "'" + value : value
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return Buffer.from(
    '\uFEFF' +
      [data.columns, ...data.rows].map((row) => Object.values(row).map(cell).join(',')).join('\r\n') +
      '\r\n',
  )
}

// Keep Gherkin keywords stable for parsers. Flatten line breaks in all
// user-controlled fields so they cannot introduce extra steps or scenarios.
function feature(data: Report) {
  const line = (value: string) => value.replace(/[\n\r\u2028\u2029]+/g, ' ').trim()
  const text = ['Feature: ' + line(data.project)]
  for (const row of data.rows)
    text.push(
      '',
      '  @' + row.requirementId + ' @' + row.id + ' @v' + row.version,
      '  Scenario: ' + line(row.title),
      '    Given ' + line(row.preconditions),
      '    When ' + line(row.steps),
      '    Then ' + line(row.expected),
    )
  return Buffer.from(text.join('\n') + '\n')
}

export async function renderReport(
  project: Project,
  kind: ReportKind,
  format: Format,
  lang: Lang,
  extraLangs: Lang[] = [],
) {
  const languages = [...new Set([lang, ...extraLangs])]
  if (
    !kinds.includes(kind) ||
    !formats.includes(format) ||
    !languages.every((code) => ['en', 'am', 'om', 'ti'].includes(code)) ||
    (extraLangs.length && format !== 'pdf' && format !== 'docx') ||
    (format === 'feature' && kind !== 'tests' && kind !== 'acceptance')
  )
    throw new Error('invalidReport')
  const reports = languages.map((code) => projectReport(project, kind, code))
  const data = reports[0]
  let file: Buffer
  switch (format) {
    case 'json':
      file = Buffer.from(JSON.stringify(data, null, 2))
      break
    case 'csv':
      file = csv(data)
      break
    case 'feature':
      file = feature(data)
      break
    case 'pdf':
      file = await (await import('./pdf')).pdf(reports)
      break
    case 'docx':
      file = await (await import('./office')).docx(reports)
      break
    case 'xlsx':
      file = await (await import('./office')).xlsx(data)
      break
  }
  return {
    file,
    mime: mime[format],
    filename: ['tegebaban', project.id, kind, ...languages].join('-') + '.' + format,
  }
}
