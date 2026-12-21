import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { createApp } from '../apps/api/app'
import { Store } from '../apps/api/store'
import type { Inputs, State } from '../packages/shared/api'
import { model } from '../packages/simulation-engine/index'
import { checkTicket } from '../packages/simulation-engine/ticketCheck'
import { mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

type Agent = ReturnType<typeof request.agent>
let db: Store, alice: Agent, bob: Agent, eve: Agent
function post<K extends keyof Inputs>(agent: Agent, route: K, b: Inputs[K], status = 200) {
  return agent
    .post('/api/' + route)
    .send(b)
    .expect(status)
}
const state = async (agent: Agent): Promise<State> => (await agent.get('/api/state').expect(200)).body
const current = async (agent: Agent) => (await state(agent)).projects[0].requirements[0]
const original = model('ticket').requirement
const credentials = {
  email: 'alice@example.org',
  password: 'a-strong-example',
  lang: 'am',
  name: 'Alice',
} as const

beforeEach(() => {
  vi.stubEnv('OPENAI_ENABLED', 'false')
  db = new Store()
  const app = createApp(db)
  alice = request.agent(app)
  bob = request.agent(app)
  eve = request.agent(app)
})
afterEach(() => {
  db.db.close()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('account and storage boundaries', () => {
  it('stores a password hash and opaque session, enforces JSON origins and revokes on logout', async () => {
    await post(alice, 'projects', { name: 'Private', languages: ['en'] }, 401)
    await post(alice, 'signup', { ...credentials, password: 'short' }, 400)
    const res = await post(alice, 'signup', credentials)
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(db.one<{ passwordHash: string }>('SELECT passwordHash FROM users')!.passwordHash).toMatch(
      /^\$2b\$/,
    )
    expect(cookie).not.toContain(db.one<{ digest: string }>('SELECT digest FROM sessions')!.digest)
    expect((await state(alice)).user).toMatchObject({ email: credentials.email, lang: 'am' })
    await alice
      .post('/api/profile')
      .set('Origin', 'https://different.example')
      .send({ name: 'Other' })
      .expect(403)
    await alice.post('/api/profile').type('form').send({ name: 'Other' }).expect(400)
    await post(alice, 'logout', {})
    expect((await state(alice)).user).toBeNull()
    expect(db.one('SELECT 1 FROM sessions')).toBeUndefined()
    await post(alice, 'signin', { email: credentials.email, password: 'different' }, 401)
    await post(alice, 'signin', { email: 'missing@example.org', password: 'different' }, 401)
    await post(alice, 'signin', credentials)
    expect((await state(alice)).user?.name).toEqual('Alice')
  })
  it('survives a database reopen and idempotent migration', async () => {
    const dir = mkdtempSync(resolve('tests', 'tegebaban-test-'))
    const file = resolve(dir, 'test.sqlite')
    try {
      const first = new Store(file)
      const guest = request.agent(createApp(first))
      let cookie = ''
      try {
        cookie = String((await post(guest, 'demo', { lang: 'am' })).headers['set-cookie']).split(';')[0]
      } finally {
        first.db.close()
      }
      const second = new Store(file)
      try {
        const result = await request(createApp(second))
          .get('/api/state')
          .set('Cookie', cookie)
          .expect(200)
        expect(result.body.projects[0].requirements[0].text).toBe(model('ticket', 'am').requirement)
        expect(second.all('PRAGMA foreign_key_check')).toEqual([])
      } finally {
        second.db.close()
      }
    } finally {
      // mkdtempSync created only this test directory. Never recurse into a user path.
      for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
      const { rmdirSync } = await import('node:fs')
      rmdirSync(dir)
    }
  })
})

describe('collaborative review', () => {
  it('keeps all provider calls offline inside invited demo projects', async () => {
    await post(alice, 'demo', { lang: 'en' })
    await post(bob, 'signup', { ...credentials, name: "Bob O'Connell" })
    const projectId = (await state(alice)).projects[0].id
    const { token } = (await post(alice, 'invite', { projectId, role: 'manager' })).body
    await post(bob, 'join', { token })
    vi.stubEnv('OPENAI_ENABLED', 'true')
    vi.stubEnv('OPENAI_API_KEY', 'test-only')
    const forbiddenNetwork = vi.fn(() => {
      throw Error('Demo must be offline')
    })
    vi.stubGlobal('fetch', forbiddenNetwork)
    const joined = await state(bob)
    expect(joined.aiEnabled).toBe(true)
    expect(joined.projects[0].demo).toBe(true)
    const ticket = joined.projects[0].requirements[0]
    await post(bob, 'analyze', { requirementId: ticket.id, lang: 'am' })
    expect((await current(bob)).analysis?.source).toBe('demo')
    const b = {
      text: "Bob's single use ticket",
      lang: 'en',
      mode: 'team',
      projectId,
      domain: 'ticket',
    } as const
    const requirementId = (await post(bob, 'requirements', b)).body.id
    await post(bob, 'translate', { requirementId, lang: 'am' }, 422)
    await post(bob, 'revise', { ...b, requirementId, text: original })
    await post(bob, 'translate', { requirementId, lang: 'am' })
    expect((await state(bob)).projects[0].requirements.at(-1)?.translations[0].source).toBe('demo')
    expect(forbiddenNetwork).not.toHaveBeenCalled()
  })
  it('isolates projects, enforces single-use invitations and withholds all answers until complete', async () => {
    await post(alice, 'signup', credentials)
    await post(bob, 'signup', { ...credentials, name: 'Bob', email: 'bob@example.org' })
    await post(eve, 'demo', { lang: 'ti' })
    const projectId = (await post(alice, 'projects', { name: 'Campus', languages: ['am', 'en'] })).body.id
    const { token } = (await post(alice, 'invite', { projectId, role: 'developer' })).body
    expect(db.one<{ digest: string }>('SELECT digest FROM invitations')!.digest).not.toEqual(token)
    await post(eve, 'join', { token }, 403)
    await post(bob, 'join', { token })
    await post(eve, 'join', { token }, 410)
    await post(bob, 'invite', { projectId, role: 'qa' }, 403)
    const body = { projectId, domain: 'ticket', text: original, mode: 'team', lang: 'en' } as const
    await post(eve, 'requirements', body, 404)
    const requirementId = (await post(alice, 'requirements', body)).body.id
    const target = { requirementId, version: 1 }
    const report = { projectId, requirementId, lang: 'en', kind: 'conflicts', format: 'json' } as const
    await post(eve, 'report', report, 404)
    await post(eve, 'interpret', { ...target, text: 'Outsider', lang: 'en', ruleId: 'owner' }, 404)
    expect((await state(eve)).projects.some((p) => p.id === projectId)).toBe(false)
    const answer = { ...target, text: 'confidential example', lang: 'en', ruleId: 'owner' } as const
    await post(alice, 'interpret', answer)
    await post(alice, 'interpret', answer, 409)
    await post(alice, 'reveal', target, 409)
    expect((await current(bob)).answers).toEqual([])
    expect((await current(alice)).answers).toEqual([])
    expect(JSON.stringify(await state(bob))).not.toContain(answer.text)
    expect((await post(bob, 'report', report)).text).not.toContain(answer.text)
    await post(bob, 'analyze', { ...target, lang: 'en' }, 409)
    const answerId = db.one<{ id: number }>('SELECT id FROM interpretations WHERE userId IS NOT NULL')!.id
    await post(bob, 'translate', { ...target, answerId, lang: 'am' }, 409)
    await post(bob, 'interpret', { ...answer, text: 'Single admission', ruleId: 'single', role: 'admin' })
    await post(bob, 'reveal', target, 403)
    await post(alice, 'reveal', target)
    const result = await current(bob)
    expect(result.answers.map((a) => a.role)).toEqual(['admin', 'developer', 'ai'])
    expect(result.answers.map((a) => a.ruleId)).toEqual(['owner', 'single', 'holder'])
    expect(result.shortest).toEqual(['friend'])
    await post(alice, 'translate', { ...target, lang: 'am' })
    expect((await current(bob)).translations[0].text).toBe(model('ticket', 'am').requirement)
    await post(bob, 'translate', { ...target, lang: 'am', text: 'Reviewer edit' }, 403)
    await post(alice, 'translate', { ...target, lang: 'am', text: 'Reviewer edit' })
    await post(bob, 'analyze', { ...target, lang: 'om' })
    expect((await current(alice)).analysis?.source).toBe('demo')
    await post(bob, 'comment', { ...target, text: 'Clarify re-entry.' })
    const decisionId = (await post(bob, 'propose', { ...target, text: 'Owner only', ruleId: 'owner' }))
      .body.id
    const vote = { ...target, decisionId, action: 'approve', reason: 'Stakeholder sign-off' } as const
    await post(bob, 'vote', vote, 403)
    await post(alice, 'vote', vote)
    await post(alice, 'vote', vote, 409)
    const approved = await current(alice)
    expect(approved.decisions[0].votes[0]).toMatchObject({ name: 'Alice', reason: vote.reason })
    expect(approved.tests.length).toBeGreaterThan(3)
    for (const test of approved.tests) {
      expect(checkTicket(approved.decisions[0].ruleId, test.events)).toBe(test.allowed)
    }
    expect(approved.comments[0].text).toBe('Clarify re-entry.')
    expect(approved.translations[0].source).toBe('reviewed')
    const edit = { id: approved.tests[0].id, status: 'reviewed', title: 'Reviewed case' } as const
    await post(bob, 'test', edit, 403)
    await post(eve, 'test', edit, 404)
    await post(alice, 'test', edit)
    expect((await current(alice)).tests[0]).toMatchObject(edit)
    await post(bob, 'revise', { ...body, ...target }, 403)
    await post(alice, 'revise', { ...body, ...target, text: 'Single use.' })
    const revised = await current(bob)
    expect(revised.status).toBe('collecting')
    expect(revised.decisions[0].status).toBe('review')
    expect(revised.tests.every((t) => t.status === 'review')).toBe(true)
    expect(revised.versions[1].text).toBe(original)
    await post(alice, 'interpret', answer, 409)
    await post(alice, 'test', edit, 409)
    expect((await state(bob)).notifications.some((n) => !n.read)).toBe(true)
    await post(bob, 'notify', {})
    expect((await state(bob)).notifications.every((n) => n.read)).toBe(true)
  })
  it('keeps pass-phone submissions sealed and asks a person to confirm uncertain mappings', async () => {
    await post(alice, 'demo', { lang: 'am' })
    const projectId = (await post(alice, 'projects', { name: 'Phone', languages: ['om'] })).body.id
    const requirementId = (
      await post(alice, 'requirements', {
        projectId,
        lang: 'en',
        mode: 'phone',
        domain: 'ticket',
        text: 'Can we share?',
      })
    ).body.id
    const target = { requirementId }
    const answer = {
      ...target,
      text: model('ticket', 'am').rules[0].description,
      ruleId: 'owner',
      lang: 'am',
      name: 'A',
      role: 'client',
    } as const
    await post(alice, 'interpret', answer)
    expect(await current(alice)).toMatchObject({ responded: 1, required: 2, answers: [] })
    await post(alice, 'interpret', {
      ...answer,
      text: model('ticket', 'ti').rules[0].description,
      name: 'B',
      role: 'developer',
      lang: 'ti',
    })
    await post(alice, 'interpret', answer, 409)
    expect((await current(alice)).answers).toEqual([])
    await post(alice, 'reveal', target)
    const ai = (await current(alice)).answers[2]
    expect(ai.uncertain).toBe(true)
    const proposal = { ...target, text: 'Require identity', ruleId: 'owner' }
    await post(alice, 'propose', proposal, 409)
    await post(alice, 'confirm', { ...target, answerId: ai.id, ruleId: 'owner' })
    expect(await current(alice)).toMatchObject({ conflict: false, shortest: null })
    for (const action of ['reject', 'changes', 'approve'] as const) {
      const decisionId = (await post(alice, 'propose', proposal)).body.id
      await post(alice, 'vote', { ...target, decisionId, action, reason: 'Recorded vote' })
    }
    expect((await current(alice)).decisions.map((d) => d.status)).toEqual([
      'approved',
      'changes',
      'rejected',
    ])
  })
  it('persists simulations across language switches and downloads test reports', async () => {
    await post(alice, 'demo', { lang: 'en' })
    const state1 = await state(alice)
    const p = state1.projects[0],
      ticket = p.requirements[0],
      file = p.requirements.at(-1)!
    expect(p.requirements.map((r) => r.domain)).toEqual([
      'ticket',
      'appointment',
      'seat',
      'order',
      'course',
      'file',
    ])
    const sim = {
      requirementId: ticket.id,
      rules: ['owner', 'single', 'holder'],
      events: ['enter', 'leave', 'friend'],
    }
    await post(alice, 'simulate', { ...sim, events: ['other'] }, 400)
    await post(alice, 'simulate', sim)
    for (const lang of ['am', 'en', 'om', 'ti'] as const) {
      await post(alice, 'profile', { lang })
      const r = await current(alice)
      expect(r.lastRun?.events).toEqual(sim.events)
      expect(r.text).toEqual(original)
      const report = { projectId: p.id, requirementId: file.id, kind: 'tests', format: 'json', lang }
      const download = await post(alice, 'report', report)
      expect(download.headers['content-disposition']).toContain('attachment')
      expect(download.body.rows[0].id).toEqual('TC-' + file.tests[0].id)
    }
    for (const format of ['csv', 'feature', 'xlsx', 'docx', 'pdf']) {
      const multilang = format === 'pdf' || format === 'docx'
      const result = await post(alice, 'report', {
        projectId: p.id,
        requirementId: file.id,
        kind: 'tests',
        format,
        lang: 'ti',
        extraLangs: multilang ? ['en', 'am', 'om', 'ti'] : undefined,
      })
      expect(result.headers['content-disposition']).toContain('.' + format)
      expect(Number(result.headers['content-length'])).toBeGreaterThan(200)
    }
    await post(
      alice,
      'report',
      { projectId: p.id, kind: 'tests', format: 'csv', lang: 'en', extraLangs: ['am'] },
      400,
    )
  })
})
