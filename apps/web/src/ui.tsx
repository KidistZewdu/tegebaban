import { createContext, useContext, type ReactNode } from 'react'
import {
  ChevronDown,
  Globe2,
  Moon,
  Sun,
  MessagesSquare,
  FilePenLine,
  Workflow,
  ListChecks,
  Users,
  Ticket,
  CalendarDays,
  Armchair,
  ShoppingBag,
  GraduationCap,
  Files,
} from 'lucide-react'
import type { State, Inputs, Project, Requirement, Role } from '../../../packages/shared/api'
import { type Preset, type Lang, domains, model } from '../../../packages/simulation-engine'
import { langs, names } from '../../../packages/translations'
export * from '../../../packages/simulation-engine'
export { langs, names }
export type { State, Inputs, Project, Requirement, Role }
export type Reply = { ok: true; id?: number; token?: string }
export interface Context {
  state: State
  lang: Lang
  page: string
  t: (key: string) => string
  setLang: (lang: Lang) => void
  go: (page: string, p?: number, r?: number) => void
  post: <K extends keyof Inputs>(
    action: K,
    data: Inputs[K],
    message?: string,
  ) => Promise<Reply | undefined>
  download: (data: Inputs['report']) => Promise<void>
  busy: boolean
  dark: boolean
  toggle: () => void
  toast: (key: string) => void
  p?: Project
  r?: Requirement
  demo: (domain?: Preset) => void
}
export const AppContext = createContext<Context>(null!)
export function useApp() {
  return useContext(AppContext)
}
export function val(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}
export function date(at: string, lang: Lang) {
  return new Date(at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
}
export function manage(p: Project) {
  return ['admin', 'manager'].includes(p.role)
}
export function Brand() {
  const { go, state } = useApp()
  return (
    <button className="brand" onClick={() => go(state.user ? 'dashboard' : 'home')}>
      <img width="41" src="/mark.svg" alt="" />
      Tegebaban
    </button>
  )
}
export function Theme() {
  const { dark, toggle, t } = useApp()
  return (
    <button type="button" className="icon" onClick={toggle} title={t('theme')} aria-label={t('theme')}>
      {dark ? <Sun /> : <Moon />}
    </button>
  )
}
export function Language({ value, onChange }: { value?: Lang; onChange?: (l: Lang) => void }) {
  const { t, lang, setLang } = useApp()
  return (
    <label className="language">
      <Globe2 />
      <span>{names[value ?? lang]}</span>
      <ChevronDown size={14} />
      <select
        aria-label={t('language')}
        value={value ?? lang}
        onChange={(e) => (onChange ?? setLang)(e.target.value as Lang)}
      >
        {langs.map((l) => (
          <option key={l} value={l}>
            {names[l]}
          </option>
        ))}
      </select>
    </label>
  )
}
export function DomainPicker({ value, onChange }: { value: Preset; onChange: (d: Preset) => void }) {
  const { t, lang } = useApp()
  const Icon = {
    ticket: Ticket,
    appointment: CalendarDays,
    seat: Armchair,
    order: ShoppingBag,
    course: GraduationCap,
    file: Files,
  }[value]
  return (
    <label className="language picker">
      <Icon />
      <span>{model(value, lang).name}</span>
      <ChevronDown size={16} />
      <select aria-label={t('domain')} value={value} onChange={(e) => onChange(e.target.value as Preset)}>
        {domains.map((d) => (
          <option key={d} value={d}>
            {model(d, lang).name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Portrait({ role }: { role: Role }) {
  const character = ['client', 'developer', 'ai'].includes(role)
  return (
    <span aria-hidden="true" className={'portrait ' + role + (character ? ' illustrated' : '')}>
      {!character && <Users size={22} />}
    </span>
  )
}
export function Pill({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={'pill ' + tone}>{children}</span>
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Head({ title, children, sub }: { title: string; children?: ReactNode; sub?: string }) {
  return (
    <div className="row spread heading">
      <div>
        {sub && <div className="overline">{sub}</div>}
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  )
}
export function Send({
  label,
  children,
  secondary,
  disabled,
}: {
  label: string
  children?: ReactNode
  secondary?: boolean
  disabled?: boolean
}) {
  const { busy } = useApp()
  return (
    <button disabled={busy || disabled} className={secondary ? 'btn' : 'btn primary'} type="submit">
      {children}
      {label}
    </button>
  )
}
export function Intro() {
  const { t } = useApp()
  return (
    <div className="steps">
      {[FilePenLine, MessagesSquare, Workflow, ListChecks].map((Icon, i) => {
        const n = i + 1
        return (
          <article key={n}>
            <div className="number">
              <Icon size={22} />
              <span>0{n}</span>
            </div>
            <h3>{t('step' + n)}</h3>
            <p>{t('ex' + n)}</p>
          </article>
        )
      })}
    </div>
  )
}
export const personRoles = ['client', 'developer', 'ai'] as const
export function reqText(r: Requirement, lang: Lang) {
  return r.translations.find((x) => x.lang === lang && x.answerId === null)?.text || r.text
}
export function target(r: Requirement) {
  return { requirementId: r.id, version: r.version }
}
