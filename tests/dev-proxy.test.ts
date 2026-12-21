import { it, expect } from 'vitest'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createServer } from 'vite'
import { createApp } from '../apps/api/app'
import { Store } from '../apps/api/store'
import config from '../vite.config'

it('keeps browser and host origins aligned for development sign-in', async () => {
  const store = new Store()
  const api = createApp(store).listen(0, '127.0.0.1')
  await once(api, 'listening')
  const target = 'http://127.0.0.1:' + (api.address() as AddressInfo).port
  const route = config.server!.proxy!['/api']
  if (typeof route === 'string') throw Error('Declare the Host policy explicitly')
  const proxy = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: {
      port: 0,
      host: '127.0.0.1',
      hmr: false,
      watch: null,
      proxy: { '/api': { ...route, target } },
    },
  })
  try {
    await proxy.listen()
    const site = 'http://127.0.0.1:' + (proxy.httpServer!.address() as AddressInfo).port
    const login = (origin: string) =>
      fetch(site + '/api/demo', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ lang: 'en' }),
      })
    expect((await login(site)).status).toBe(200)
    expect((await login('https://unrelated.example')).status).toBe(403)
  } finally {
    await proxy.close()
    api.close()
    api.closeAllConnections()
    store.db.close()
  }
})
