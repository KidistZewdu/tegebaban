import { useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleDot,
  GitFork,
  LayoutGrid,
  ListTree,
  PencilRuler,
  Plus,
  Route,
  Sparkles,
  X,
  RotateCcw,
  BookOpen,
  MousePointerClick,
} from 'lucide-react'
import {
  model,
  isCustomModel,
  run,
  shortest,
  type CustomModel,
  type Lang,
  useApp,
  Field,
  Language,
  Pill,
} from './ui'
import { dictionary } from '../../../packages/translations'
import { draftModel, removeState, trimModel, type Draft } from '../../../packages/shared/draft'
import './builder.css'

export function ModelChooser({ custom, select }: { custom: boolean; select: (v: boolean) => void }) {
  const { t } = useApp()
  return (
    <div className="modelSwitch" role="group" aria-label={t('domain')}>
      <button type="button" aria-pressed={!custom} onClick={() => select(false)}>
        <LayoutGrid />
        {t('builtIn')}
      </button>
      <button type="button" aria-pressed={custom} onClick={() => select(true)}>
        <PencilRuler />
        {t('buildOwn')}
      </button>
    </div>
  )
}

type Props = {
  value?: Draft
  set: (draft: Draft) => void
  text: string
  write: (text: string) => void
  source: Lang
  setSource: (lang: Lang) => void
  reviewed: boolean
  review: (v: boolean) => void
}
export function DraftEditor({ value, set, text, write, source, setSource, reviewed, review }: Props) {
  const { t } = useApp()
  const ts = dictionary(source)
  const example = ts('examplePath') + '\n' + ts('returnPath')
  const [prev, keep] = useState<Draft>()
  const [generation, bump] = useState(0)
  const verified = value && trimModel(value.domain)
  const valid = isCustomModel(verified)
  function create() {
    keep(value)
    set(draftModel(text, source))
    bump(generation + 1)
  }
  return (
    <>
      <div className="row spread">
        <h2 className="row">
          <GitFork />
          {t('customModel')}
        </h2>
        <Language value={source} onChange={setSource} />
      </div>
      <div className="modelIntro">
        <div className="row spread">
          <b>{t('requirement')}</b>
          {!text.trim() && (
            <button type="button" className="link" onClick={() => write(example)}>
              <BookOpen />
              {t('tryExample')}
            </button>
          )}
        </div>
        <textarea
          aria-label={t('requirement')}
          name="text"
          value={text}
          onChange={(e) => write(e.target.value)}
          rows={3}
          required
          maxLength={6000}
          placeholder={example}
        />
        <small>
          {t('draftTip')} <b>{t('draftFormat')}</b>
        </small>
        <div className="row">
          <button
            type="button"
            className={'btn ' + (value ? '' : 'primary')}
            onClick={create}
            disabled={!text.trim()}
          >
            <Sparkles />
            {t(value ? 'replaceDraft' : 'draftRules')}
          </button>
          {prev && (
            <button
              type="button"
              className="link"
              onClick={() => {
                set(prev)
                keep(undefined)
                bump(generation + 1)
              }}
            >
              <RotateCcw />
              {t('restore')}
            </button>
          )}
        </div>
      </div>
      {value && (
        <>
          {value.source !== 'saved' && (
            <div role="status" className={value.source === 'manual' ? 'notice' : 'draftNote'}>
              <b>{t('localDraft')}</b> · {t(value.source + 'Draft')}
            </div>
          )}
          <GridEditor key={generation} d={value.domain} change={(domain) => set({ ...value, domain })} />
          {valid ? (
            <Preview key={JSON.stringify(verified.events)} d={verified} />
          ) : (
            <div className="notice" role="alert">
              {t('invalidDraft')}
            </div>
          )}
          <label className={'modelConfirm' + (reviewed ? ' checked' : '')}>
            <input
              checked={reviewed}
              type="checkbox"
              disabled={!valid}
              required
              onChange={(e) => review(e.target.checked)}
            />
            {t('modelConfirm')}
          </label>
        </>
      )}
    </>
  )
}

function GridEditor({ d, change }: { d: CustomModel; change: (model: CustomModel) => void }) {
  const { t } = useApp()
  const [active, focus] = useState(0)
  const modify = (fn: (m: CustomModel) => void) => {
    const copy = structuredClone(d)
    fn(copy)
    change(copy)
  }
  const addState = () => {
    modify((m) => {
      m.states.push('')
      for (const r of m.rules) r.cells.push(m.events.map(() => -1))
    })
    focus(d.states.length)
  }
  const addAction = () =>
    modify((m) => {
      m.events.push({ actor: '', action: '' })
      for (const r of m.rules) for (const row of r.cells) row.push(-1)
    })
  const remove = (name: string, action: () => void) => (
    <button
      type="button"
      className="icon removeItem"
      aria-label={t('removeItem') + ' · ' + name}
      onClick={action}
    >
      <X size={15} />
    </button>
  )
  const title = (i: number) => d.states[i] || t('state') + ' ' + (i + 1)
  const ruleName = (i: number) => d.rules[i].label || t('ruleLabel') + ' ' + (i + 1)
  const diff = (s: number, e: number) => d.rules.some((r) => r.cells[s][e] !== d.rules[0].cells[s][e])
  return (
    <>
      <Field label={t('modelName')}>
        <input
          value={d.name}
          onChange={(e) => modify((m) => (m.name = e.target.value))}
          maxLength={60}
          required
        />
      </Field>
      <div className="modelInputs">
        <section>
          <div className="row spread">
            <h3>
              {t('states')} <small>{d.states.length} / 6</small>
            </h3>
            <button className="link" type="button" onClick={addState} disabled={d.states.length === 6}>
              <Plus />
              {t('state')}
            </button>
          </div>
          {d.states.map((s, i) => (
            <div key={i} className="stateInput">
              <span>{i + 1}</span>
              <input
                required
                aria-label={i ? t('state') + ' ' + (i + 1) : t('initial')}
                placeholder={i ? t('state') : t('initial')}
                maxLength={40}
                value={s}
                onChange={(e) => modify((m) => (m.states[i] = e.target.value))}
              />
              {i === 0 ? (
                <CircleDot size={16} aria-label={t('initial')} />
              ) : (
                d.states.length > 2 &&
                remove(s, () => {
                  change(removeState(d, i))
                  focus(i === active ? 0 : active > i ? active - 1 : active)
                })
              )}
            </div>
          ))}
          <small>
            {t('initial')} · {title(0)}
          </small>
        </section>
        <section>
          <div className="row spread">
            <h3>
              {t('actions')} <small>{d.events.length} / 6</small>
            </h3>
            <button type="button" className="link" onClick={addAction} disabled={d.events.length === 6}>
              <Plus />
              {t('event')}
            </button>
          </div>
          {d.events.map((v, i) => (
            <div key={i} className="eventInput">
              {(['actor', 'action'] as const).map((key) => (
                <input
                  key={key}
                  aria-label={t(key) + ' ' + (i + 1)}
                  value={v[key]}
                  maxLength={40}
                  placeholder={t(key)}
                  required
                  onChange={(e) => modify((m) => (m.events[i][key] = e.target.value))}
                />
              ))}
              {d.events.length > 1 &&
                remove(v.actor + ' · ' + v.action, () =>
                  modify((m) => {
                    m.events.splice(i, 1)
                    for (const r of m.rules) for (const row of r.cells) row.splice(i, 1)
                  }),
                )}
            </div>
          ))}
          <small>
            {t('actor')} <ArrowRight size={13} /> {t('action')}
          </small>
        </section>
      </div>
      <section className="modelRules">
        <div className="row spread">
          <h3 className="row">
            <ListTree />
            {t('behavior')}
          </h3>
          <button
            type="button"
            className="link"
            disabled={d.rules.length === 4}
            onClick={() =>
              modify((m) => m.rules.push({ label: '', cells: structuredClone(m.rules[0].cells) }))
            }
          >
            <Plus />
            {t('addRule')}
          </button>
        </div>
        <p>{t('cellHint')}</p>
        <div className="stateSwitch" role="group" aria-label={t('state')}>
          {d.states.map((s, i) => (
            <button key={i} type="button" aria-pressed={active === i} onClick={() => focus(i)}>
              <span>{i + 1}</span>
              {title(i)}
              {d.events.some((_, e) => diff(i, e)) && (
                <i title={t('different')} aria-label={t('different')} />
              )}
            </button>
          ))}
        </div>
        <div className="ruleInputs">
          {d.rules.map((r, i) => (
            <article key={i}>
              <div className="ruleHead">
                <span>{String.fromCharCode(65 + i)}</span>
                <input
                  value={r.label}
                  required
                  maxLength={40}
                  onChange={(e) => modify((m) => (m.rules[i].label = e.target.value))}
                  aria-label={t('ruleLabel') + ' ' + (i + 1)}
                  placeholder={t('ruleLabel')}
                />
                {d.rules.length > 2 && remove(ruleName(i), () => modify((m) => m.rules.splice(i, 1)))}
              </div>
              {d.events.map(({ actor, action }, e) => {
                const cell = r.cells[active][e]
                return (
                  <label key={e} className="cell">
                    <span>
                      {actor} · {action} {diff(active, e) && <i title={t('different')} />}
                    </span>
                    <select
                      aria-label={[ruleName(i), title(active), actor, action].join(' · ')}
                      className={cell < 0 ? 'blockEvent' : 'allowEvent'}
                      value={cell}
                      onChange={(ev) =>
                        modify((m) => (m.rules[i].cells[active][e] = Number(ev.target.value)))
                      }
                    >
                      <option value={-1}>{t('deny')}</option>
                      {d.states.map((_, s) => (
                        <option key={s} value={s}>
                          {t('allow')} → {title(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </article>
          ))}
        </div>
      </section>
    </>
  )
}

function Preview({ d }: { d: CustomModel }) {
  const { t, lang } = useApp()
  const m = model(d, lang)
  const ids = m.rules.map((r) => r.id)
  const witness = shortest(d, ids)
  const [history, set] = useState<string[] | null>(null)
  const actions = history ?? witness ?? []
  const last = run(d, ids, actions, lang).at(-1)
  return (
    <section className="modelPreview">
      <div className="row spread">
        <h3 className="row">
          <Route />
          {t(history ? 'live' : 'path')}
        </h3>
        {history && (
          <button className="link" type="button" onClick={() => set(null)}>
            {t('shortest')}
          </button>
        )}
      </div>
      <div className="stepsLine" aria-live="polite">
        {!witness && !history
          ? t('agree')
          : actions.length === 0
            ? m.initial
            : actions.map((a) => m.events.find((e) => e.id === a)!.label).join(' → ')}
      </div>
      <div className="previewResults">
        {m.rules.map((r, i) => {
          const result = last?.results[i]
          return (
            <div key={r.id}>
              <b>{r.label}</b>
              {result && (
                <Pill tone={result.allowed ? 'good' : 'bad'}>
                  {result.allowed ? <Check size={14} /> : <X size={14} />}
                  {t(result.allowed ? 'allow' : 'deny')}
                </Pill>
              )}
              <small>{result?.state ?? m.initial}</small>
            </div>
          )
        })}
      </div>
      <div className="row">
        {m.events.map((e) => (
          <button
            type="button"
            className="btn"
            key={e.id}
            disabled={actions.length >= 16}
            onClick={() => set([...actions, e.id])}
          >
            <MousePointerClick />
            {e.label}
          </button>
        ))}
        <button type="button" className="link" onClick={() => set([])}>
          <RotateCcw size={15} />
          {t('reset')}
        </button>
      </div>
    </section>
  )
}
