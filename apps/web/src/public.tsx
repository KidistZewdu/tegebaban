import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Play,
  ChevronDown,
  Menu,
  Check,
  X,
  Quote,
  ArrowDown,
  MessagesSquare,
  RotateCcw,
} from 'lucide-react'
import {
  useApp,
  Brand,
  Language,
  Theme,
  Field,
  Intro,
  Send,
  val,
  DomainPicker,
  Portrait,
  type Preset,
  personRoles,
  model,
  run,
  domains,
} from './ui'

export function Landing() {
  const { go, t, lang, demo, busy } = useApp()
  const [domain, choose] = useState<Preset>('ticket'),
    [menu, toggle] = useState(false)
  function scroll(id: string) {
    toggle(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }
  const links = (
    <>
      <button onClick={() => scroll('how')}>{t('how')}</button>
      <details className="down">
        <summary>
          {t('scenarios')} <ChevronDown size={14} />
        </summary>
        <div>
          {domains.map((d) => (
            <button
              key={d}
              onClick={(e) => {
                choose(d)
                e.currentTarget.closest('details')!.open = false
                scroll('preview')
              }}
            >
              {model(d, lang).name}
            </button>
          ))}
        </div>
      </details>
      <button onClick={() => scroll('about')}>{t('about')}</button>
    </>
  )
  return (
    <div className="landing">
      <header className="mast">
        <div className="wrap row spread">
          <Brand />
          <nav>{links}</nav>
          <div className="row tools">
            <Language />
            <Theme />
            <i />
            <button className="plain" onClick={() => go('signin')}>
              {t('signin')}
            </button>
            <button className="btn primary" onClick={() => go('signup')}>
              {t('signup')}
              <ArrowUpRight size={17} />
            </button>
            <button
              className="mobile icon"
              aria-expanded={menu}
              aria-label={t('menu')}
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="popup">
            {links}
            <button onClick={() => go('signin')}>{t('signin')}</button>
            <button onClick={() => go('signup')}>{t('signup')}</button>
          </div>
        )}
      </header>
      <main>
        <section className="hero">
          <div className="heroStage">
            <div className="speaker left" aria-hidden="true" />
            <div className="speaker right" aria-hidden="true" />
            <div className="heroCopy">
              <h1>
                <span>{t('heroTop')}</span>
                <em>
                  {t('heroBottom')}
                  <svg
                    aria-hidden="true"
                    className="swoop"
                    viewBox="0 0 472 24"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M3 21C74 3 275 -6 450 7Q484 11 461 17C312 8 156 8 4 24Q-2 24 3 21Z"
                      fill="currentColor"
                    />
                  </svg>
                </em>
              </h1>
              <p>{t('heroBody')}</p>
              <div className="row">
                <button disabled={busy} className="btn primary large" onClick={() => demo()}>
                  {t('demo')}
                  <ArrowRight size={20} />
                </button>
                <button className="btn large" onClick={() => scroll('how')}>
                  <span className="play">
                    <Play size={11} fill="currentColor" />
                  </span>
                  {t('how')}
                </button>
              </div>
            </div>
            <button className="to-preview" onClick={() => scroll('preview')} aria-label={t('preview')}>
              <ArrowDown size={20} />
            </button>
          </div>
        </section>
        <Preview key={domain} domain={domain} choose={choose} />
        <section id="how" className="wrap more">
          <h2>{t('how')}</h2>
          <Intro />
        </section>
        <section id="about" className="wrap about">
          <div>
            <MessagesSquare size={40} aria-hidden="true" />
            <h2>
              Tegebaban <em>ተግባባን?</em>
            </h2>
            <p>{t('aboutText')}</p>
          </div>
          <button className="btn primary" onClick={() => go('signup')}>
            {t('signup')}
            <ArrowRight />
          </button>
        </section>
      </main>
      <footer className="wrap row spread">
        <Brand />
        <span>{t('motto')}</span>
      </footer>
    </div>
  )
}
function Preview({ domain, choose }: { domain: Preset; choose: (d: Preset) => void }) {
  const { t, lang, demo } = useApp()
  const m = model(domain, lang)
  const [index, select] = useState(domain === 'ticket' ? 1 : 0),
    [show, play] = useState(false)
  const path = m.scenarios[index].events
  const step = run(
    domain,
    m.rules.map((r) => r.id),
    path,
    lang,
  ).at(-1)!
  return (
    <section id="preview" className="preview wrap">
      <div className="row spread preview-title">
        <div>
          <div className="row live">
            <span className="pulse" /> {t('liveExample')}
          </div>
          <h2>“{m.requirement}”</h2>
        </div>
        <DomainPicker value={domain} onChange={choose} />
      </div>
      <div className="grid3">
        {m.rules.map((rule, i) => (
          <article className={'sample s' + i} key={rule.id}>
            <div className="row">
              <Portrait role={personRoles[i]} />
              <h3>{t(personRoles[i])}</h3>
              {i === 2 && <small>{t('preset')}</small>}
              <Quote className="quotation" size={26} aria-hidden="true" />
            </div>
            <p>{rule.description}</p>
            {show && (
              <div className={'result ' + (step.results[i].allowed ? 'good' : 'bad')}>
                <b>
                  {step.results[i].allowed ? <Check /> : <X />}
                  {t(step.results[i].allowed ? 'allow' : 'deny')}
                </b>
                {step.results[i].reason}
              </div>
            )}
          </article>
        ))}
      </div>
      <div className="row spread previewfoot">
        <div className="row">
          <select
            aria-label={t('scenario')}
            value={index}
            onChange={(e) => {
              select(+e.target.value)
              play(false)
            }}
          >
            {m.scenarios.map((s, i) => (
              <option key={i} value={i}>
                {s.name}
              </option>
            ))}
          </select>
          <button className="btn primary" onClick={() => play(!show)}>
            {show ? <RotateCcw /> : <Play />}
            {t(show ? 'reset' : 'try')}
          </button>
        </div>
        <button className="link" onClick={() => demo(domain)}>
          {t('openStudio')}
          <ArrowUpRight />
        </button>
      </div>
    </section>
  )
}
export function Auth({ invite }: { invite: string | null }) {
  const { page, go, lang, post, t, state, demo, busy } = useApp()
  const signup = page === 'signup',
    join = page === 'join'
  return (
    <main className="auth">
      <header className="row spread wrap">
        <Brand />
        <div className="row">
          <Language />
          <Theme />
        </div>
      </header>
      <div className="authbody wrap">
        <div className="art">
          <img alt="" src="/conversation.png" />
          <h2>{t('motto')}</h2>
        </div>
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            if (join) {
              const ok = await post('join', { token: invite! })
              if (ok) location.replace('/#project/' + ok.id)
              return
            }
            const creds = { email: val(f, 'email'), password: String(f.get('password')) }
            const result = signup
              ? await post('signup', { ...creds, name: val(f, 'name'), lang })
              : await post('signin', creds)
            if (result) go(invite ? 'join' : signup ? 'newProject' : 'dashboard')
          }}
        >
          {!invite && (
            <button type="button" className="link" onClick={() => go('home')}>
              <ArrowLeft />
              {t('home')}
            </button>
          )}
          <h1>{t(join ? 'join' : signup ? 'createAccount' : 'welcome')}</h1>
          {invite && <p>{join ? state.user?.email : t('invited')}</p>}
          {join ? (
            <>
              <Send label={t('join')} />
              <button
                type="button"
                className="link"
                onClick={async () => {
                  if (await post('logout', {})) location.replace(location.pathname + location.search)
                }}
              >
                {t('logout')}
              </button>
              <button type="button" className="link" onClick={() => location.replace('/')}>
                {t('cancel')}
              </button>
            </>
          ) : (
            <>
              {signup && (
                <Field label={t('name')}>
                  <input name="name" autoComplete="name" maxLength={80} required />
                </Field>
              )}
              <Field label={t('email')}>
                <input name="email" type="email" autoComplete="email" required />
              </Field>
              <Field label={t('password')}>
                <input
                  name="password"
                  type="password"
                  placeholder={t('passHint')}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  minLength={8}
                  required
                />
              </Field>
              <Send label={t(signup ? 'createAccount' : 'signin')} />
              <div className="row center">
                {t(signup ? 'hasAccount' : 'noAccount')}{' '}
                <button type="button" className="link" onClick={() => go(signup ? 'signin' : 'signup')}>
                  {t(signup ? 'signin' : 'signup')}
                </button>
              </div>
              {!invite && (
                <button className="btn" type="button" disabled={busy} onClick={() => demo()}>
                  {t('demo')}
                  <ArrowRight />
                </button>
              )}
            </>
          )}
        </form>
      </div>
    </main>
  )
}
