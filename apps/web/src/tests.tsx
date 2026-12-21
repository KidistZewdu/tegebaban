import { useState } from 'react'
import { ArrowRight, Download, Play, ListChecks, FileText, Check } from 'lucide-react'
import type { TestCase } from '../../../packages/shared/api'
import { checkTicket } from '../../../packages/simulation-engine/ticketCheck'
import {
  useApp,
  langs,
  type Project,
  type Requirement,
  type Lang,
  Field,
  Head,
  Send,
  Language,
  Pill,
  manage,
  run,
  generateTests,
  val,
  reqText,
} from './ui'

const formats = ['pdf', 'docx', 'csv', 'json', 'xlsx', 'feature']
function formatName(f: string) {
  return f === 'feature' ? 'Gherkin (.feature)' : f.toUpperCase()
}
export function Reports({ project: p }: { project: Project }) {
  const { t, lang, download } = useApp(),
    [kind, choose] = useState('srs'),
    [language, set] = useState<Lang>()
  return (
    <>
      <Head title={t('reports')} sub={p.name} />
      <div className="split">
        <div className="grid2">
          {[
            'srs',
            'conflicts',
            'agreement',
            'acceptance',
            'tests',
            'traceability',
            'security',
            'summary',
          ].map((k) => (
            <button
              key={k}
              className={'row choice ' + (k === kind ? 'picked' : '')}
              onClick={() => choose(k)}
            >
              <FileText />
              {t(k === 'security' ? 'securityReview' : k)}
              {k === kind && <Check />}
            </button>
          ))}
        </div>
        <form
          className="stack panel"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            download({
              projectId: p.id,
              requirementId: +val(f, 'req') || undefined,
              lang: language || lang,
              extraLangs: f.has('all') && ['pdf', 'docx'].includes(val(f, 'format')) ? langs : undefined,
              kind,
              format: val(f, 'format'),
            })
          }}
        >
          <h2>{t('report')}</h2>
          <Field label={t('requirement')}>
            <select name="req">
              <option value="">{t('all')}</option>
              {p.requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  REQ-{r.id} · {reqText(r, lang)}
                </option>
              ))}
            </select>
          </Field>
          <div className="row spread">
            {t('language')}
            <Language value={language || lang} onChange={set} />
          </div>
          <Field label={t('format')}>
            <select name="format">
              {formats
                .filter((f) => f !== 'feature' || kind === 'tests' || kind === 'acceptance')
                .map((f) => (
                  <option key={f} value={f}>
                    {formatName(f)}
                  </option>
                ))}
            </select>
          </Field>
          <label>
            <input type="checkbox" name="all" />
            {t('all')} · PDF / DOCX
          </label>
          <Send label={t('download')}>
            <Download />
          </Send>
        </form>
      </div>
    </>
  )
}
export function Tests({ project: p, req: r }: { project: Project; req: Requirement }) {
  const { t, lang, download, go, post } = useApp()
  const [ran, set] = useState(false)
  const canEdit = manage(p) || p.role === 'qa'
  function testResult(test: TestCase) {
    const d = r.decisions.find((d) => d.id === test.decisionId)
    if (!d || d.status !== 'approved' || test.edited || test.status === 'review') return 'manual'
    const allowed =
      r.domain === 'ticket'
        ? checkTicket(d.ruleId, test.events)
        : run(r.domain, [d.ruleId], test.events).at(-1)?.results[0].allowed
    return allowed === test.allowed ? 'pass' : 'fail'
  }
  return (
    <>
      {!r.tests.length ? (
        <div className="stack panel">
          <ListChecks />
          <p>{t('generateHint')}</p>
          <button
            className="link"
            onClick={() => go(r.status === 'collecting' ? 'room' : 'resolution', p.id, r.id)}
          >
            {t('next')}
            <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <div className="row spread">
            <button className="btn primary" onClick={() => set(true)}>
              <Play />
              {t('runTests')}
            </button>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                download({
                  projectId: p.id,
                  requirementId: r.id,
                  kind: 'tests',
                  format: val(new FormData(e.currentTarget), 'format'),
                  lang,
                })
              }}
            >
              <select aria-label={t('format')} name="format" defaultValue="feature">
                {formats.map((f) => (
                  <option key={f} value={f}>
                    {formatName(f)}
                  </option>
                ))}
              </select>
              <Send label={t('download')} secondary>
                <Download />
              </Send>
            </form>
          </div>
          {ran && (
            <div className="notice">
              {t('pass')} · {r.tests.filter((v) => testResult(v) === 'pass').length} / {r.tests.length} ·{' '}
              {t(r.domain === 'ticket' ? 'ticketCheck' : 'modelCheck')}
            </div>
          )}
          {r.tests.map((test) => {
            const result = testResult(test)
            const d = r.decisions.find((d) => d.id === test.decisionId)!
            const view =
              (!test.edited &&
                test.version === r.version &&
                generateTests(r.domain, d.ruleId, lang).find(
                  (v) => v.events.join() === test.events.join(),
                )) ||
              test
            return (
              <details className="panel test" key={test.id}>
                <summary>
                  <div>
                    <small>
                      TC-{test.id} · REQ-{r.id} · v{test.version} · {t(test.category)} ·{' '}
                      {t(test.priority)}
                    </small>
                    <h3>{view.title}</h3>
                  </div>
                  <Pill tone={test.status === 'review' ? 'warm' : ''}>{t(test.status)}</Pill>
                  {ran && (
                    <Pill tone={result === 'pass' ? 'good' : result === 'fail' ? 'bad' : 'warm'}>
                      {t(result)}
                    </Pill>
                  )}
                </summary>
                <div className="stack">
                  <div className="notice">
                    <b>Given</b> {view.preconditions} · {view.data}
                    <br />
                    <b>When</b> {view.steps}
                    <br />
                    <b>Then</b> {view.expected}
                  </div>
                  {canEdit && test.status !== 'review' && (
                    <details>
                      <summary>
                        {t('test')} · {t('original')}
                      </summary>
                      <form
                        className="stack"
                        onSubmit={async (e) => {
                          e.preventDefault()
                          const f = new FormData(e.currentTarget)
                          if (
                            await post(
                              'test',
                              {
                                id: test.id,
                                title: val(f, 'title'),
                                preconditions: val(f, 'preconditions'),
                                steps: val(f, 'steps'),
                                data: val(f, 'data'),
                                expected: val(f, 'expected'),
                                priority: val(f, 'priority'),
                                status: val(f, 'status') as TestCase['status'],
                              },
                              'saved',
                            )
                          )
                            set(false)
                        }}
                      >
                        {(['title', 'preconditions', 'steps', 'data', 'expected'] as const).map((k) => (
                          <Field key={k} label={t(k)}>
                            <textarea name={k} required defaultValue={test[k]} maxLength={6000} />
                          </Field>
                        ))}
                        <div className="grid2">
                          {(['priority', 'status'] as const).map((k) => (
                            <Field key={k} label={t(k)}>
                              <select name={k} defaultValue={test[k]}>
                                {(k === 'priority'
                                  ? ['Low', 'Medium', 'High']
                                  : ['draft', 'reviewed']
                                ).map((v) => (
                                  <option value={v} key={v}>
                                    {t(v)}
                                  </option>
                                ))}
                              </select>
                            </Field>
                          ))}
                        </div>
                        <Send label={t('save')} />
                      </form>
                    </details>
                  )}
                </div>
              </details>
            )
          })}
        </>
      )}
    </>
  )
}
