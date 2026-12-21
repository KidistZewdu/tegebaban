import { useState, useEffect } from 'react'
import {
  ArrowRight,
  Play,
  RotateCcw,
  SkipForward,
  SkipBack,
  Pause,
  Save,
  SlidersHorizontal,
  Check,
  X,
  Route,
  LogIn,
  LogOut,
  ShieldCheck,
  Activity,
  CircleDot,
  GitFork,
  CalendarDays,
  Armchair,
  ShoppingBag,
  GraduationCap,
  Files,
  Ticket,
  ListRestart,
  ChevronRight,
} from 'lucide-react'
import { model, run, shortest, type Requirement, type Domain, useApp, Pill, Portrait, target } from './ui'

export function Studio({ req: r }: { req: Requirement }) {
  const { t, lang, go, post, busy } = useApp()
  const m = model(r.domain, lang),
    original = r.answers.map((a) => a.ruleId)
  const [rules, setRules] = useState(
    r.lastRun?.rules.length === r.answers.length ? r.lastRun.rules : original,
  )
  const [events, setEvents] = useState<string[]>(r.lastRun?.events || []),
    [cursor, setCursor] = useState(events.length)
  const [playing, play] = useState(false),
    [edit, setEdit] = useState(false),
    [scenario, select] = useState(0)
  const choiceKey = 'pick:' + r.id + ':' + r.version
  const [search, setSearch] = useState(false),
    [pick, choose] = useState(
      r.answers.findIndex((a) => String(a.id) === sessionStorage.getItem(choiceKey)),
    )
  const steps = run(r.domain, rules, events, lang),
    step = steps[cursor - 1],
    path = shortest(r.domain, rules)
  const title = (id: string) => m.events.find((e) => e.id === id)?.label
  const eventIcon: Record<string, typeof Play> = {
    enter: LogIn,
    leave: LogOut,
    friend: LogIn,
    friendLeave: LogOut,
    details: ShieldCheck,
  }
  const dirty = rules.some((v, i) => v !== original[i])
  function jump(n: number) {
    play(false)
    setCursor(n)
  }
  function load(next: string[], searching = false) {
    setSearch(searching)
    setEvents(next)
    jump(next.length)
  }
  function next() {
    if (cursor === events.length) {
      const plan = m.scenarios[scenario].events
      setEvents(plan)
      jump(1)
      setSearch(false)
    } else jump(cursor + 1)
  }
  useEffect(() => {
    if (!playing) return
    if (cursor >= events.length) {
      play(false)
      return
    }
    const timer = setTimeout(() => setCursor((c) => c + 1), 850)
    return () => clearTimeout(timer)
  }, [cursor, playing, events])
  const nextPage =
    r.status === 'approved' ? 'tests' : r.answers.some((a) => a.uncertain) ? 'room' : 'resolution'
  return (
    <section className="stack studio">
      <div className="row spread runner">
        <div className="row">
          <select
            aria-label={t('scenario')}
            value={scenario}
            onChange={(e) => {
              select(+e.target.value)
              load([])
            }}
          >
            {m.scenarios.map((s, i) => (
              <option key={i} value={i}>
                {i + 1}. {s.name}
              </option>
            ))}
          </select>
          <button className="btn primary" onClick={() => load(m.scenarios[scenario].events)}>
            <Play size={16} fill="currentColor" />
            {t('try')}
          </button>
        </div>
        <button className="btn violet" onClick={() => load(path || [], true)}>
          <Route />
          {t('shortest')}
        </button>
      </div>
      <div className="panel arena stack">
        <div className="row spread">
          <div className="row">
            <span className="pulse" />
            <b>{t('live')}</b>
            {step && (
              <Pill tone={step.diverged ? 'warm' : 'good'}>
                {t(step.diverged ? 'different' : 'same')}
              </Pill>
            )}
          </div>
          <button className="link" aria-pressed={edit} onClick={() => setEdit(!edit)}>
            <SlidersHorizontal />
            {t(edit ? 'close' : 'change')}
          </button>
        </div>
        {(edit || dirty) && (
          <div className="row spread">
            <small>{t('rulesHint')}</small>
            {dirty && (
              <button
                className="link"
                onClick={() => {
                  setRules(original)
                  setSearch(false)
                }}
              >
                {t('restore')}
              </button>
            )}
          </div>
        )}
        {search && (
          <div role="status" className="notice">
            <b>{path ? t('path') + ' · ' + path.length + ' · ' : t('agree')}</b>{' '}
            {path?.map(title).join(' → ')}
          </div>
        )}
        <div className="row commands">
          {m.events.map((e) => {
            const Icon = eventIcon[e.id] ?? Activity
            return (
              <button
                key={e.id}
                disabled={cursor >= 200}
                className="btn"
                data-current={step?.event === e.id}
                onClick={() => load([...events.slice(0, cursor), e.id])}
              >
                <Icon size={15} aria-hidden="true" />
                {e.label}
              </button>
            )
          })}
        </div>
        <div className="row center eventline">
          <span>{cursor ? cursor + ' / ' + events.length : <CircleDot size={16} />}</span>
          <b>{step ? title(step.event) : m.initial}</b>
        </div>
        {step && (
          <div className="quick" role="group" aria-label={t('outcome')}>
            {step.results.map((v, i) => (
              <div key={i} className={v.allowed ? 'good' : 'bad'}>
                <b>{t(r.answers[i].role)}</b>
                <span>
                  {v.allowed ? <Check size={15} /> : <X size={15} />}
                  {t(v.allowed ? 'allow' : 'deny')}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="lanes" aria-live="polite">
          {r.answers.map((a, i) => {
            const rule = m.rules.find((v) => v.id === rules[i])!,
              result = step?.results[i]
            return (
              <article className={'lane s' + (i % 3) + (pick === i ? ' picked' : '')} key={a.id}>
                <div className="lanehead">
                  <Portrait role={a.role} />
                  <div>
                    <h3>{t(a.role)}</h3>
                    <small>
                      {a.role === 'ai'
                        ? a.source === 'demo'
                          ? t(typeof r.domain === 'object' ? 'localDraft' : 'preset')
                          : 'OpenAI'
                        : a.name}
                    </small>
                  </div>
                </div>
                {edit ? (
                  <select
                    aria-label={t(a.role) + ' · ' + t('choose')}
                    value={rule.id}
                    onChange={(e) => {
                      setRules(rules.map((v, n) => (n === i ? e.target.value : v)))
                      setSearch(false)
                    }}
                  >
                    {m.rules.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <h3>{rule.label}</h3>
                )}
                <p>{rule.description}</p>
                <Scene
                  domain={r.domain}
                  code={result?.code}
                  state={result?.state || m.initial}
                  allowed={result?.allowed}
                />
                <div className={'outcome ' + (!result ? '' : result.allowed ? 'good' : 'bad')}>
                  {result ? (
                    <>
                      <b>
                        {result.allowed ? <Check /> : <X />}
                        {t(result.allowed ? 'allow' : 'deny')}
                      </b>
                      <p>{result.reason}</p>
                    </>
                  ) : (
                    <p>{t('playHint')}</p>
                  )}
                </div>
                <button
                  className="link"
                  disabled={dirty}
                  aria-pressed={pick === i}
                  onClick={() => {
                    choose(pick === i ? -1 : i)
                    if (pick === i) sessionStorage.removeItem(choiceKey)
                    else sessionStorage.setItem(choiceKey, String(a.id))
                  }}
                >
                  {pick === i && <Check />}
                  {t(pick === i ? 'yourPick' : 'use')}
                </button>
              </article>
            )
          })}
        </div>
        <div className="row spread control">
          <div className="row">
            <button className="btn" onClick={() => load([])}>
              <RotateCcw />
              {t('reset')}
            </button>
            <button
              className="icon"
              aria-label={t('back')}
              disabled={!cursor}
              onClick={() => jump(cursor - 1)}
            >
              <SkipBack />
            </button>
            <button className="btn" onClick={next}>
              <SkipForward />
              {t('step')}
            </button>
            <button
              className="btn"
              disabled={!events.length}
              onClick={() => {
                if (!playing) setCursor(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : <ListRestart />}
              {t(playing ? 'pause' : 'replay')}
            </button>
          </div>
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              post('simulate', { ...target(r), events: events.slice(0, cursor), rules }, 'saved')
            }
          >
            <Save />
            {t('simulate')}
          </button>
        </div>
      </div>
      <div className="row spread">
        <h2 className="row">
          <GitFork />
          {t('timeline')}
        </h2>
        <button className="btn primary" onClick={() => go(nextPage, r.projectId, r.id)}>
          {t(nextPage === 'resolution' ? 'resolution' : nextPage)}
          <ArrowRight />
        </button>
      </div>
      <div className="panel list history">
        <button
          aria-current={!cursor ? 'step' : undefined}
          className={!cursor ? 'highlight' : ''}
          onClick={() => jump(0)}
        >
          <span className="stamp">
            <em>0</em>
            {t('initial')}
          </span>
          <ChevronRight />
        </button>
        {steps.map((s, i) => (
          <button
            key={i}
            aria-current={cursor === i + 1 ? 'step' : undefined}
            className={cursor === i + 1 ? 'highlight' : ''}
            onClick={() => jump(i + 1)}
          >
            <span className="stamp">
              <em>{i + 1}</em>
              {title(s.event)}
            </span>
            <div className="row markers">
              {s.results.map((v, n) => (
                <span
                  key={n}
                  className={v.allowed ? 'good' : 'bad'}
                  title={t(r.answers[n].role) + ' · ' + v.reason}
                  aria-label={t(r.answers[n].role) + ' · ' + t(v.allowed ? 'allow' : 'deny')}
                  role="img"
                >
                  {v.allowed ? <Check size={14} /> : <X size={14} />}
                </span>
              ))}
            </div>
            <Pill tone={s.diverged ? 'warm' : 'good'}>{t(s.diverged ? 'different' : 'same')}</Pill>
            <ChevronRight />
          </button>
        ))}
      </div>
    </section>
  )
}
function Scene({
  domain,
  code,
  state,
  allowed,
}: {
  domain: Domain
  code?: string
  state: string
  allowed?: boolean
}) {
  const Icon =
    typeof domain === 'object'
      ? GitFork
      : {
          appointment: CalendarDays,
          seat: Armchair,
          order: ShoppingBag,
          course: GraduationCap,
          file: Files,
          ticket: Ticket,
        }[domain]
  return (
    <div className="scene">
      {domain === 'ticket' ? (
        <Gate state={code || 'unused'} accepted={allowed} />
      ) : (
        <div className="prop" aria-hidden="true">
          <svg viewBox="0 0 246 100">
            <ellipse cx="123" cy="88" rx="88" ry="5" fill="var(--chip)" />
            <g stroke="#262044" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
              <g transform="rotate(-12 120 45)">
                <rect x="88" y="10" width="64" height="74" rx="6" fill="#ffc445" />
                <rect x="82" y="8" width="64" height="74" rx="6" fill="#fffdf6" />
                <path d="M92 18h24m6 0h4m-34 52h44" fill="none" />
                <Icon x="96" y="26" width="36" height="36" color="#6441da" />
              </g>
              <path
                d="M53 19q0 11 10 11-10 0-10 11 0-11-10-11 10 0 10-11ZM190 62q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7Z"
                fill="#ffbd37"
              />
              <path d="m162 18 6-9m2 15 11-4M67 67l-9 4" />
              <circle
                cx="148"
                cy="63"
                r="19"
                fill={allowed === undefined ? '#cbc1ff' : allowed ? '#51dbb9' : '#ff8396'}
              />
              {allowed === undefined ? (
                <path d="M141 63h14" />
              ) : allowed ? (
                <path d="m140 63 5 6 11-13" strokeWidth="3" fill="none" />
              ) : (
                <path d="m142 57 12 12m0-12-12 12" strokeWidth="3" />
              )}
            </g>
          </svg>
        </div>
      )}
      <b>{state}</b>
    </div>
  )
}
function Gate({ state, accepted }: { state: string; accepted?: boolean }) {
  const ink = '#272044'
  const person = (inside: boolean, friend: boolean) => (
    <g
      className="guest"
      style={{ transform: 'translate(' + (inside ? 120 : friend ? 54 : 28) + 'px, 62px)' }}
    >
      <path d="M-5 10v13h-4m14-13v13h4" strokeWidth="4" fill="none" />
      <path d="m-6-1-6 11m18-11 7 8" strokeWidth="3.5" fill="none" />
      <path d="M-6-3Q0-6 6-3L9 13H-9Z" fill={friend ? '#5bdebe' : '#ffc13b'} />
      <path d="M-2 -3 2 4 5-3M2 4v3" fill="none" strokeWidth="1.2" />
      <rect x="0" y="5" width="5" height="5" rx=".7" fill="#fff" strokeWidth="1.1" />
      {!friend && <circle cx="-6" cy="-20" r="6.4" fill={ink} />}
      <circle cx="0" cy="-12" r="10" fill={ink} />
      <path d="M-7-11Q-3-11 1-17Q4-13 9-13V-9Q9-2 2-2Q-6-2-7-11" fill={friend ? '#b36a44' : '#915037'} />
      <path d="M1-10v.5m5-.5v.5" strokeWidth="1.8" />
      <path d="M2-6q2 2 4 0" strokeWidth="1.2" stroke="#fff" fill="none" />
      {friend && <path d="M-10-15q1-11 11-9 7 1 8 7l5 1v2Z" fill="#8970f4" />}
    </g>
  )
  return (
    <svg viewBox="0 0 246 100" aria-hidden="true" className="festival">
      <ellipse cx="123" cy="87" rx="118" ry="6" fill="var(--chip)" />
      <g stroke={ink} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M6 86q-2-13 6-12 0-12 10-11 7-1 10 7 6-6 13 2 8-14 16-8t5 11q9-2 12 11Z"
          fill="#58d0b2"
        />
        <path
          d="M152 86q-3-11 11-9-3-19 14-17 10-21 27-7 7-4 12 10 12-6 15 11 11 0 9 12Z"
          fill="#64d9b9"
        />
        <path d="M8 86H239M188 84l10-18m-6 10-3-8m5 5 10-5m8 15 6-9" fill="none" />
        <path d="M4 9Q47 27 82 17M164 16Q204 33 242 8" fill="none" />
        {[10, 28, 46, 64, 170, 188, 206, 224].map((x, i) => (
          <path
            key={x}
            transform={
              'translate(' +
              x +
              ' ' +
              [11, 16, 19, 19, 18, 21, 21, 17][i] +
              ') rotate(' +
              (i < 4 ? 15 - i * 7 : 8 - (i - 4) * 10) +
              ')'
            }
            d="M0 0h12L6 12Z"
            fill={['#ffc53b', '#8263f0', '#ff8596', '#68e2c8'][i % 4]}
            strokeWidth="1.35"
          />
        ))}
        <path d="M71 86V16H171V86H154V39H88V86Z" fill="#7e64e8" />
        <path d="M80 86V16H171V86H162V34H80Z" fill="#5944c9" />
        <path d="M88 86V39H154V86" fill="#fff8e8" />
        <path d="M93 86 108 42h27l15 44" stroke="none" fill="#fde3ac" />
        {[68, 151].map((x) => (
          <g key={x} transform={'translate(' + x + ' 74)'}>
            <rect width="23" height="12" rx="2.5" fill="#443284" />
            <path d="M4-23h14v13H4Z" fill="#ffbf36" />
            <path d="M9-19h4m-4 4h4" fill="none" />
          </g>
        ))}
        <rect x="64" y="9" width="115" height="29" rx="8" fill={ink} />
        <rect x="64" y="5" width="115" height="29" rx="8" fill="#6844dc" />
        <text
          x="115"
          y="24.5"
          letterSpacing="1"
          fontWeight="800"
          textAnchor="middle"
          fontSize="14"
          fill="white"
          stroke="none"
        >
          T-001
        </text>
        <path d="m78 13 2 5 5 1-4 3 1 5-4-3-5 3 1-5-4-3 6-1Z" fill="#ffcd42" strokeWidth="1.2" />
        <circle
          cx="160"
          cy="19"
          r="9"
          fill={accepted === undefined ? '#dfdaff' : accepted ? '#5ce8c3' : '#ff8996'}
        />
        {accepted === undefined ? (
          <circle cx="160" cy="19" r="2.2" fill={ink} />
        ) : accepted ? (
          <path d="m156 19 3 3 5-6" fill="none" strokeWidth="2.3" />
        ) : (
          <path d="m157 16 6 6m0-6-6 6" strokeWidth="2.3" />
        )}
        {person(state === 'kidist', false)}
        {person(state === 'friend', true)}
        <g transform="translate(186 52) rotate(-13)">
          <path
            d="M0 0h42v8a4 4 0 0 0 0 8v8H0v-8a4 4 0 0 0 0-8Z"
            fill={state === 'spent' ? '#ded8ec' : '#ffcb46'}
          />
          <path d="M28 1v22" strokeDasharray="3" strokeWidth="1.2" />
          <path d="M10 9h12m-12 5h7" strokeWidth="2.3" />
          {state === 'spent' && <path d="M3 22 39 2" stroke="#cc254a" strokeWidth="3" />}
        </g>
      </g>
    </svg>
  )
}
