import 'dotenv/config'
import { createApp } from './app'
import { Store } from './store'
import { Workflow } from './workflow'

const store = new Store(process.env.DB_PATH || 'database/tegebaban.sqlite')
if (process.argv.includes('--seed') || process.argv.includes('--migrate')) {
  if (process.argv.includes('--seed')) {
    store.transaction(() => {
      if (!store.one("SELECT 1 FROM users WHERE email='fixture@demo.invalid'"))
        new Workflow(store).seed('en', true)
    })
    console.log('Reference project seeded. Try Demo creates a fresh, private copy.')
  }
  console.log('Database migrated.')
  store.db.close()
} else {
  const port = Number(process.env.PORT || 4180)
  const host = process.env.HOST || '127.0.0.1'
  const server = createApp(store).listen(port, host, () =>
    console.log(`Tegebaban API on http://${host}:${port}`),
  )
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      server.close(() => store.db.close())
      // Long-lived event streams would otherwise hold shutdown open indefinitely.
      server.closeAllConnections()
    })
}
