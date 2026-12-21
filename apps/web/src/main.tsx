import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-400.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-700.css'
import './style.css'
import './landing.css'
import './studio.css'
import { dictionary } from '../../../packages/translations'
import { AppContext, type Context, type State, type Lang, type Inputs, type Reply, langs } from './ui'
import { Landing, Auth } from './public'
import { Workspace } from './workspace'
import { X, LoaderCircle } from 'lucide-react'
const invite = new URLSearchParams(location.search).get('invite')
const initial: State = { user: null, projects: [], audit: [], notifications: [], aiEnabled: false }
const route = () => location.hash.slice(1).split('/')
const saved = localStorage.getItem('language') as Lang
function App() {
  const [loc, setLoc] = useState(route),
    [data, setData] = useState(initial),
    [ready, setReady] = useState(false)
  const [lang, chooseLang] = useState<Lang>(langs.includes(saved) ? saved : 'en')
  const [busy, working] = useState(false),
    [notice, toast] = useState(''),
    [dark, setTheme] = useState(localStorage.getItem('theme') === 'dark')
  const t = dictionary(lang)
  const seq = useRef(0),
    lock = useRef(false)
  const refresh = useCallback(async (syncLanguage = false) => {
    const id = ++seq.current
    try {
      const res = await fetch('/api/state', { cache: 'no-store' })
      if (!res.ok) throw Error()
      const next: State = await res.json()
      if (seq.current === id) {
        setData(next)
        if (syncLanguage && next.user) chooseLang(next.user.lang)
      }
      return next
    } catch {
      toast('error')
    } finally {
      setReady(true)
    }
  }, [])
  useEffect(() => {
    refresh(true)
    const listener = () => {
      setLoc(route())
      window.scrollTo(0, 0)
    }
    function syncSession(e: StorageEvent) {
      if (e.key === 'session-change') {
        setData(initial)
        refresh(true)
      }
    }
    window.addEventListener('storage', syncSession)
    window.addEventListener('hashchange', listener)
    return () => {
      window.removeEventListener('hashchange', listener)
      window.removeEventListener('storage', syncSession)
    }
  }, [refresh])
  useEffect(() => {
    if (!data.user) return
    const stream = new EventSource('/api/events')
    const sync = () => {
      if (!lock.current && !document.hidden) refresh()
    }
    stream.onmessage = sync
    document.addEventListener('visibilitychange', sync)
    // Resynchronize after missed events, proxy timeouts, or a sleeping tab.
    const timer = setInterval(sync, 45000)
    return () => {
      stream.close()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [data.user?.id, refresh])
  useEffect(() => {
    document.documentElement.lang = lang
    localStorage.setItem('language', lang)
  }, [lang])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    if (notice) {
      const time = setTimeout(() => toast(''), 4500)
      return () => clearTimeout(time)
    }
  }, [notice])
  const [view, pid, rid] = loc
  const p = data.projects.find((item) => item.id === Number(pid)) ?? data.projects[0],
    r = p?.requirements.find((item) => item.id === Number(rid)) ?? p?.requirements[0]
  const page = data.user
    ? invite
      ? 'join'
      : !view || ['home', 'signup', 'signin', 'join'].includes(view)
        ? 'dashboard'
        : view
    : view === 'signup'
      ? 'signup'
      : view === 'signin' || invite
        ? 'signin'
        : 'home'
  const go: Context['go'] = (page, projectId, requirementId) => {
    const next = [page, projectId, requirementId].filter(Boolean).join('/')
    location.hash = next
    setLoc(route())
    window.scrollTo(0, 0)
  }
  async function request(
    action: keyof Inputs,
    body: unknown,
    message?: string,
  ): Promise<Reply | undefined> {
    if (lock.current) return
    lock.current = true
    working(true)
    toast('')
    seq.current++
    try {
      const res = await fetch('/api/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const reason = await res.json().catch(() => ({ error: 'serverError' }))
        toast(reason.error || 'serverError')
        if (res.status === 401) setData(initial)
        if ([401, 409].includes(res.status)) await refresh()
        return
      }
      let result: Reply = { ok: true }
      if (action === 'report') {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(await res.blob())
        link.download =
          res.headers.get('content-disposition')?.match(/filename="?([^";]+)/i)?.[1] ||
          'Tegebaban.' + (body as Inputs['report']).format
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      } else result = await res.json()
      if (action === 'logout') setData(initial)
      if (['logout', 'signin', 'signup', 'demo'].includes(action))
        localStorage.setItem('session-change', Date.now().toString())
      const next = await refresh(['signin', 'signup', 'profile'].includes(action))
      if (message) toast(message)
      if (action === 'demo' && next?.projects[0]) {
        const project = next.projects[0]
        go('studio', project.id, project.requirements.find((q) => q.domain === demoDomain.current)?.id)
      }
      return result
    } catch {
      toast('error')
    } finally {
      lock.current = false
      working(false)
    }
  }
  const demoDomain = useRef<Parameters<Context['demo']>[0]>('ticket')
  const context: Context = {
    page,
    t,
    lang,
    state: data,
    p,
    r,
    busy,
    dark,
    toast,
    go,
    post: request,
    download: async (body) => {
      await request('report', body)
    },
    toggle: () => setTheme((v) => !v),
    setLang: (l) => {
      if (busy) return
      chooseLang(l)
      if (data.user) request('profile', { lang: l })
    },
    demo: (domain = 'ticket') => {
      demoDomain.current = domain
      request('demo', { lang })
    },
  }
  return (
    <AppContext.Provider value={context}>
      {busy && <div className="busy" role="progressbar" />}
      {!ready ? (
        <div className="loading">
          <LoaderCircle />
        </div>
      ) : page === 'home' ? (
        <Landing />
      ) : !data.user || invite ? (
        <Auth invite={invite} />
      ) : (
        <Workspace />
      )}
      {notice && (
        <div role="status" className="toast">
          {t(notice)}
          <button className="icon" aria-label={t('close')} onClick={() => toast('')}>
            <X />
          </button>
        </div>
      )}
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
