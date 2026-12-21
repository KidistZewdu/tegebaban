import { useState } from 'react'
import {
  LayoutDashboard,
  Users,
  Files,
  FolderKanban,
  GitFork,
  ListChecks,
  ChartColumn,
  Bell,
  Settings,
  ShieldCheck,
  HelpCircle,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Plus,
  ArrowRight,
  Lightbulb,
  Copy,
  FlaskConical,
  Languages,
  CheckCircle2,
  Clock,
  GitPullRequest,
  BookOpen,
} from 'lucide-react'
import {
  useApp,
  Brand,
  Language,
  Theme,
  Head,
  Field,
  Pill,
  Send,
  Intro,
  Portrait,
  val,
  langs,
  names,
  date,
  manage,
  reqText,
  model,
  type Project,
  type Role,
  type Lang,
} from './ui'
import { roles, type Activity } from '../../../packages/shared/api'
import { RequirementForm, Room, RequirementHeader, Analysis, Resolution } from './requirement'
import { Studio } from './studio'
import { Reports, Tests } from './tests'

const mainLinks = [
  ['dashboard', LayoutDashboard],
  ['projects', FolderKanban],
  ['requirements', Files],
  ['studio', GitFork],
  ['tests', ListChecks],
  ['reports', ChartColumn],
  ['team', Users],
] as const
const subLinks = [
  ['audit', ShieldCheck],
  ['settings', Settings],
  ['help', HelpCircle],
] as const
export function Workspace() {
  const { state, p, r, page, t, go, post } = useApp(),
    user = state.user!
  const [open, set] = useState(false)
  const selected = ['room', 'resolution', 'analysis', 'newReq', 'revise'].includes(page)
    ? 'requirements'
    : page === 'project' || page === 'newProject'
      ? 'projects'
      : page
  function link([name, Icon]: (typeof mainLinks)[number] | (typeof subLinks)[number]) {
    if (name === 'audit' && p?.role !== 'admin') return null
    return (
      <button
        key={name}
        aria-current={selected === name ? 'page' : undefined}
        className={selected === name ? 'on' : ''}
        onClick={() => {
          go(name, p?.id, r?.id)
          set(false)
        }}
      >
        <Icon />
        {t(name)}
      </button>
    )
  }
  return (
    <div className={'app ' + (open ? 'open' : '')}>
      {open && <button className="scrim" aria-label={t('close')} onClick={() => set(false)} />}
      <aside>
        <div className="row spread">
          <Brand />
          <button className="mobile icon" onClick={() => set(false)} aria-label={t('close')}>
            <X />
          </button>
        </div>
        {p && (
          <select
            className="projectSelect"
            aria-label={t('project')}
            value={p.id}
            onChange={(e) => {
              go('project', +e.target.value)
              set(false)
            }}
          >
            {state.projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        )}
        <nav>{mainLinks.map(link)}</nav>
        <nav className="sub">
          {subLinks.map(link)}
          <button
            onClick={async () => {
              if (await post('logout', {})) go('home')
            }}
          >
            <LogOut />
            {t('logout')}
          </button>
        </nav>
        <button
          className="user row"
          onClick={() => {
            go('settings', p?.id)
            set(false)
          }}
        >
          <span className="avatar">{user.name[0]}</span>
          <span>
            {user.name}
            <small>{t(p?.role || 'account')}</small>
          </span>
        </button>
      </aside>
      <div className="canvas">
        <header className="top row spread">
          <div className="row">
            <button className="icon mobile" aria-label={t('menu')} onClick={() => set(true)}>
              <Menu />
            </button>
            <div className="crumb row">
              <button onClick={() => go('dashboard')}>{t('workspace')}</button>
              {p && (
                <>
                  <ChevronRight size={15} />
                  <button onClick={() => go('project', p.id)}>{p.name}</button>
                </>
              )}
            </div>
            <span title={t(user.demo || p?.demo ? 'demoHint' : state.aiEnabled ? 'online' : 'offline')}>
              <Pill tone={user.demo || p?.demo ? 'warm' : ''}>
                {(user.demo || p?.demo) && <FlaskConical size={14} />}
                {t(user.demo || p?.demo ? 'demoMode' : state.aiEnabled ? 'online' : 'offline')}
              </Pill>
            </span>
          </div>
          <div className="row tools">
            <Language />
            <Theme />
            <button
              className="icon"
              aria-label={t('notifications')}
              onClick={() => go('notifications', p?.id)}
            >
              <Bell />
              {state.notifications.some((n) => !n.read) && <i />}
            </button>
          </div>
        </header>
        <main className="content" key={[page, p?.id, r?.id].join('-')}>
          <Page />
        </main>
      </div>
    </div>
  )
}
function Page() {
  const { page, p, r, state, t, go, post, lang } = useApp()
  switch (page) {
    case 'settings':
      return (
        <>
          <Head title={t('settings')} />
          <form
            className="stack panel narrow"
            onSubmit={(e) => {
              e.preventDefault()
              post('profile', { name: val(new FormData(e.currentTarget), 'name') }, 'saved')
            }}
          >
            <h2>{t('account')}</h2>
            <Field label={t('name')}>
              <input name="name" required maxLength={100} defaultValue={state.user!.name} />
            </Field>
            {!state.user!.demo && <p>{state.user!.email}</p>}
            <div className="row spread">
              {t('language')}
              <Language />
            </div>
            <div className="row spread">
              {t('theme')}
              <Theme />
            </div>
            <Send label={t('save')} />
          </form>
        </>
      )
    case 'help':
      return (
        <>
          <Head title={t('how')} />
          <Intro />
          <div className="panel stack">
            <h2>Tegebaban — ተግባባን?</h2>
            <p>{t('aboutText')}</p>
            <p>
              {t('teamHint')} {t('phoneHint')}
            </p>
            <p>{t('coverageHint')}</p>
            <p>
              {t('playHint')} {t('rulesHint')}
            </p>
            {state.user!.demo && <Pill tone="warm">{t('demoHint')}</Pill>}
          </div>
        </>
      )
    case 'notifications':
      return (
        <>
          <Head title={t(page)}>
            <button className="btn" onClick={() => post('notify', {})}>
              {t('readAll')}
            </button>
          </Head>
          <ActivityList items={state.notifications} />
        </>
      )
    case 'newProject':
      return <ProjectForm />
    case 'projects':
      return (
        <>
          <Head title={t('projects')}>
            <AddProject />
          </Head>
          <Projects />
        </>
      )
    case 'dashboard':
      return <Dashboard />
  }
  if (!p) return <ProjectForm />
  if (page === 'team') return <Team project={p} />
  if (page === 'audit' && p.role === 'admin')
    return (
      <>
        <Head title={t('audit')} sub={p.name} />
        <div className="metrics">
          {[
            [t('members'), p.members.length],
            [t('requirements'), p.requirements.length],
            [t('approved'), p.requirements.filter((i) => i.status === 'approved').length],
          ].map(([title, n]) => (
            <div key={title} className="panel">
              <strong>{n}</strong>
              {title}
            </div>
          ))}
        </div>
        <h2>{t('activity')}</h2>
        <ActivityList items={state.audit.filter((a) => a.projectId === p.id)} />
      </>
    )
  if (page === 'reports') return <Reports project={p} />
  if (page === 'newReq' || (page === 'revise' && manage(p)))
    return <RequirementForm project={p} edit={page === 'revise' ? r : undefined} />
  if (page === 'project' || page === 'requirements' || !r)
    return (
      <>
        <Head
          title={page === 'project' ? p.name : t('requirements')}
          sub={page === 'project' ? t('project') : p.name}
        >
          <div className="row">
            <button className="btn" onClick={() => go('team', p.id)}>
              <Users />
              {t('team')}
            </button>
            <button className="btn primary" onClick={() => go('newReq', p.id)}>
              <Plus />
              {t('newReq')}
            </button>
          </div>
        </Head>
        {page === 'project' && (
          <div className="panel stack">
            <div className="row">
              <Pill>{t(p.role)}</Pill>
              {p.appType}
              <Languages />
              {p.languages.map((l) => names[l]).join(', ')}
            </div>
            <p>{p.description}</p>
            {p.objectives && (
              <div>
                <h3>{t('objectives')}</h3>
                <p>{p.objectives}</p>
              </div>
            )}
          </div>
        )}
        <div className="panel list">
          <h2>
            {t('requirements')} · {p.requirements.length}
          </h2>
          {p.requirements.map((req) => (
            <button key={req.id} onClick={() => go('room', p.id, req.id)}>
              <span>
                <small>
                  REQ-{req.id} · {model(req.domain, lang).name} · v{req.version}
                </small>
                {reqText(req, lang)}
              </span>
              <Pill tone={req.status === 'approved' ? 'good' : req.conflict ? 'warm' : ''}>
                {t(req.status)}
              </Pill>
              <ChevronRight />
            </button>
          ))}
          {!p.requirements.length && <p>{t('empty')}</p>}
        </div>
      </>
    )
  const collecting = r.status === 'collecting'
  return (
    <div key={r.version} className="stack">
      <RequirementHeader project={p} req={r} />
      {page === 'tests' ? (
        <Tests project={p} req={r} />
      ) : collecting || page === 'room' ? (
        <Room project={p} req={r} />
      ) : page === 'analysis' ? (
        <Analysis project={p} req={r} />
      ) : page === 'resolution' ? (
        <Resolution project={p} req={r} />
      ) : (
        <Studio req={r} />
      )}
    </div>
  )
}
function AddProject() {
  const { go, t } = useApp()
  return (
    <button className="btn primary" onClick={() => go('newProject')}>
      <Plus />
      {t('newProject')}
    </button>
  )
}
function Projects() {
  const { state, t, go } = useApp()
  return (
    <div className="panel list">
      <h2>{t('projects')}</h2>
      {state.projects.map((p) => (
        <button key={p.id} onClick={() => go('project', p.id)}>
          <span className="portrait">
            <FolderKanban />
          </span>
          <span>
            {p.name}
            <small>
              {p.requirements.length} {t('requirements')} · {p.members.length} {t('members')}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!state.projects.length && <p>{t('start')}</p>}
    </div>
  )
}
function Dashboard() {
  const { state, t } = useApp()
  const reqs = state.projects.flatMap((p) => p.requirements),
    n = reqs.length
  const approved = reqs.filter((r) => r.status === 'approved').length,
    conflicts = reqs.filter((r) => r.conflict && r.status !== 'approved').length
  const pending = reqs.reduce(
    (count, r) => count + (r.status === 'collecting' ? Math.max(0, r.required - r.responded) : 0),
    0,
  )
  const metrics = [
    ['projects', state.projects.length, FolderKanban],
    ['requirements', n, Files],
    ['approved', approved, CheckCircle2],
    ['unresolved', conflicts, GitFork],
    ['pendingResponses', pending, Clock],
    ['ambiguous', reqs.filter((r) => r.conflict || r.answers.some((a) => a.uncertain)).length, Lightbulb],
    ['tests', reqs.reduce((sum, r) => sum + r.tests.length, 0), ListChecks],
    ['versions', reqs.reduce((sum, r) => sum + r.version - 1, 0), GitPullRequest],
  ] as const
  return (
    <>
      <Head title={t('dashboard')} sub={state.user!.name}>
        <AddProject />
      </Head>
      <div className="metrics">
        {metrics.map(([key, v, Icon]) => (
          <div className="panel" key={key} data-metric={key}>
            <Icon />
            <strong>{v}</strong>
            <span>{t(key)}</span>
          </div>
        ))}
      </div>
      <div className="grid2">
        {(
          [
            ['progress', approved],
            ['coverage', reqs.filter((r) => r.tests.some((test) => test.version === r.version)).length],
          ] as const
        ).map(([key, v]) => (
          <div className="panel stack" key={key} data-metric={key}>
            <div className="row spread">
              <h3>{t(key)}</h3>
              <b>
                {v}/{n}
              </b>
            </div>
            <progress value={v} max={n || 1} />
            <small>
              {key === 'coverage' ? t('coverageHint') : t('approved') + ' / ' + t('requirements')}
            </small>
          </div>
        ))}
        <Projects />
        <div className="stack">
          <h2>{t('activity')}</h2>
          <ActivityList items={state.audit.slice(0, 8)} />
        </div>
      </div>
    </>
  )
}
function ActivityList({ items }: { items: Activity[] }) {
  const { go, lang, t, state, post } = useApp()
  return (
    <div className="panel list">
      {items.map((a) => (
        <button
          key={a.id}
          onClick={() => {
            if ('read' in a && !a.read) post('notify', { id: a.id })
            go(a.requirementId ? 'room' : 'project', a.projectId, a.requirementId || undefined)
          }}
        >
          <span className="avatar" aria-hidden="true">
            {a.name.slice(0, 1)}
          </span>
          <span>
            {'read' in a && !a.read && '● '}
            {a.name} · {t(a.action)}
            <small>
              {state.projects.find((p) => p.id === a.projectId)?.name}{' '}
              {a.requirementId ? '· REQ-' + a.requirementId : ''} · {date(a.at, lang)}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!items.length && <p>{t('empty')}</p>}
    </div>
  )
}
function ProjectForm() {
  const { go, post, t, lang, state, toast } = useApp()
  return (
    <>
      <Head title={t('createProject')} sub={state.projects.length ? undefined : t('start')} />
      <div className="split">
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget),
              languages = f.getAll('languages') as Lang[]
            if (!languages.length) {
              toast('invalid')
              return
            }
            const ok = await post('projects', {
              name: val(f, 'name'),
              description: val(f, 'description'),
              objectives: val(f, 'objectives'),
              appType: val(f, 'appType'),
              languages,
            })
            if (ok) go('project', ok.id)
          }}
        >
          {['name', 'appType', 'description', 'objectives'].map((k, i) => (
            <Field key={k} label={t(k)}>
              {i < 2 ? (
                <input required={!i} name={k} maxLength={100} />
              ) : (
                <textarea rows={3} name={k} maxLength={4000} />
              )}
            </Field>
          ))}
          <fieldset>
            <legend>{t('preferred')}</legend>
            <div className="row">
              {langs.map((l) => (
                <label key={l}>
                  <input type="checkbox" name="languages" value={l} defaultChecked={lang === l} />
                  {names[l]}
                </label>
              ))}
            </div>
          </fieldset>
          <Send label={t('createProject')}>
            <Plus />
          </Send>
        </form>
        <section className="stack">
          <BookOpen />
          <h2>{t('how')}</h2>
          <Intro />
        </section>
      </div>
    </>
  )
}
function Team({ project: p }: { project: Project }) {
  const { t, post, toast } = useApp(),
    [link, set] = useState('')
  return (
    <>
      <Head title={t('team')} sub={p.name} />
      <div className="grid2">
        <div className="panel stack">
          <h2>{t('members')}</h2>
          {p.members.map((m) => (
            <div className="row" key={m.id}>
              <Portrait role={m.role} />
              <div>
                {m.name}
                <small>{t(m.role)}</small>
              </div>
            </div>
          ))}
        </div>
        {manage(p) && (
          <form
            className="stack panel"
            onSubmit={async (e) => {
              e.preventDefault()
              const ok = await post('invite', {
                projectId: p.id,
                role: val(new FormData(e.currentTarget), 'role') as Exclude<Role, 'ai'>,
              })
              if (ok) set(location.origin + '/?invite=' + ok.token)
            }}
          >
            <h2>{t('invite')}</h2>
            <Field label={t('role')}>
              <select name="role" defaultValue="developer" onChange={() => set('')}>
                {roles
                  .filter((r) => r !== 'ai' && (p.role === 'admin' || !['admin', 'manager'].includes(r)))
                  .map((r) => (
                    <option key={r} value={r}>
                      {t(r)}
                    </option>
                  ))}
              </select>
            </Field>
            <Send label={t('invite')}>
              <ArrowRight />
            </Send>
            {link && (
              <>
                <Field label={t('link') + ' · 48h'}>
                  <input value={link} readOnly onFocus={(e) => e.target.select()} />
                </Field>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(link)
                      .then(() => toast('copied'))
                      .catch(() => toast('error'))
                  }
                >
                  <Copy />
                  {t('copy')}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </>
  )
}
