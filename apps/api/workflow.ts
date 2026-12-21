import { randomUUID } from 'node:crypto'
import {
  describeRule,
  domains,
  generateTests,
  isCustomModel,
  model,
  run,
  shortest,
  type Lang,
} from '../../packages/simulation-engine/index'
import type { Answer, Inputs, Role, User } from '../../packages/shared/api'
import { Store, requireThat, now, type Target, type NewRequirement } from './store'

type Interpretation = Pick<
  Answer,
  'name' | 'role' | 'lang' | 'text' | 'source' | 'uncertain' | 'userId' | 'ruleId'
>

export function validateRule(r: Target, ruleId: string) {
  requireThat(model(r.domain).rules.some((rule) => rule.id === ruleId))
}

export class Workflow {
  constructor(readonly store: Store) {}
  user(name: string, email: string, lang: Lang, hash: string | null, synthetic = false): User {
    const s = this.store
    requireThat(!s.one('SELECT id FROM users WHERE email=?', email), 'duplicate', 409)
    const id = s.run(
      'INSERT INTO users(name,email,lang,passwordHash,demo,synthetic,createdAt) VALUES(?,?,?,?,?,?,?)',
      name,
      email,
      lang,
      hash,
      +(hash === null),
      +synthetic,
      now(),
    )
    if (!synthetic) {
      const workspace = s.run('INSERT INTO workspaces(ownerId) VALUES(?)', id)
      s.run('INSERT INTO workspace_members VALUES(?,?)', workspace, id)
    }
    return { id, name, email, lang, demo: !hash }
  }
  project(user: User, b: Inputs['projects']) {
    const s = this.store
    const ws = s.one<{ id: number }>('SELECT id FROM workspaces WHERE ownerId=?', user.id)!.id
    const id = s.run(
      `INSERT INTO projects(workspaceId,name,description,objectives,appType,ownerId) VALUES(?,?,?,?,?,?)`,
      ws,
      b.name,
      b.description ?? '',
      b.objectives ?? '',
      b.appType ?? '',
      user.id,
    )
    for (const language of new Set(b.languages))
      s.run('INSERT INTO project_languages VALUES(?,?)', id, language)
    s.run("INSERT INTO project_members VALUES(?,?,'admin')", id, user.id)
    s.log(id, user.id, 'projects')
    return id
  }
  requirement(
    user: User,
    b: NewRequirement,
    ai: Pick<Interpretation, 'source' | 'ruleId' | 'text' | 'uncertain'>,
    old?: Target,
  ) {
    const s = this.store
    const family = typeof b.domain === 'string' ? b.domain : 'custom'
    if (family === 'custom') requireThat(b.confirmedModel === true && isCustomModel(b.domain))
    if (old)
      requireThat(
        old.projectId === b.projectId &&
          family === (typeof old.domain === 'string' ? old.domain : 'custom'),
      )
    const id =
      old?.id ??
      s.run(
        "INSERT INTO requirements(projectId,domain,status) VALUES(?,?,'collecting')",
        b.projectId,
        family,
      )
    const version = (old?.version ?? 0) + 1
    if (old) {
      s.target(user.id, id, old.version)
      s.run(
        "UPDATE decisions SET status='review' WHERE requirementId=? AND status IN ('approved','pending')",
        id,
      )
      s.run(
        "UPDATE test_cases SET status='review' WHERE decisionId IN (SELECT id FROM decisions WHERE requirementId=?)",
        id,
      )
      s.run("UPDATE requirements SET status='collecting',version=? WHERE id=?", version, id)
    }
    s.run(
      `INSERT INTO requirement_versions(requirementId,version,text,lang,structured,authorId,at,mode,customModel)
       VALUES(?,?,?,?,?,?,?,?,?)`,
      id,
      version,
      b.text,
      b.lang,
      JSON.stringify(b.structured ?? {}),
      user.id,
      now(),
      b.mode,
      family === 'custom' ? JSON.stringify(b.domain) : null,
    )
    const r = s.target(user.id, id)
    // AI receives only the original, before the version becomes available to humans.
    this.answer(r, { ...ai, userId: null, name: 'AI Agent', role: 'ai', lang: b.lang })
    s.log(b.projectId, user.id, old ? 'revise' : 'requirements', id)
    return r
  }
  answer(r: Target, a: Interpretation) {
    validateRule(r, a.ruleId)
    const id = this.store.run(
      `INSERT INTO interpretations(requirementId,version,userId,name,role,text,lang,at,source)
     VALUES(?,?,?,?,?,?,?,?,?)`,
      r.id,
      r.version,
      a.userId,
      a.name,
      a.role,
      a.text,
      a.lang,
      now(),
      a.source,
    )
    this.store.run(
      'INSERT INTO business_rules VALUES(?,?,?,?,NULL)',
      id,
      a.ruleId,
      JSON.stringify(describeRule(r.domain, a.ruleId)),
      +a.uncertain,
    )
  }
  interpret(r: Target, user: User, b: Inputs['interpret']) {
    const s = this.store
    requireThat(r.status === 'collecting', 'closed', 409)
    const { responded, required, mine } = s.progress(r, user.id)
    const phone = r.mode === 'phone'
    if (phone) {
      requireThat(r.authorId === user.id, 'forbidden', 403)
      requireThat(b.name && b.role && b.role !== 'ai')
    }
    requireThat(!mine && responded < required, 'submitted', 409)
    this.answer(r, {
      userId: phone ? null : user.id,
      name: phone ? b.name! : user.name,
      role: phone ? b.role! : r.role,
      text: b.text,
      lang: b.lang,
      ruleId: b.ruleId,
      source: 'human',
      uncertain: false,
    })
    s.log(r.projectId, user.id, 'interpret', r.id)
  }
  confirm(user: User, r: Target, answerId: number, ruleId: string) {
    const s = this.store
    s.run(
      'UPDATE business_rules SET uncertain=0,ruleId=?,representation=?,confirmedBy=? WHERE answerId=?',
      ruleId,
      JSON.stringify(describeRule(r.domain, ruleId)),
      user.id,
      answerId,
    )
    s.run(
      'DELETE FROM clarification_questions WHERE analysisId IN (SELECT id FROM analyses WHERE requirementId=? AND version=?)',
      r.id,
      r.version,
    )
    s.run('DELETE FROM analyses WHERE requirementId=? AND version=?', r.id, r.version)
    this.compare(r)
  }
  compare(r: Target) {
    const s = this.store
    const path = shortest(
      r.domain,
      s.answers(r).map((a) => a.ruleId),
    )
    s.run('DELETE FROM conflicts WHERE requirementId=? AND version=?', r.id, r.version)
    if (path) s.run('INSERT INTO conflicts VALUES(?,?,?)', r.id, r.version, JSON.stringify(path))
  }
  reveal(r: Target, user: User) {
    const s = this.store
    requireThat(r.status === 'collecting', 'closed', 409)
    if (r.authorId !== user.id) {
      requireThat(r.mode !== 'phone', 'forbidden', 403)
      s.permit(r.role, 'manage')
    }
    const progress = s.progress(r, user.id)
    requireThat(progress.responded >= progress.required, 'incomplete', 409)
    this.compare(r)
    s.run("UPDATE requirements SET status='revealed' WHERE id=?", r.id)
    s.log(r.projectId, user.id, 'reveal', r.id)
  }
  propose(r: Target, user: User, text: string, ruleId: string) {
    const s = this.store
    requireThat(r.status === 'revealed', 'closed', 409)
    validateRule(r, ruleId)
    requireThat(!s.answers(r).some((a) => a.uncertain), 'uncertain', 409)
    const id = s.run(
      "INSERT INTO decisions(requirementId,version,ruleId,text,userId,at,status) VALUES(?,?,?,?,?,?,'pending')",
      r.id,
      r.version,
      ruleId,
      text,
      user.id,
      now(),
    )
    s.run("UPDATE requirements SET status='pending' WHERE id=?", r.id)
    s.log(r.projectId, user.id, 'propose', r.id)
    return id
  }
  vote(r: Target, user: User, b: Inputs['vote']) {
    const s = this.store
    s.permit(r.role, 'decide')
    const d = s.one<{ ruleId: string }>(
      "SELECT ruleId FROM decisions WHERE id=? AND requirementId=? AND version=? AND status='pending'",
      b.decisionId,
      r.id,
      r.version,
    )
    requireThat(d && r.status === 'pending', 'closed', 409)
    const approve = b.action === 'approve'
    s.run(
      'INSERT INTO approvals(decisionId,userId,action,reason,at) VALUES(?,?,?,?,?)',
      b.decisionId,
      user.id,
      b.action,
      b.reason,
      now(),
    )
    s.run(
      'UPDATE decisions SET status=? WHERE id=?',
      approve ? 'approved' : b.action === 'reject' ? 'rejected' : 'changes',
      b.decisionId,
    )
    s.run('UPDATE requirements SET status=? WHERE id=?', approve ? 'approved' : 'revealed', r.id)
    if (approve) {
      for (const t of generateTests(r.domain, d.ruleId, user.lang)) {
        s.run(
          `INSERT INTO test_cases(decisionId,title,category,preconditions,events,steps,data,expected,priority,allowed,status)
         VALUES(?,?,?,?,?,?,?,?,?,?,'draft')`,
          b.decisionId,
          t.title,
          t.category,
          t.preconditions,
          JSON.stringify(t.events),
          t.steps,
          t.data,
          t.expected,
          t.priority,
          +t.allowed,
        )
      }
    }
    s.log(r.projectId, user.id, 'vote', r.id)
  }
  test(user: User, b: Inputs['test']) {
    const s = this.store
    const item = s.one<{ requirementId: number; version: number; status: string }>(
      `SELECT d.requirementId,d.version,d.status FROM test_cases t
      JOIN decisions d ON d.id=t.decisionId WHERE t.id=?`,
      b.id,
    )
    requireThat(item, 'notFound', 404)
    const r = s.target(user.id, item.requirementId, item.version)
    s.permit(r.role, 'editTests')
    requireThat(item.status === 'approved' && r.status === 'approved', 'stale', 409)
    const fields = ['title', 'preconditions', 'steps', 'data', 'expected', 'priority'] as const
    for (const key of fields) {
      // Identifiers come solely from the server allowlist.
      if (b[key] !== undefined)
        s.run(
          `UPDATE test_cases SET ${key}=?,edited=1,status='draft' WHERE id=? AND ${key}!=?`,
          b[key]!,
          b.id,
          b[key]!,
        )
    }
    if (b.status !== undefined) s.run('UPDATE test_cases SET status=? WHERE id=?', b.status, b.id)
    s.log(r.projectId, user.id, 'test', r.id)
  }
  simulate(r: Target, user: User, b: Inputs['simulate']) {
    const s = this.store
    const events = model(r.domain).events
    b.rules.forEach((rule) => validateRule(r, rule))
    requireThat(b.events.every((e) => events.some((a) => a.id === e)))
    const steps = run(r.domain, b.rules, b.events, user.lang)
    const runId = s.run(
      'INSERT INTO simulation_runs(requirementId,version,userId,rules,at) VALUES(?,?,?,?,?)',
      r.id,
      r.version,
      user.id,
      JSON.stringify(b.rules),
      now(),
    )
    steps.forEach((step, i) =>
      s.run(
        'INSERT INTO simulation_events VALUES(?,?,?,?)',
        runId,
        i,
        step.event,
        JSON.stringify(step.results),
      ),
    )
    s.log(r.projectId, user.id, 'simulate', r.id)
  }
  seed(lang: Lang, fixture = false) {
    const s = this.store
    const user = this.user(
      'Kidist Zewdu',
      (fixture ? 'fixture' : randomUUID()) + '@demo.invalid',
      lang,
      null,
    )
    const languages: Lang[] = ['en', 'am', 'om', 'ti']
    const projectId = this.project(user, {
      name: 'Campus Festival',
      description: 'Festival admission, booking and student services.',
      objectives: 'Agree on access rules before opening ticket sales.',
      appType: 'Web',
      languages,
    })
    const personas: [string, Role][] = [
      ['Hana Tesfaye', 'client'],
      ['Dawit Bekele', 'developer'],
      ['AI Agent', 'ai'],
    ]
    const people = personas.map(([name, role]) => {
      const person = this.user(name, randomUUID() + '@demo.invalid', lang, null, true)
      s.run(
        'INSERT INTO workspace_members SELECT workspaceId,? FROM projects WHERE id=?',
        person.id,
        projectId,
      )
      s.run('INSERT INTO project_members VALUES(?,?,?)', projectId, person.id, role)
      return person
    })
    for (const domain of domains) {
      const m = model(domain, lang),
        ai = m.rules[2]
      const r = this.requirement(
        user,
        { domain, projectId, text: m.requirement, lang, mode: 'team' },
        { source: 'demo', ruleId: ai.id, text: ai.description, uncertain: false },
      )
      people.slice(0, 2).forEach((person, i) => {
        this.answer(r, {
          userId: person.id,
          name: person.name,
          role: personas[i][1],
          lang,
          source: 'demo',
          uncertain: false,
          text: m.rules[i].description,
          ruleId: m.rules[i].id,
        })
        s.log(projectId, person.id, 'interpret', r.id)
      })
      this.reveal(r, user)
      for (const to of languages.filter((x) => x !== lang)) {
        const target = model(domain, to)
        s.run(
          "INSERT INTO translations(requirementId,version,lang,text,source) VALUES(?,1,?,?,'demo')",
          r.id,
          to,
          target.requirement,
        )
        for (const a of s.answers(r))
          s.run(
            "INSERT INTO translations(requirementId,version,lang,text,source,answerId) VALUES(?,1,?,?,'demo',?)",
            r.id,
            to,
            target.rules.find((rule) => rule.id === a.ruleId)!.description,
            a.id,
          )
      }
      if (domain === 'file') {
        const rule = m.rules[0]
        const decisionId = this.propose(s.target(user.id, r.id), people[0], rule.description, rule.id)
        this.vote(s.target(user.id, r.id), user, {
          requirementId: r.id,
          decisionId,
          action: 'approve',
          reason: rule.description,
        })
      }
    }
    return user
  }
}
