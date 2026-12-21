import { mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import request from 'supertest'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp } from '../apps/api/app'
import { Store } from '../apps/api/store'
import type { State } from '../packages/shared/api'
import type { CustomModel } from '../packages/simulation-engine/index'

const domain: CustomModel = {
  kind: 'custom',
  name: 'Equipment pickup',
  states: ['Reserved', 'Collected'],
  events: [{ actor: 'Student', action: 'Collect' }],
  rules: [
    { label: 'Self service', cells: [[1], [-1]] },
    { label: 'Staff authorization', cells: [[-1], [-1]] },
  ],
}
const submission = { lang: 'en', mode: 'team', text: 'Students can collect reserved equipment.' }
type Agent = ReturnType<typeof request.agent>
const post = (agent: Agent, path: string, body: object, status = 200) =>
  agent
    .post('/api/' + path)
    .send(body)
    .expect(status)
const state = async (agent: Agent): Promise<State> => (await agent.get('/api/state').expect(200)).body
let db: Store, alice: Agent, bob: Agent, projectId: number

beforeEach(async () => {
  vi.stubEnv('OPENAI_ENABLED', 'false')
  db = new Store()
  const app = createApp(db)
  alice = request.agent(app)
  bob = request.agent(app)
  await post(alice, 'demo', { lang: 'en' })
  projectId = (await post(alice, 'projects', { name: 'Workshop', languages: ['en', 'am'] })).body.id
})
afterEach(() => {
  db.db.close()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('validates models, requires explicit confirmation and keeps domain families separate', async () => {
  const b = { ...submission, projectId, domain }
  await post(alice, 'requirements', b, 400)
  await post(alice, 'requirements', { ...b, confirmedModel: false }, 400)
  for (const invalid of [
    'custom',
    { ...domain, states: [] },
    { ...domain, rules: [{ label: 'Invalid', cells: [[2], [-1]] }, domain.rules[1]] },
    { ...domain, events: [{ actor: 'Student', action: '' }] },
    { ...domain, rules: [{ label: 'Incomplete', cells: [[1]] }, domain.rules[1]] },
  ]) {
    await post(alice, 'requirements', { ...b, domain: invalid, confirmedModel: true }, 400)
  }
  expect((await state(alice)).projects[0].requirements).toEqual([])
  const preset = await post(alice, 'requirements', { ...b, domain: 'ticket' })
  const change = { ...submission, requirementId: preset.body.id, version: 1 }
  await post(alice, 'revise', { ...change, domain, confirmedModel: true }, 400)
  await post(alice, 'revise', change)
  expect((await state(alice)).projects[0].requirements[0].versions.map((v) => v.domain)).toEqual([
    'ticket',
    'ticket',
  ])
})

it('seals answers, simulates confirmed tables and retains earlier definitions when indices are reused', async () => {
  await post(bob, 'demo', { lang: 'am' })
  const { id: requirementId } = (
    await post(alice, 'requirements', {
      ...submission,
      projectId,
      domain,
      confirmedModel: true,
    })
  ).body
  const target = { requirementId, version: 1 }
  const answer = { ...target, text: 'private stakeholder answer', ruleId: 'r0', lang: 'en' }
  const current = async (agent: Agent) =>
    (await state(agent)).projects.find((p) => p.id === projectId)!.requirements[0]
  await post(bob, 'interpret', answer, 404)
  const { token } = (await post(alice, 'invite', { projectId, role: 'developer' })).body
  await post(bob, 'join', { token })
  await post(alice, 'interpret', { ...answer, ruleId: 'owner' }, 400)
  await post(alice, 'interpret', answer)
  await post(alice, 'reveal', target, 409)
  expect(await current(bob)).toMatchObject({ domain, answers: [], responded: 1, required: 2 })
  expect(JSON.stringify(await state(bob))).not.toContain(answer.text)
  await post(bob, 'analyze', { ...target, lang: 'en' }, 409)
  const report = { projectId, requirementId, kind: 'conflicts', format: 'json', lang: 'en' }
  expect((await post(bob, 'report', report)).text).not.toContain(answer.text)
  await post(bob, 'interpret', { ...answer, text: 'Staff must check', ruleId: 'r1' })
  await post(alice, 'reveal', target)
  const revealed = await current(alice)
  expect(revealed.shortest).toEqual(['e0'])
  expect(revealed.answers.map((a) => a.role)).toEqual(['admin', 'developer', 'ai'])
  const proposal = { ...target, ruleId: 'r0', text: 'Allow self-service collection.' }
  await post(alice, 'propose', proposal, 409)
  const confirmation = { ...target, answerId: revealed.answers[2].id, ruleId: 'r0' }
  await post(bob, 'confirm', confirmation, 403)
  await post(alice, 'confirm', confirmation)
  await post(bob, 'simulate', { ...target, rules: ['r0', 'r1'], events: ['enter'] }, 400)
  await post(alice, 'simulate', { ...target, rules: ['r0', 'r1'], events: ['e0'] })
  expect((await current(alice)).lastRun?.events).toEqual(['e0'])
  expect((await current(bob)).lastRun).toBeNull()
  await post(bob, 'analyze', { ...target, lang: 'en' })
  expect((await current(alice)).analysis?.source).toBe('demo')
  const { id: decisionId } = (await post(bob, 'propose', proposal)).body
  await post(alice, 'vote', {
    ...target,
    decisionId,
    action: 'approve',
    reason: 'Equipment is preassigned.',
  })
  const approved = await current(alice)
  expect(approved.tests.some((t) => t.allowed && t.events.join() === 'e0')).toBe(true)

  const nextModel = { ...domain, name: 'Revised pickup', rules: [...domain.rules].reverse() }
  const update = { ...target, ...submission, text: 'Ask staff before collection.' }
  await post(alice, 'revise', { ...update, domain: 'ticket', confirmedModel: true }, 400)
  await post(alice, 'revise', { ...update, confirmedModel: true }, 400)
  await post(alice, 'revise', { ...update, domain: nextModel }, 400)
  const revise = { ...update, domain: nextModel, confirmedModel: true }
  await post(bob, 'revise', revise, 403)
  await post(alice, 'revise', revise)
  const revised = await current(bob)
  expect(revised).toMatchObject({
    version: 2,
    domain: nextModel,
    status: 'collecting',
    answers: [],
    lastRun: null,
    shortest: null,
    analysis: null,
  })
  expect(revised.versions.map((v) => v.domain)).toEqual([nextModel, domain])
  expect(revised.decisions[0]).toMatchObject({ version: 1, status: 'review' })
  expect(revised.tests.every((t) => t.version === 1 && t.status === 'review')).toBe(true)
  await post(alice, 'interpret', answer, 409)
  await post(alice, 'interpret', { ...answer, version: undefined }, 409)
  await post(alice, 'interpret', { ...answer, version: 2 })
  expect(db.all('PRAGMA foreign_key_check')).toEqual([])
})

it('keeps a custom model local even when a paid provider is configured', async () => {
  const network = vi.fn(() => {
    throw Error('External calls disabled in this test')
  })
  vi.stubGlobal('fetch', network)
  vi.stubEnv('OPENAI_ENABLED', 'true')
  vi.stubEnv('OPENAI_API_KEY', 'test-only')
  await post(bob, 'signup', {
    name: 'Bob',
    lang: 'en',
    email: 'bob@example.org',
    password: 'test-only-password',
  })
  const project = await post(bob, 'projects', { name: 'Local', languages: ['en'] })
  const created = await post(bob, 'requirements', {
    ...submission,
    domain,
    projectId: project.body.id,
    confirmedModel: true,
  })
  const target = { requirementId: created.body.id, version: 1 }
  await post(bob, 'translate', { ...target, lang: 'ti' }, 422)
  await post(bob, 'interpret', { ...target, text: 'Allow pickup.', ruleId: 'r0', lang: 'en' })
  await post(bob, 'reveal', target)
  await post(bob, 'analyze', { ...target, lang: 'en' })
  expect(network).not.toHaveBeenCalled()
})

it('upgrades a version-one database without changing existing preset requirements', () => {
  const dir = mkdtempSync(resolve('tests', 'tegebaban-migration-'))
  const path = resolve(dir, 'upgrade.sqlite')
  try {
    const legacy = new DatabaseSync(path)
    try {
      legacy.exec(readFileSync(new URL('../database/001.sql', import.meta.url), 'utf8'))
      legacy.exec(`
        INSERT INTO users(id,name,email,lang,demo,createdAt) VALUES(1,'A','a@demo.invalid','en',1,'2026-01-01');
        INSERT INTO workspaces VALUES(1,1);
        INSERT INTO workspace_members VALUES(1,1);
        INSERT INTO projects VALUES(1,1,'Original','','','Web',1);
        INSERT INTO project_members VALUES(1,1,'admin');
        INSERT INTO requirements VALUES(1,1,'ticket',1,'collecting');
        INSERT INTO requirement_versions VALUES(1,1,'Original text','en','{}',1,'2026-01-01','team');
      `)
    } finally {
      legacy.close()
    }
    const upgraded = new Store(path)
    try {
      expect(upgraded.one('PRAGMA user_version')).toMatchObject({ user_version: 2 })
      expect(upgraded.target(1, 1)).toMatchObject({ domain: 'ticket', text: 'Original text' })
      expect(upgraded.project(1, 1).requirements[0].versions[0].domain).toBe('ticket')
      expect(upgraded.all('PRAGMA foreign_key_check')).toEqual([])
    } finally {
      upgraded.db.close()
    }
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true })
    rmdirSync(dir)
  }
})
