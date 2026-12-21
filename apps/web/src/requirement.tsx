import { useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowRight,
  Plus,
  MessagesSquare,
  ListChecks,
  Handshake,
  SendHorizontal,
  Quote,
  FileClock,
  Languages,
  Check,
  MessageCircle,
  GitFork,
  LockKeyhole,
  Smartphone,
  Users,
  ShieldCheck,
  Pencil,
  Lightbulb,
  ChevronDown,
} from 'lucide-react'
import {
  type Requirement,
  type Role,
  type Project,
  type Domain,
  type Preset,
  isCustomModel,
  type Lang,
  Field,
  Head,
  Send,
  Language,
  DomainPicker,
  Pill,
  Portrait,
  reqText,
  model,
  manage,
  target,
  date,
  useApp,
  val,
  names,
  describeRule,
  run,
} from './ui'
import { roles, type Answer, type Vote } from '../../../packages/shared/api'
import { DraftEditor, ModelChooser } from './builder'
import { trimModel, type Draft } from '../../../packages/shared/draft'
type Props = { project: Project; req: Requirement }
export function RequirementForm({ project, edit }: { project: Project; edit?: Requirement }) {
  const { t, lang, go, post } = useApp()
  const [initialVersion] = useState(edit?.version)
  const [domain, setDomain] = useState<Preset>(typeof edit?.domain === 'string' ? edit.domain : 'ticket'),
    [source, setSource] = useState<Lang>(edit?.lang || lang)
  const [custom, setCustom] = useState(typeof edit?.domain === 'object')
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    typeof edit?.domain === 'object' ? { source: 'saved', domain: edit.domain } : undefined,
  )
  const [reviewed, review] = useState(false)
  const [customText, setCustomText] = useState(custom ? edit?.text || '' : '')
  const customDomain = draft && trimModel(draft.domain)
  const draftReady = reviewed && isCustomModel(customDomain)
  const changeDraft = (next: Draft) => {
    setDraft(next)
    review(false)
  }
  const [mode, setMode] = useState(edit?.mode || 'team'),
    [text, setText] = useState(edit?.text || '')
  const [structured, show] = useState(!!edit && !!Object.keys(edit.structured).length)
  const m = model(domain, source || lang)
  const keys = ['actor', 'action', 'condition', 'expected']
  return (
    <>
      <Head title={t(edit ? 'revise' : 'newReq')} sub={project.name} />
      <form
        className={'panel stack ' + (custom ? 'customForm' : 'narrow')}
        onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const body = {
            mode,
            text: custom ? customText : text,
            lang: source || lang,
            structured: !custom && structured ? Object.fromEntries(keys.map((k) => [k, val(f, k)])) : {},
          }
          if (custom && (!draftReady || !customDomain)) return
          const fields =
            custom && customDomain ? { domain: customDomain, confirmedModel: true as const } : { domain }
          const ok = edit
            ? await post('revise', { ...body, ...target(edit), version: initialVersion, ...fields })
            : await post('requirements', { ...body, projectId: project.id, ...fields })
          if (ok) go('room', project.id, ok.id)
        }}
      >
        {edit && (
          <p className="notice">{t(edit.version !== initialVersion ? 'stale' : 'reviewWarning')}</p>
        )}
        {!edit && (
          <ModelChooser
            custom={custom}
            select={(next) => {
              if (next && !draft && !customText) setCustomText(text)
              setCustom(next)
            }}
          />
        )}
        {custom ? (
          <DraftEditor
            value={draft}
            set={changeDraft}
            text={customText}
            write={(v) => {
              setCustomText(v)
              review(false)
            }}
            source={source}
            setSource={(l) => {
              setSource(l)
              review(false)
            }}
            reviewed={reviewed}
            review={review}
          />
        ) : (
          <>
            <div className="row spread">
              {edit ? (
                <b>{m.name}</b>
              ) : (
                <DomainPicker
                  value={domain}
                  onChange={(d) => {
                    if (text === m.requirement) setText(model(d, source || lang).requirement)
                    setDomain(d)
                  }}
                />
              )}
              <Language value={source || lang} onChange={setSource} />
            </div>
            <div className="row">
              <button className="link" type="button" onClick={() => setText(m.requirement)}>
                <Plus />
                {t('template')}
              </button>
              <button className="link" type="button" onClick={() => show(!structured)}>
                {t(structured ? 'custom' : 'questionnaire')}
              </button>
            </div>
            <Field label={t('requirement')}>
              <textarea
                name="text"
                required
                maxLength={6000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                placeholder={m.requirement}
              />
            </Field>
            <div className={structured ? 'grid2' : 'hidden'}>
              {keys.map((k) => (
                <Field key={k} label={t(k)}>
                  <input name={k} maxLength={2000} defaultValue={edit?.structured[k]} />
                </Field>
              ))}
            </div>
          </>
        )}
        {(!custom || draft) && (
          <>
            <div className="grid2">
              {(['team', 'phone'] as const).map((key, i) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setMode(key)}
                  className={'choice ' + (mode === key ? 'picked' : '')}
                >
                  <b className="row">
                    {i ? <Smartphone /> : <Users />}
                    {t(key)}
                  </b>
                  <small>{t(key + 'Hint')}</small>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="row">
          {(!custom || draft) && (
            <Send disabled={custom && !draftReady} label={t(edit ? 'save' : 'newReq')}>
              <Plus />
            </Send>
          )}
          <button type="button" className="btn" onClick={() => go('requirements', project.id)}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </>
  )
}
export function RequirementHeader({ project: p, req: r }: Props) {
  const { t, lang, page, go } = useApp()
  const hidden = r.status === 'collecting'
  const tab = hidden && page !== 'tests' ? 'room' : page
  const tabs = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const group = tabs.current
    const active = group?.querySelector<HTMLElement>('.active')
    if (group && active)
      group.scrollLeft = active.offsetLeft - (group.clientWidth - active.clientWidth) / 2
  }, [tab, lang])
  return (
    <>
      <Head title={t(tab)}>
        <div className="row">
          <label className="language picker reqpick">
            <span>
              REQ-{r.id} · {model(r.domain, lang).name}
            </span>
            <ChevronDown />
            <select
              aria-label={t('requirement')}
              value={r.id}
              onChange={(e) => go(page, p.id, +e.target.value)}
            >
              {p.requirements.map((q) => (
                <option key={q.id} value={q.id}>
                  REQ-{q.id} · {model(q.domain, lang).name} · {reqText(q, lang).slice(0, 40)}
                </option>
              ))}
            </select>
          </label>
          {manage(p) && (
            <button
              className="icon"
              title={t('revise')}
              aria-label={t('revise')}
              onClick={() => go('revise', p.id, r.id)}
            >
              <Pencil />
            </button>
          )}
        </div>
      </Head>
      <div className="tabs" ref={tabs}>
        {Object.entries({
          room: MessagesSquare,
          analysis: Lightbulb,
          studio: GitFork,
          resolution: Handshake,
          tests: ListChecks,
        }).map(([key, Icon]) => (
          <button
            aria-current={tab === key ? 'page' : undefined}
            key={key}
            disabled={hidden && key !== 'room' && key !== 'tests'}
            onClick={() => go(key, p.id, r.id)}
            className={tab === key ? 'active' : ''}
          >
            <Icon aria-hidden="true" size={16} />
            {t(key)}
          </button>
        ))}
      </div>
      {tab !== 'room' && r.answers.some((a) => a.uncertain) && (
        <button className="notice" onClick={() => go('room', p.id, r.id)}>
          {t('uncertain')}
        </button>
      )}
      <div className="panel req stack">
        <Quote className="reqQuote" aria-hidden="true" size={28} />
        <div className="row spread">
          <div className="row">
            <Pill>
              {t('requirement')} · v{r.version}
            </Pill>
            <Pill tone={r.status === 'approved' ? 'good' : r.conflict ? 'warm' : ''}>{t(r.status)}</Pill>
          </div>
          <details className="versions">
            <summary>
              <FileClock size={16} />
              {t('versions')}
            </summary>
            <div className="stack">
              {r.versions.map((v) => (
                <article key={v.version}>
                  <small>
                    v{v.version} · {v.name} · {date(v.at, lang)}
                  </small>
                  <p>{v.text}</p>
                </article>
              ))}
            </div>
          </details>
        </div>
        <h2>“{reqText(r, lang)}”</h2>
        {!!Object.keys(r.structured).length && (
          <details>
            <summary>{t('structured')}</summary>
            {Object.entries(r.structured).map(([k, v]) => (
              <p key={k}>
                <b>{t(k)}</b> · {v}
              </p>
            ))}
          </details>
        )}
        <Translation project={p} req={r} />
      </div>
    </>
  )
}
function Translation({ project: p, req: r, answer: a }: Props & { answer?: Answer }) {
  const { t, lang, post, busy } = useApp()
  const original = a || r
  const [chosen, choose] = useState<Lang>()
  const language =
    chosen && chosen !== original.lang
      ? chosen
      : lang === original.lang
        ? lang === 'en'
          ? 'am'
          : 'en'
        : lang
  const translation = r.translations.find((x) => x.lang === language && x.answerId === (a?.id || null))
  const payload = { ...target(r), lang: language, answerId: a?.id }
  return (
    <details>
      <summary className="muted">
        <Languages size={16} />
        {t('original')} · {names[original.lang]} / {t('translation')}
      </summary>
      <div className="grid2 translation">
        <div>
          <small>
            {t('original')} · {names[original.lang]}
          </small>
          <p>{original.text}</p>
        </div>
        <div className="stack">
          <div className="row">
            <Language
              value={language}
              onChange={(l) => {
                if (l !== original.lang) choose(l)
              }}
            />
            {translation && (
              <Pill>
                {t(
                  translation.source === 'reviewed'
                    ? 'reviewed'
                    : translation.source === 'demo'
                      ? 'preset'
                      : 'automatic',
                )}
              </Pill>
            )}
          </div>
          {translation ? (
            <p>{translation.text}</p>
          ) : (
            <button className="btn" disabled={busy} onClick={() => post('translate', payload)}>
              {t('translate')}
            </button>
          )}
          {manage(p) && (
            <details>
              <summary>{t('edit')}</summary>
              <form
                key={language}
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  post(
                    'translate',
                    { ...payload, text: val(new FormData(e.currentTarget), 'text') },
                    'saved',
                  )
                }}
              >
                <textarea
                  name="text"
                  defaultValue={translation?.text}
                  required
                  aria-label={t('translation')}
                  maxLength={6000}
                />
                <Send label={t('save') + ' · ' + t('reviewed')} />
              </form>
            </details>
          )}
        </div>
      </div>
    </details>
  )
}
function RuleTable({ domain, ruleId }: { domain: Domain; ruleId: string }) {
  const { lang, t } = useApp()
  const graph = describeRule(domain, ruleId, lang)
  const [state, set] = useState(graph.preconditions.initial)
  return (
    <details className="ruleTable">
      <summary>{t('model')}</summary>
      <div className="stack">
        <Field label={t('state')}>
          <select value={state} onChange={(e) => set(e.target.value)}>
            {graph.states.map((code) => (
              <option value={code} key={code}>
                {graph.stateLabels[code]}
              </option>
            ))}
          </select>
        </Field>
        <table>
          <thead>
            <tr>
              <th>{t('event')}</th>
              <th>{t('outcome')}</th>
            </tr>
          </thead>
          <tbody>
            {model(domain, lang).events.map((event) => {
              const edge = graph.transitions.find((v) => v.from === state && v.event === event.id)
              return (
                <tr key={event.id}>
                  <td>{event.label}</td>
                  <td>
                    {edge ? (
                      <button type="button" className="link" onClick={() => set(edge.to)}>
                        {graph.stateLabels[edge.to]}
                        <ArrowRight size={13} />
                      </button>
                    ) : (
                      <span className="no">{t('deny')}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <details>
          <summary>JSON</summary>
          <pre>{JSON.stringify(graph, null, 2)}</pre>
        </details>
      </div>
    </details>
  )
}
function Answers({ project, req }: Props) {
  const { t, lang, post } = useApp(),
    m = model(req.domain, lang)
  return (
    <div className="answers">
      {req.answers.map((a, i) => {
        const rule = m.rules.find((v) => v.id === a.ruleId)!
        const tr = req.translations.find((v) => v.answerId === a.id && v.lang === lang)
        return (
          <article className={'panel stack s' + (i % 3)} key={a.id}>
            <div className="row">
              <Portrait role={a.role} />
              <div>
                <h3>{a.name}</h3>
                <small>
                  {t(a.role)} ·{' '}
                  {a.source === 'openai'
                    ? 'OpenAI'
                    : t(
                        a.source === 'human'
                          ? 'human'
                          : typeof req.domain === 'object'
                            ? 'localDraft'
                            : 'preset',
                      )}
                </small>
              </div>
            </div>
            <p className="answerBubble">{tr?.text || a.text}</p>
            <Pill>{rule.label}</Pill>
            <Translation project={project} req={req} answer={a} />
            <RuleTable domain={req.domain} ruleId={rule.id} key={rule.id} />
            {a.uncertain && (
              <>
                <p className="notice">{t('uncertain')}</p>
                {manage(project) && (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault()
                      post(
                        'confirm',
                        {
                          ...target(req),
                          answerId: a.id,
                          ruleId: val(new FormData(e.currentTarget), 'rule'),
                        },
                        'saved',
                      )
                    }}
                  >
                    <select name="rule" defaultValue={rule.id} aria-label={t('choose')}>
                      {m.rules.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <Send label={t('confirm')} />
                  </form>
                )}
              </>
            )}
          </article>
        )
      })}
    </div>
  )
}
export function Room({ project: p, req: r }: Props) {
  const { t, lang, go, state, post, busy } = useApp()
  const [handoff, set] = useState(false),
    [rule, choose] = useState(''),
    [language, pick] = useState<Lang>(lang)
  const isPhone = r.mode === 'phone',
    author = state.user!.id === r.authorId,
    complete = r.responded >= r.required,
    canAnswer = isPhone ? author : !r.mine
  const m = model(r.domain, language || lang)
  if (r.status !== 'collecting')
    return (
      <>
        <Answers project={p} req={r} />
        <div className="row">
          <button className="btn primary" onClick={() => go('studio', p.id, r.id)}>
            <GitFork />
            {t('openStudio')}
          </button>
          <button className="btn" onClick={() => go('analysis', p.id, r.id)}>
            {t('analysis')}
            <ArrowRight />
          </button>
        </div>
      </>
    )
  return (
    <section className="panel stack">
      <div className="row spread">
        <h2 className="row">
          <LockKeyhole />
          {t(isPhone ? 'phone' : 'room')}
        </h2>
        <Pill>
          {r.responded} / {r.required}
        </Pill>
      </div>
      <p>{t('lock')}</p>
      <progress value={r.responded} max={r.required} />
      {complete ? (
        <>
          <h3>{t('ready')}</h3>
          {(author || (!isPhone && manage(p))) && (
            <button disabled={busy} className="btn primary" onClick={() => post('reveal', target(r))}>
              {t('reveal')}
            </button>
          )}
        </>
      ) : !canAnswer ? (
        <h3>{t(r.mine ? 'submitted' : 'waiting')}</h3>
      ) : isPhone && r.responded === 1 && !handoff ? (
        <div className="stack">
          <h3>{t('passNext')}</h3>
          <button className="btn primary" onClick={() => set(true)}>
            {t('startNext')}
          </button>
        </div>
      ) : (
        <form
          key={isPhone ? r.responded : 'team'}
          autoComplete="off"
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const form = e.currentTarget
            const ok = await post('interpret', {
              ...target(r),
              text: val(f, 'text'),
              ruleId: rule,
              lang: language || lang,
              ...(isPhone ? { name: val(f, 'name'), role: val(f, 'role') as Role } : {}),
            })
            if (ok) {
              form.reset()
              choose('')
              pick(lang)
              set(false)
            }
          }}
        >
          <div className="row spread">
            <h3>{t('response')}</h3>
            <Language value={language || lang} onChange={pick} />
          </div>
          {isPhone && (
            <div className="grid2">
              <Field label={t('name')}>
                <input name="name" maxLength={100} required />
              </Field>
              <Field label={t('role')}>
                <select name="role" defaultValue={r.responded ? 'developer' : 'client'}>
                  {roles
                    .filter((role) => role !== 'ai')
                    .map((role) => (
                      <option value={role} key={role}>
                        {t(role)}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          )}
          <Field label={t('explain')}>
            <textarea required name="text" rows={3} maxLength={6000} autoComplete="off" />
          </Field>
          <h3>{t('choose')}</h3>
          <div className="grid3">
            {m.rules.map((v) => (
              <button
                type="button"
                key={v.id}
                aria-pressed={rule === v.id}
                className={'choice ' + (rule === v.id ? 'picked' : '')}
                onClick={() => choose(v.id)}
              >
                <b>{v.label}</b>
                <small>{v.description}</small>
              </button>
            ))}
          </div>
          {rule && typeof r.domain === 'object' && (
            <RuleTable domain={r.domain} ruleId={rule} key={rule} />
          )}
          <button type="submit" className="btn primary" disabled={!rule || busy}>
            {t('interpret')}
            <LockKeyhole />
          </button>
        </form>
      )}
    </section>
  )
}
function Conflict({ req: r }: { req: Requirement }) {
  const { lang, t, go } = useApp(),
    m = model(r.domain, lang)
  const step = run(
    r.domain,
    r.answers.map((a) => a.ruleId),
    r.shortest || [],
    lang,
  ).at(-1)
  return (
    <div className="panel stack">
      <h2 className="row">
        <GitFork />
        {t(r.conflict ? 'path' : 'same')}
      </h2>
      {r.shortest ? (
        <>
          <b>{r.shortest.map((e) => m.events.find((v) => v.id === e)?.label).join(' → ')}</b>
          {step?.results.map((v, i) => (
            <div className="row" key={i}>
              <Pill tone={v.allowed ? 'good' : 'bad'}>{t(v.allowed ? 'allow' : 'deny')}</Pill>
              <b>{r.answers[i].name}</b>
              {v.reason}
            </div>
          ))}
          <h3>{t('consequence')}</h3>
          <p>{m.consequence}</p>
        </>
      ) : (
        <p>{t('agree')}</p>
      )}
      <div className="notice">{m.question}</div>
      <button className="link" onClick={() => go('studio', r.projectId, r.id)}>
        {t('openStudio')}
        <ArrowRight />
      </button>
    </div>
  )
}
export function Analysis({ req: r, project: p }: Props) {
  const { t, lang, post, busy, go, state } = useApp(),
    a = r.analysis
  return (
    <>
      <Conflict req={r} />
      <div className="row spread">
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => post('analyze', { ...target(r), lang })}
        >
          <Lightbulb />
          {t('analyze')} ·{' '}
          {typeof r.domain === 'object'
            ? t('localDraft')
            : state.aiEnabled && !p.demo
              ? 'OpenAI'
              : t('offline')}
        </button>
        <button className="link" onClick={() => go('resolution', p.id, r.id)}>
          {t('resolution')}
          <ArrowRight />
        </button>
      </div>
      {a && (
        <>
          <div className="panel stack">
            <Pill>
              {a.source === 'demo' ? t(typeof r.domain === 'object' ? 'localDraft' : 'preset') : 'OpenAI'}{' '}
              · {names[r.analysisLang!]}
            </Pill>
            <h2>{t('summary')}</h2>
            <p>{a.summary}</p>
            <h3>{t('structured')}</h3>
            <p>{a.structured}</p>
            <h3>{t('suggested')}</h3>
            <p>{model(r.domain, lang).rules.find((v) => v.id === a.suggestedRuleId)?.description}</p>
          </div>
          <div className="grid2">
            {(['security', 'questions', 'missing', 'edgeCases', 'criteria', 'tests'] as const).map(
              (k) => (
                <article key={k} className="panel">
                  <h3 className="row">
                    {k === 'security' && <ShieldCheck />}
                    {t(k === 'security' ? 'securityReview' : k)}
                  </h3>
                  <ul>
                    {a[k].map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </article>
              ),
            )}
          </div>
        </>
      )}
    </>
  )
}
export function Resolution({ req: r, project: p }: Props) {
  const { t, lang, go, post, busy } = useApp(),
    m = model(r.domain, lang)
  const pick = r.answers.find(
    (a) => String(a.id) === sessionStorage.getItem('pick:' + r.id + ':' + r.version),
  )?.ruleId
  const [rule, choose] = useState(pick || ''),
    [draft, write] = useState(m.rules.find((v) => v.id === pick)?.description || '')
  const uncertain = r.answers.some((a) => a.uncertain)
  return (
    <>
      <Conflict req={r} />
      <details className="panel">
        <summary>{t('room')}</summary>
        <Answers project={p} req={r} />
      </details>
      <div className="split">
        <section className="stack">
          {r.status === 'revealed' && !uncertain && (
            <form
              className="stack panel"
              onSubmit={async (e) => {
                e.preventDefault()
                if (await post('propose', { ...target(r), text: draft, ruleId: rule })) write('')
              }}
            >
              <h2>{t('proposal')}</h2>
              <Field label={t('choose')}>
                <select
                  name="rule"
                  value={rule}
                  required
                  onChange={(e) => {
                    choose(e.target.value)
                    write(m.rules.find((v) => v.id === e.target.value)?.description || '')
                  }}
                >
                  <option value="" disabled>
                    {t('choose')}
                  </option>
                  {m.rules.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </Field>
              {rule && typeof r.domain === 'object' && (
                <RuleTable domain={r.domain} ruleId={rule} key={rule} />
              )}
              <Field label={t('decision')}>
                <textarea
                  value={draft}
                  required
                  rows={3}
                  onChange={(e) => write(e.target.value)}
                  maxLength={6000}
                />
              </Field>
              <Send label={t('propose')} />
            </form>
          )}
          {uncertain && (
            <button className="btn" onClick={() => go('room', p.id, r.id)}>
              {t('uncertain')}
              <ArrowRight />
            </button>
          )}
          {r.decisions.map((d) => (
            <article className="panel stack" key={d.id}>
              <div className="row spread">
                <h3>
                  {t('decision')} #{d.id} · v{d.version}
                </h3>
                <Pill tone={d.status === 'approved' ? 'good' : 'warm'}>{t(d.status)}</Pill>
              </div>
              <small>
                {d.name} · {date(d.at, lang)}
              </small>
              <b>
                {
                  model(
                    r.versions.find((v) => v.version === d.version)?.domain ?? r.domain,
                    lang,
                  ).rules.find((v) => v.id === d.ruleId)?.label
                }
              </b>
              {typeof r.domain === 'object' && (
                <RuleTable
                  domain={r.versions.find((v) => v.version === d.version)?.domain ?? r.domain}
                  ruleId={d.ruleId}
                />
              )}
              <p>{d.text}</p>
              {d.votes.map((v) => (
                <div
                  className={
                    'notice voteNote ' +
                    (v.action === 'approve' ? 'good' : v.action === 'reject' ? 'bad' : '')
                  }
                  key={v.userId}
                >
                  <b>
                    {v.name} ·{' '}
                    {t(
                      v.action === 'approve'
                        ? 'approved'
                        : v.action === 'reject'
                          ? 'rejected'
                          : 'changes',
                    )}
                  </b>
                  <small>{date(v.at, lang)}</small>
                  <p>{v.reason}</p>
                </div>
              ))}
              {d.status === 'approved' && (
                <button className="btn primary" onClick={() => go('tests', p.id, r.id)}>
                  {t('tests')}
                  <ArrowRight />
                </button>
              )}
              {d.status === 'pending' && (manage(p) || p.role === 'client') && (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    const action = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
                      ?.value as Vote['action']
                    if (action)
                      post('vote', { ...target(r), decisionId: d.id, action, reason: val(f, 'reason') })
                  }}
                >
                  <Field label={t('reason')}>
                    <textarea required name="reason" maxLength={6000} />
                  </Field>
                  <div className="row">
                    {['approve', 'changes', 'reject'].map((k) => (
                      <button
                        key={k}
                        value={k}
                        type="submit"
                        disabled={busy}
                        className={k === 'approve' ? 'btn primary' : 'btn'}
                      >
                        {k === 'approve' && <Check />}
                        {t(k)}
                      </button>
                    ))}
                  </div>
                </form>
              )}
            </article>
          ))}
        </section>
        <form
          className="panel stack thread"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            if (await post('comment', { ...target(r), text: val(new FormData(form), 'comment') }))
              form.reset()
          }}
        >
          <h2 className="row">
            <MessageCircle />
            {t('discuss')}
          </h2>
          {r.comments.map((c, i) => (
            <div className="comment" key={i}>
              <span className="avatar" aria-hidden="true">
                {c.name[0]}
              </span>
              <div>
                <b>{c.name}</b>
                <small>{date(c.at, lang)}</small>
                <p>{c.text}</p>
              </div>
            </div>
          ))}
          <textarea required name="comment" maxLength={6000} aria-label={t('comment')} />
          <Send label={t('comment')}>
            <SendHorizontal />
          </Send>
        </form>
      </div>
    </>
  )
}
