import { DatabaseSync, type SQLInputValue as Val } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type {
  Role,
  User,
  Answer,
  TestCase,
  Requirement,
  Decision,
  Project,
  Activity,
  State,
} from '../../packages/shared/api'
import {
  domains,
  isCustomModel,
  type Domain,
  type Lang,
  type Preset,
} from '../../packages/simulation-engine/index'

export class Fault extends Error {
  constructor(
    readonly status: number,
    code: string,
  ) {
    super(code)
  }
}
export const now = () => new Date().toISOString()
export function requireThat(value: unknown, code = 'invalid', status = 400): asserts value {
  if (!value) throw new Fault(status, code)
}

export type Target = Pick<
  Requirement,
  'id' | 'projectId' | 'domain' | 'text' | 'lang' | 'version' | 'mode' | 'status'
> & { authorId: number; role: Role }
type StoredTarget = Omit<Target, 'domain'> & { domain: Preset | 'custom'; customModel: string | null }
const targetSql = `SELECT r.id,r.projectId,r.domain,v.customModel,r.version,r.status,v.text,v.lang,v.mode,v.authorId,m.role
 FROM requirements r JOIN requirement_versions v ON v.requirementId=r.id AND v.version=r.version
 JOIN project_members m ON m.projectId=r.projectId AND m.userId=?`

function snapshot(domain: Preset | 'custom', customModel: string | null): Domain {
  if (domain !== 'custom' && domains.includes(domain) && customModel === null) return domain
  if (domain === 'custom' && customModel) {
    const parsed: unknown = JSON.parse(customModel)
    if (isCustomModel(parsed)) return parsed
  }
  throw new Error('Invalid stored simulation model')
}
function hydrate({ domain, customModel, ...row }: StoredTarget): Target {
  return { ...row, domain: snapshot(domain, customModel) }
}

/** All queries that resolve resources from client IDs must be scoped by project membership. */
export class Store {
  readonly db: DatabaseSync
  private pendingChanges: { projectId: number; actorId: number }[] = []
  private subscribers = new Set<(projectId: number, actorId: number) => void>()

  subscribe(listener: (projectId: number, actorId: number) => void) {
    this.subscribers.add(listener)
    return () => this.subscribers.delete(listener)
  }
  constructor(file = ':memory:') {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
    this.transaction(() => {
      const version = this.one<{ user_version: number }>('PRAGMA user_version')!.user_version
      if (version < 0 || version > 2) throw new Error('Unsupported database version')
      if (version < 1)
        this.db.exec(readFileSync(new URL('../../database/001.sql', import.meta.url), 'utf8'))
      if (version < 2)
        this.db.exec(readFileSync(new URL('../../database/002.sql', import.meta.url), 'utf8'))
    })
  }
  transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    let value: T
    try {
      value = fn()
      this.db.exec('COMMIT')
    } catch (error) {
      this.pendingChanges.length = 0
      this.db.exec('ROLLBACK')
      throw error
    }
    // Do not tell a client to refetch until every write is visible.
    for (const { projectId, actorId } of this.pendingChanges.splice(0)) {
      for (const send of this.subscribers) send(projectId, actorId)
    }
    return value
  }
  run(sql: string, ...args: Val[]) {
    return Number(this.db.prepare(sql).run(...args).lastInsertRowid)
  }
  one<T>(sql: string, ...args: Val[]) {
    return this.db.prepare(sql).get(...args) as T | undefined
  }
  all<T>(sql: string, ...args: Val[]) {
    return this.db.prepare(sql).all(...args) as T[]
  }
  session(digest: string) {
    const user = this.one<User>(
      `SELECT u.id,u.name,u.email,u.lang,u.demo FROM users u
      JOIN sessions s ON s.userId=u.id WHERE s.digest=? AND expires>? AND synthetic=0`,
      digest,
      Date.now(),
    )
    return user ? { ...user, demo: !!user.demo } : null
  }
  log(projectId: number, userId: number, action: string, requirementId: number | null = null) {
    const id = this.run(
      'INSERT INTO audit_logs(projectId,userId,action,requirementId,at) VALUES(?,?,?,?,?)',
      projectId,
      userId,
      action,
      requirementId,
      now(),
    )
    this.run(
      `INSERT INTO notifications(userId,auditId)
      SELECT m.userId,? FROM project_members m JOIN users u ON u.id=m.userId
      WHERE projectId=? AND u.synthetic=0 AND m.userId!=?`,
      id,
      projectId,
      userId,
    )
    if (this.subscribers.size) this.pendingChanges.push({ projectId, actorId: userId })
  }
  access(userId: number, projectId: number) {
    const membership = this.one<{ role: Role; workspaceId: number }>(
      `SELECT role,p.workspaceId FROM project_members
      JOIN projects p ON p.id=projectId WHERE projectId=? AND userId=?`,
      projectId,
      userId,
    )
    requireThat(membership, 'notFound', 404)
    return membership
  }
  // Provider eligibility belongs to the project, even when real users collaborate in a demo.
  demoProject(projectId: number) {
    const owner = this.one<{ demo: number }>(
      'SELECT u.demo FROM users u JOIN projects p ON p.ownerId=u.id WHERE p.id=?',
      projectId,
    )
    requireThat(owner, 'notFound', 404)
    return !!owner.demo
  }
  permit(role: Role, capability: 'manage' | 'grant' | 'decide' | 'editTests') {
    requireThat(
      this.one('SELECT role FROM permissions WHERE role=? AND capability=?', role, capability),
      'forbidden',
      403,
    )
  }
  target(userId: number, requirementId: number, version?: number) {
    const r = this.one<StoredTarget>(targetSql + ' WHERE r.id=?', userId, requirementId)
    requireThat(r, 'notFound', 404)
    requireThat(version === undefined || r.version === version, 'stale', 409)
    return hydrate(r)
  }
  progress(r: Target, userId: number) {
    const { id, version } = r
    const { responded, mine } = this.one<{ responded: number; mine: number }>(
      `SELECT COUNT(*) responded,max(userId=?) mine
      FROM interpretations WHERE requirementId=? AND version=? AND role!='ai'`,
      userId,
      id,
      version,
    )!
    const required =
      r.mode === 'phone'
        ? 2
        : this.one<{ n: number }>(
            `SELECT COUNT(*) n FROM project_members
     JOIN users u ON u.id=userId WHERE projectId=? AND synthetic=0`,
            r.projectId,
          )!.n
    return { responded, required: Math.max(required, responded), mine: !!mine }
  }
  answers(r: Target): Answer[] {
    return this.all<Answer>(
      `SELECT i.id,userId,name,role,text,lang,at,source,ruleId,uncertain FROM interpretations i
      JOIN business_rules b ON b.answerId=i.id WHERE requirementId=? AND version=? ORDER BY role='ai',i.id`,
      r.id,
      r.version,
    ).map((a) => ({ ...a, uncertain: !!a.uncertain }))
  }
  /** Single redaction boundary shared by the JSON API and all report formats. */
  private requirement(r: Target, userId: number): Requirement {
    const { role, ...base } = r
    const { id, version } = base
    const key = [id, version]
    const open = r.status !== 'collecting'
    const { structured, at } = this.one<{ structured: string; at: string }>(
      'SELECT structured,at FROM requirement_versions WHERE requirementId=? AND version=?',
      ...key,
    )!
    const decisions = this.all<Omit<Decision, 'votes'>>(
      `SELECT d.id,d.version,ruleId,text,u.name,d.at,status FROM decisions d
      JOIN users u ON u.id=d.userId WHERE requirementId=? ORDER BY d.id DESC`,
      id,
    ).map<Decision>((d) => ({
      ...d,
      votes: this.all(
        `SELECT u.name,userId,action,reason,at FROM approvals a JOIN users u ON u.id=a.userId WHERE decisionId=? ORDER BY a.id`,
        d.id,
      ),
    }))
    const tests = this.all<Omit<TestCase, 'events'> & { events: string }>(
      `SELECT t.*,d.version,d.requirementId FROM test_cases t JOIN decisions d ON d.id=t.decisionId WHERE requirementId=? ORDER BY version DESC,t.id`,
      id,
    ).map((t) => ({ ...t, events: JSON.parse(t.events), edited: !!t.edited, allowed: !!t.allowed }))
    const analysis =
      open &&
      this.one<{ details: string; lang: Lang; id: number }>(
        'SELECT details,lang,id FROM analyses WHERE requirementId=? AND version=? ORDER BY id DESC LIMIT 1',
        ...key,
      )
    const path =
      open &&
      this.one<{ path: string }>('SELECT path FROM conflicts WHERE requirementId=? AND version=?', ...key)
    const last =
      open &&
      this.one<{ id: number; rules: string }>(
        'SELECT id,rules FROM simulation_runs WHERE requirementId=? AND version=? AND userId=? ORDER BY id DESC LIMIT 1',
        ...key,
        userId,
      )
    return {
      ...base,
      structured: JSON.parse(structured),
      at,
      decisions,
      tests,
      ...this.progress(r, userId),
      answers: open ? this.answers(r) : [],
      versions: this.all<{
        version: number
        text: string
        lang: Lang
        name: string
        at: string
        customModel: string | null
      }>(
        `SELECT v.version,text,v.lang,u.name,v.at,v.customModel FROM requirement_versions v
         JOIN users u ON u.id=v.authorId WHERE requirementId=? ORDER BY version DESC`,
        id,
      ).map(({ customModel, ...v }) => ({
        ...v,
        domain: snapshot(typeof r.domain === 'string' ? r.domain : 'custom', customModel),
      })),
      comments: open
        ? this.all(
            'SELECT name,text,at FROM comments c JOIN users u ON u.id=c.userId WHERE requirementId=? AND version=? ORDER BY c.id',
            ...key,
          )
        : [],
      translations: this.all(
        'SELECT lang,text,source,answerId FROM translations WHERE requirementId=? AND version=? AND (? OR answerId IS NULL)',
        ...key,
        +open,
      ),
      conflict: !!path,
      shortest: path ? JSON.parse(path.path) : null,
      analysis: analysis
        ? {
            ...JSON.parse(analysis.details),
            questions: this.all<{ text: string }>(
              'SELECT text FROM clarification_questions WHERE analysisId=?',
              analysis.id,
            ).map((q) => q.text),
          }
        : null,
      analysisLang: analysis ? analysis.lang : null,
      lastRun: last
        ? {
            rules: JSON.parse(last.rules),
            events: this.all<{ event: string }>(
              'SELECT event FROM simulation_events WHERE runId=? ORDER BY step',
              last.id,
            ).map((x) => x.event),
          }
        : null,
    }
  }
  project(userId: number, id: number): Project {
    const { role } = this.access(userId, id)
    return {
      ...this.one<Omit<Project, 'demo' | 'role' | 'languages' | 'members' | 'requirements'>>(
        'SELECT id,name,description,objectives,appType,ownerId FROM projects WHERE id=?',
        id,
      )!,
      demo: this.demoProject(id),
      role,
      languages: this.all<{ lang: Lang }>('SELECT lang FROM project_languages WHERE projectId=?', id).map(
        (x) => x.lang,
      ),
      members: this.all(
        'SELECT u.id,u.name,m.role FROM users u JOIN project_members m ON m.userId=u.id WHERE projectId=? ORDER BY m.rowid',
        id,
      ),
      requirements: this.all<StoredTarget>(
        targetSql + ' WHERE r.projectId=? ORDER BY r.id',
        userId,
        id,
      ).map((r) => this.requirement(hydrate(r), userId)),
    }
  }
  state(user: User | null, aiEnabled: boolean): State {
    if (!user) return { user: null, projects: [], notifications: [], audit: [], aiEnabled }
    const select = 'a.id,a.projectId,a.requirementId,u.name,a.action,a.at'
    return {
      user,
      aiEnabled: aiEnabled && !user.demo,
      projects: this.all<{ projectId: number }>(
        'SELECT projectId FROM project_members WHERE userId=? ORDER BY projectId DESC',
        user.id,
      ).map((row) => this.project(user.id, row.projectId)),
      audit: this.all<Activity>(
        `SELECT ${select} FROM audit_logs a JOIN users u ON u.id=a.userId JOIN project_members m ON m.projectId=a.projectId WHERE m.userId=? ORDER BY a.id DESC LIMIT 100`,
        user.id,
      ),
      notifications: this.all<Activity & { read: number }>(
        `SELECT ${select},n.read FROM notifications n JOIN audit_logs a ON a.id=n.auditId JOIN users u ON u.id=a.userId JOIN project_members m ON m.projectId=a.projectId AND m.userId=n.userId WHERE n.userId=? ORDER BY a.id DESC LIMIT 100`,
        user.id,
      ).map((n) => ({ ...n, read: !!n.read })),
    }
  }
}
export type NewVersion = {
  text: string
  mode: 'team' | 'phone'
  lang: Lang
  structured?: Record<string, string>
}
export type NewRequirement = NewVersion & { projectId: number; domain: Domain; confirmedModel?: boolean }
