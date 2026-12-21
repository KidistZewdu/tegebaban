import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import express, { type ErrorRequestHandler, type Request, type Response } from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { roles, type User } from '../../packages/shared/api'
import { domains, isCustomModel, type CustomModel } from '../../packages/simulation-engine/index'
import { translate, interpret, analyze, aiEnabled } from '../../packages/ai-service/index'
import { renderReport, kinds, formats } from '../../packages/report-generator/index'
import { Store, Fault, requireThat, now, type Target } from './store'
import { Workflow, validateRule } from './workflow'

const token = () => randomBytes(32).toString('base64url')
const digest = (v: string) => createHash('sha256').update(v).digest('hex')
const id = z.number().int().positive()
const lang = z.enum(['en', 'am', 'om', 'ti'])
const text = z
  .string()
  .trim()
  .min(1)
  .max(6000)
  .refine((value) => !value.includes('\0'))
const name = z.string().trim().min(1).max(100)
const email = z
  .email()
  .max(254)
  .toLowerCase()
  .refine((address) => !address.endsWith('.invalid'))
const password = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value) <= 72)
const role = z.enum(roles).exclude(['ai'])
const target = { requirementId: id, version: id.optional() }
const simulationDomain = z.union([z.enum(domains), z.custom<CustomModel>(isCustomModel)])
const submission = {
  text,
  lang,
  mode: z.enum(['team', 'phone']),
  structured: z.record(name, z.string().max(2000)).optional(),
  confirmedModel: z.boolean().optional(),
}
const read = <T extends z.ZodRawShape>(req: Request, shape: T) => z.object(shape).parse(req.body)
const limiter = (limit: number) =>
  rateLimit({
    windowMs: 60000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'rateLimit' },
  })
const lifetime = 7 * 24 * 60 * 60 * 1000

export function createApp(s: Store) {
  const app = express()
  const work = new Workflow(s)
  const api = express.Router()
  const cookie = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
  }
  const getDigest = (req: Request) => digest(typeof req.cookies.sid === 'string' ? req.cookies.sid : '')
  function login(req: Request, res: Response, user: User) {
    const key = token()
    s.run('DELETE FROM sessions WHERE digest=? OR expires<=?', getDigest(req), Date.now())
    s.run('INSERT INTO sessions VALUES(?,?,?)', digest(key), user.id, Date.now() + lifetime)
    res.cookie('sid', key, { ...cookie, maxAge: lifetime }).json({ ok: true, id: user.id })
  }
  const requireUser = (req: Request) => {
    const user = s.session(getDigest(req))
    requireThat(user, 'unauthorized', 401)
    return user
  }
  function select(req: Request) {
    const user = requireUser(req)
    const b = read(req, target)
    const r = s.target(user.id, b.requirementId, b.version)
    // An index such as r0 can mean something different after a model edit.
    if (typeof r.domain !== 'string' && r.version > 1) requireThat(b.version === r.version, 'stale', 409)
    return { user, r }
  }
  function disclosed(r: Target) {
    requireThat(r.status !== 'collecting', 'closed', 409)
  }
  function offline(user: User, projectId: number) {
    return user.demo || s.demoProject(projectId)
  }
  app.disable('x-powered-by')
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } },
      strictTransportSecurity: cookie.secure ? {} : false,
    }),
  )
  app.use('/api', api)
  api.use(
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      // Reject cross-origin browser writes, including ordinary form submissions.
      if (req.method === 'POST') {
        const origin = req.get('origin')
        requireThat(
          !origin || origin === 'http://' + req.get('host') || origin === 'https://' + req.get('host'),
          'forbidden',
          403,
        )
        requireThat(req.is('application/json'))
      }
      next()
    },
    limiter(300),
    cookieParser(),
    express.json({ limit: '64kb' }),
  )
  const authLimit = limiter(20)
  const aiLimit = limiter(45)

  api.get('/state', (req, res) => res.json(s.state(s.session(getDigest(req)), aiEnabled())))
  api.get('/events', (req, res) => {
    const { id } = requireUser(req)
    const session = getDigest(req)
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    })
    if (req.method === 'HEAD') return res.end()

    function send(projectId?: number, actorId?: number) {
      if (res.destroyed || res.writableEnded) return
      try {
        if (s.session(session)?.id !== id) return res.end()
        if (projectId !== undefined) {
          if (
            id === actorId ||
            !s.one('SELECT 1 FROM project_members WHERE projectId=? AND userId=?', projectId, id)
          )
            return
        }
        // Comments keep intermediaries alive. Real messages carry no private data.
        if (!res.write(projectId === undefined ? ': heartbeat\n\n' : 'data: refresh\n\n')) res.end()
      } catch {
        // A broken observer must never make a committed mutation appear to fail.
        res.destroy()
      }
    }
    const unsubscribe = s.subscribe(send)
    const timer = setInterval(send, 20_000)
    timer.unref()
    res.once('close', () => {
      clearInterval(timer)
      unsubscribe()
    })
    send()
  })
  api.post('/demo', authLimit, (req, res) => {
    const { lang: language } = read(req, { lang })
    const user = s.transaction(() => work.seed(language))
    login(req, res, user)
  })
  api.post('/signup', authLimit, async (req, res) => {
    const b = read(req, { name, email, password, lang })
    const hash = await bcrypt.hash(b.password, 12)
    const user = s.transaction(() => work.user(b.name, b.email, b.lang, hash))
    login(req, res, user)
  })
  api.post('/signin', authLimit, async (req, res) => {
    const b = read(req, { email, password })
    const row = s.one<User & { passwordHash: string }>(
      'SELECT * FROM users WHERE email=? AND demo=0 AND synthetic=0',
      b.email,
    )
    // Keep the expensive verification step even for unknown accounts.
    const valid = await bcrypt.compare(b.password, row?.passwordHash ?? '$2b$12$' + 'a'.repeat(53))
    requireThat(row && valid, 'credentials', 401)
    login(req, res, row)
  })
  api.post('/logout', (req, res) => {
    s.run('DELETE FROM sessions WHERE digest=?', getDigest(req))
    res.clearCookie('sid', cookie).json({ ok: true })
  })
  api.post('/profile', (req, res) => {
    const user = requireUser(req)
    const b = read(req, { name: name.optional(), lang: lang.optional() })
    s.run('UPDATE users SET name=?,lang=? WHERE id=?', b.name ?? user.name, b.lang ?? user.lang, user.id)
    res.json({ ok: true })
  })
  api.post('/projects', (req, res) => {
    const user = requireUser(req)
    const optional = z.string().trim().max(4000).optional()
    const b = read(req, {
      name,
      description: optional,
      objectives: optional,
      appType: optional,
      languages: z.array(lang).min(1).max(4),
    })
    res.json({ ok: true, id: s.transaction(() => work.project(user, b)) })
  })
  api.post('/invite', (req, res) => {
    const user = requireUser(req)
    const b = read(req, { projectId: id, role })
    const m = s.access(user.id, b.projectId)
    s.permit(m.role, ['admin', 'manager'].includes(b.role) ? 'grant' : 'manage')
    const key = token()
    s.transaction(() => {
      s.run(
        'INSERT INTO invitations(digest,projectId,role,issuer,expires) VALUES(?,?,?,?,?)',
        digest(key),
        b.projectId,
        b.role,
        user.id,
        Date.now() + 48 * 3600000,
      )
      s.log(b.projectId, user.id, 'invite')
    })
    res.json({ ok: true, token: key })
  })
  api.post('/join', (req, res) => {
    const user = requireUser(req)
    const b = read(req, { token: z.string().length(43) })
    const projectId = s.transaction(() => {
      const hash = digest(b.token)
      const m = s.one<{ projectId: number; workspaceId: number; role: string }>(
        `SELECT projectId,workspaceId,role FROM invitations i
       JOIN projects p ON p.id=i.projectId WHERE digest=? AND redeemedBy IS NULL AND expires>?`,
        hash,
        Date.now(),
      )
      requireThat(m, 'expired', 410)
      requireThat(!user.demo || s.demoProject(m.projectId), 'forbidden', 403)
      requireThat(
        !s.one('SELECT 1 FROM project_members WHERE projectId=? AND userId=?', m.projectId, user.id),
        'alreadyJoined',
        409,
      )
      s.run('INSERT OR IGNORE INTO workspace_members VALUES(?,?)', m.workspaceId, user.id)
      s.run('INSERT INTO project_members VALUES(?,?,?)', m.projectId, user.id, m.role)
      s.run('UPDATE invitations SET redeemedBy=? WHERE digest=?', user.id, hash)
      s.log(m.projectId, user.id, 'join')
      return m.projectId
    })
    res.json({ ok: true, id: projectId })
  })

  api.post('/requirements', aiLimit, async (req, res) => {
    const user = requireUser(req)
    const b = read(req, { ...submission, projectId: id, domain: simulationDomain })
    s.access(user.id, b.projectId)
    if (typeof b.domain !== 'string') requireThat(b.confirmedModel === true)
    const ai = await interpret(b.domain, b.text, b.lang, offline(user, b.projectId))
    const r = s.transaction(() => work.requirement(user, b, ai))
    res.json({ ok: true, id: r.id })
  })
  api.post('/revise', aiLimit, async (req, res) => {
    const { user, r } = select(req)
    s.permit(r.role, 'manage')
    const b = read(req, { ...submission, domain: simulationDomain.optional() })
    if (typeof r.domain === 'string') requireThat(b.domain === undefined || b.domain === r.domain)
    else requireThat(isCustomModel(b.domain) && b.confirmedModel === true)
    const domain = b.domain ?? r.domain
    const ai = await interpret(domain, b.text, b.lang, offline(user, r.projectId))
    s.transaction(() => work.requirement(user, { ...b, domain, projectId: r.projectId }, ai, r))
    res.json({ ok: true, id: r.id })
  })
  api.post('/interpret', (req, res) => {
    const { user, r } = select(req)
    const b = read(req, {
      ...target,
      text,
      lang,
      ruleId: name,
      name: name.optional(),
      role: role.optional(),
    })
    s.transaction(() => work.interpret(r, user, b))
    res.json({ ok: true })
  })
  api.post('/reveal', (req, res) => {
    const { user, r } = select(req)
    s.transaction(() => work.reveal(r, user))
    res.json({ ok: true })
  })
  api.post('/confirm', (req, res) => {
    const { user, r } = select(req)
    disclosed(r)
    s.permit(r.role, 'manage')
    const b = read(req, { answerId: id, ruleId: name })
    validateRule(r, b.ruleId)
    requireThat(
      s.answers(r).some((a) => a.id === b.answerId && a.uncertain),
      'notFound',
      404,
    )
    s.transaction(() => {
      work.confirm(user, r, b.answerId, b.ruleId)
      s.log(r.projectId, user.id, 'confirm', r.id)
    })
    res.json({ ok: true })
  })
  api.post('/comment', (req, res) => {
    const { user, r } = select(req)
    disclosed(r)
    const b = read(req, { text })
    s.transaction(() => {
      s.run(
        'INSERT INTO comments(requirementId,version,userId,text,at) VALUES(?,?,?,?,?)',
        r.id,
        r.version,
        user.id,
        b.text,
        now(),
      )
      s.log(r.projectId, user.id, 'comment', r.id)
    })
    res.json({ ok: true })
  })
  api.post('/propose', (req, res) => {
    const { user, r } = select(req)
    const b = read(req, { text, ruleId: name })
    res.json({ ok: true, id: s.transaction(() => work.propose(r, user, b.text, b.ruleId)) })
  })
  api.post('/vote', (req, res) => {
    const { user, r } = select(req)
    const b = read(req, {
      ...target,
      decisionId: id,
      action: z.enum(['approve', 'changes', 'reject']),
      reason: text,
    })
    s.transaction(() => work.vote(r, user, b))
    res.json({ ok: true })
  })
  api.post('/test', (req, res) => {
    const user = requireUser(req)
    const field = text.optional()
    const b = read(req, {
      id,
      title: field,
      preconditions: field,
      steps: field,
      data: field,
      expected: field,
      priority: z.enum(['High', 'Medium', 'Low']).optional(),
      status: z.enum(['draft', 'reviewed']).optional(),
    })
    s.transaction(() => work.test(user, b))
    res.json({ ok: true })
  })
  api.post('/simulate', (req, res) => {
    const { user, r } = select(req)
    disclosed(r)
    const b = read(req, {
      ...target,
      rules: z.array(name).min(1).max(100),
      events: z.array(name).max(200),
    })
    s.transaction(() => work.simulate(r, user, b))
    res.json({ ok: true })
  })
  api.post('/notify', (req, res) => {
    const user = requireUser(req)
    const b = read(req, { id: id.optional() })
    s.run(
      'UPDATE notifications SET read=1 WHERE userId=? AND auditId=ifnull(?,auditId)',
      user.id,
      b.id ?? null,
    )
    res.json({ ok: true })
  })

  api.post('/translate', aiLimit, async (req, res) => {
    const { user, r } = select(req)
    const b = read(req, { lang, answerId: id.optional(), text: text.optional() })
    if (b.answerId) disclosed(r)
    const original = b.answerId ? s.answers(r).find((a) => a.id === b.answerId) : r
    requireThat(original, 'notFound', 404)
    requireThat(original.lang !== b.lang)
    if (b.text) s.permit(r.role, 'manage')
    const key = [r.id, r.version, b.answerId ?? null, b.lang]
    const prior = s.one<{ source: string }>(
      'SELECT source FROM translations WHERE requirementId=? AND version=? AND answerId IS ? AND lang=?',
      ...key,
    )
    if (prior && !b.text) {
      res.json({ ok: true })
      return
    }
    const result = b.text
      ? { source: 'reviewed', text: b.text }
      : await translate(
          original.text,
          original.lang,
          b.lang,
          isCustomModel(r.domain) || offline(user, r.projectId),
        )
    s.transaction(() => {
      s.target(user.id, r.id, r.version)
      if (b.text)
        s.run(
          'DELETE FROM translations WHERE requirementId=? AND version=? AND answerId IS ? AND lang=?',
          ...key,
        )
      s.run(
        'INSERT OR IGNORE INTO translations(requirementId,version,answerId,lang,text,source,reviewer) VALUES(?,?,?,?,?,?,?)',
        ...key,
        result.text,
        result.source,
        b.text ? user.id : null,
      )
      s.log(r.projectId, user.id, 'translate', r.id)
    })
    res.json({ ok: true })
  })
  api.post('/analyze', aiLimit, async (req, res) => {
    const { user, r } = select(req)
    disclosed(r)
    const b = read(req, { lang })
    const answers = s.answers(r)
    const { questions, ...details } = await analyze(
      r.domain,
      r.text,
      answers,
      b.lang,
      offline(user, r.projectId),
    )
    s.transaction(() => {
      s.target(user.id, r.id, r.version)
      requireThat(JSON.stringify(answers) === JSON.stringify(s.answers(r)), 'stale', 409)
      const analysisId = s.run(
        'INSERT INTO analyses(requirementId,version,lang,details,at) VALUES(?,?,?,?,?)',
        r.id,
        r.version,
        b.lang,
        JSON.stringify(details),
        now(),
      )
      for (const question of questions)
        s.run('INSERT INTO clarification_questions(analysisId,text) VALUES(?,?)', analysisId, question)
      s.log(r.projectId, user.id, 'analyze', r.id)
    })
    res.json({ ok: true })
  })
  api.post('/report', limiter(40), async (req, res) => {
    const user = requireUser(req)
    const b = read(req, {
      projectId: id,
      requirementId: id.optional(),
      lang,
      extraLangs: z.array(lang).max(4).optional(),
      kind: z.enum(kinds),
      format: z.enum(formats),
    })
    const project = s.project(user.id, b.projectId)
    if (b.requirementId) {
      project.requirements = project.requirements.filter((r) => r.id === b.requirementId)
      requireThat(project.requirements.length, 'notFound', 404)
    }
    requireThat(b.format !== 'feature' || b.kind === 'tests' || b.kind === 'acceptance')
    const { file, mime, filename } = await renderReport(project, b.kind, b.format, b.lang, b.extraLangs)
    s.transaction(() => {
      s.run(
        'INSERT INTO reports(projectId,requirementId,userId,kind,format,lang,at) VALUES(?,?,?,?,?,?,?)',
        b.projectId,
        b.requirementId ?? null,
        user.id,
        b.kind,
        b.format,
        b.lang,
        now(),
      )
      s.log(b.projectId, user.id, 'report', b.requirementId ?? null)
    })
    res.attachment(filename).type(mime).send(file)
  })
  api.use((_req, res) => res.status(404).json({ error: 'notFound' }))
  const root = fileURLToPath(new URL('../web/dist/', import.meta.url))
  app.use(express.static(root))
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root }))
  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof Fault) res.status(error.status).json({ error: error.message })
    else if (
      error instanceof z.ZodError ||
      [400, 413, 415].includes(error?.status) ||
      error?.message === 'invalidReport'
    )
      res.status(400).json({ error: 'invalid' })
    else if (error?.message === 'translationUnavailable')
      res.status(422).json({ error: 'translationUnavailable' })
    else if (error?.message === 'providerUnavailable') res.status(502).json({ error: 'providerError' })
    else {
      console.error('Unexpected request failure', error?.name, error?.code)
      res.status(500).json({ error: 'serverError' })
    }
  }
  app.use(onError)
  return app
}
