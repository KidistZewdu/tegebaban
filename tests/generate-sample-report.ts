// Run from the repository root with node --import tsx tests/generate-sample-report.ts
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Store } from '../apps/api/store'
import { Workflow } from '../apps/api/workflow'
import { renderReport } from '../packages/report-generator/index'

const destination = new URL('../docs/ticket-conflict.pdf', import.meta.url)
const store = new Store(':memory:')
try {
  const owner = store.transaction(() => new Workflow(store).seed('en', true))
  const [project] = store.state(owner, false).projects
  const ticket = project.requirements.find((r) => r.domain === 'ticket')
  if (!ticket?.conflict || ticket.shortest?.join(',') !== 'friend') {
    throw new Error('The ticket fixture no longer demonstrates a friend entering first.')
  }
  const { file } = await renderReport({ ...project, requirements: [ticket] }, 'conflicts', 'pdf', 'en', [
    'am',
    'om',
    'ti',
  ])
  await writeFile(destination, file)
  console.log('Created', fileURLToPath(destination))
} finally {
  store.db.close()
}
