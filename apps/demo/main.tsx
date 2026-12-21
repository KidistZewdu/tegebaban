import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Armchair,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CirclePlay,
  Download,
  Files,
  GitFork,
  Github,
  Globe2,
  GraduationCap,
  ListChecks,
  Pause,
  Route,
  RotateCcw,
  ShoppingBag,
  Ticket,
  X,
} from 'lucide-react'
import {
  domains,
  generateTests,
  model,
  run,
  shortest,
  type Lang,
  type Preset,
} from '../../packages/simulation-engine'
import { dictionary, langs, names } from '../../packages/translations'
import mark from '../web/public/mark.svg'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-400.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-700.css'
import './demo.css'

const icons = {
  ticket: Ticket,
  appointment: CalendarDays,
  seat: Armchair,
  order: ShoppingBag,
  course: GraduationCap,
  file: Files,
}
const repo = 'https://github.com/KidistZewdu/tegebaban'

function Demo() {
  const [lang, setLang] = useState<Lang>('en')
  const [domain, setDomain] = useState<Preset>('ticket')
  const t = dictionary(lang)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return (
    <>
      <header>
        <div className="wrap toolbar">
          <div className="brand">
            <img alt="" src={mark} width="37" height="34" />
            Tegebaban
          </div>
          <a href="./tegebaban.mp4" className="watch" aria-label="Watch the 30-second demo">
            <CirclePlay />
            0:30
          </a>
          <a href={repo} aria-label="GitHub" title="GitHub">
            <Github />
            <span>GitHub</span>
          </a>
          <label className="locale">
            <Globe2 />
            <select
              aria-label={t('language')}
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {langs.map((l) => (
                <option key={l} value={l}>
                  {names[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="wrap">
        <nav aria-label={t('domain')}>
          {domains.map((d) => {
            const Icon = icons[d]
            return (
              <button key={d} aria-pressed={domain === d} onClick={() => setDomain(d)}>
                <Icon />
                {model(d, lang).name}
              </button>
            )
          })}
        </nav>
        <Simulation key={domain} domain={domain} lang={lang} />
      </main>
      <footer className="wrap">
        <span>Tegebaban · {t('demoMode')}</span>
        <a href={repo + '#readme'}>
          README <ArrowRight />
        </a>
      </footer>
    </>
  )
}

function Simulation({ domain, lang }: { domain: Preset; lang: Lang }) {
  const t = dictionary(lang)
  const m = model(domain, lang)
  const rules = m.rules.map((r) => r.id)
  // Start on an example where the alternatives visibly disagree.
  const [index, setIndex] = useState(() =>
    m.scenarios.findIndex((s) => run(domain, rules, s.events).at(-1)?.diverged),
  )
  const path = shortest(domain, rules)
  const events = index === -1 ? path! : m.scenarios[index].events
  const [cursor, setCursor] = useState(events.length - 1)
  const [playing, play] = useState(false)
  const [choice, choose] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const current = run(domain, rules, events, lang)[cursor]
  const tests = generateTests(domain, rules[choice], lang)
  const Icon = icons[domain]

  function jump(n: number) {
    play(false)
    setCursor(n)
  }
  function select(n: number) {
    setIndex(n)
    jump((n === -1 ? path! : m.scenarios[n].events).length - 1)
  }
  useEffect(() => {
    if (!playing) return
    if (cursor >= events.length - 1) {
      play(false)
      return
    }
    const timer = window.setTimeout(() => setCursor((c) => c + 1), 1200)
    return () => window.clearTimeout(timer)
  }, [playing, cursor, events.length])
  function download() {
    const report = { domain, lang, requirement: m.requirement, rule: m.rules[choice], tests }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'tegebaban-' + domain + '-' + rules[choice] + '-' + lang + '.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  return (
    <>
      <section className="hero">
        <div className="eyebrow">
          <span />
          {t('live')} <b>/</b> {t('requirement')}
        </div>
        <h1>{m.requirement}</h1>
        <p>{m.question}</p>
        <div className="pass" aria-hidden="true">
          <Icon />
          <i />
        </div>
      </section>
      <section className="board">
        <div className="controls">
          <label>
            {t('scenario')}
            <select value={index} onChange={(e) => select(+e.target.value)}>
              {index === -1 && <option value="-1">{t('path')}</option>}
              {m.scenarios.map((s, i) => (
                <option key={i} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={!path} onClick={() => select(-1)}>
            <Route />
            {t('shortest')}
          </button>
        </div>
        <div className="timeline">
          <div className="sequence" role="group" aria-label={t('timeline')}>
            {events.map((id, i) => (
              <div className="item" key={i}>
                {i > 0 && <ChevronRight />}
                <button onClick={() => jump(i)} aria-current={cursor === i ? 'step' : undefined}>
                  <span>{i + 1}</span>
                  {m.events.find((e) => e.id === id)?.label}
                </button>
              </div>
            ))}
          </div>
          {events.length > 1 && (
            <button
              className="link"
              onClick={() => {
                if (!playing && cursor === events.length - 1) setCursor(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : <RotateCcw />}
              {t(playing ? 'pause' : 'replay')}
            </button>
          )}
        </div>
      </section>
      <div aria-live="polite">
        <div className="results">
          <h2>{t('behavior')}</h2>
          <span className={current.diverged ? 'split' : 'good'}>
            <GitFork />
            {t(current.diverged ? 'different' : 'same')}
          </span>
        </div>
        <div className="rules">
          {m.rules.map((rule, i) => {
            const result = current.results[i]
            return (
              <article key={rule.id}>
                <h3>
                  <span>{'ABC'[i]}</span>
                  {rule.label}
                </h3>
                <p>{rule.description}</p>
                <div className={'verdict ' + (result.allowed ? 'good' : 'bad')}>
                  <strong>
                    {result.allowed ? <Check /> : <X />}
                    {t(result.allowed ? 'allow' : 'deny')}
                  </strong>
                  <p>{result.reason}</p>
                </div>
                <button
                  className="link"
                  onClick={() => {
                    play(false)
                    choose(i)
                    dialog.current?.showModal()
                    dialog.current?.scrollTo(0, 0)
                  }}
                >
                  <ListChecks />
                  {t('tests')} <ArrowRight />
                </button>
              </article>
            )
          })}
        </div>
      </div>
      <dialog ref={dialog} aria-labelledby="title">
        <div className="dialogHead">
          <h2 id="title">
            {t('tests')} · {m.rules[choice].label}
          </h2>
          <button aria-label={t('close')} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <div className="exports">
          <span>
            {m.name} · {tests.length} {t('tests').toLocaleLowerCase(lang)}
          </span>
          <button className="primary" onClick={download}>
            <Download />
            {t('download')} JSON
          </button>
        </div>
        {tests.map((test, i) => (
          <section key={i} className="case">
            <h3>
              {i + 1}. {test.title}
            </h3>
            <p>{test.steps}</p>
            <strong className={test.allowed ? 'good' : 'bad'}>{test.expected}</strong>
          </section>
        ))}
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
