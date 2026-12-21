import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import { createApp } from '../apps/api/app'
import { Store } from '../apps/api/store'
import type { State } from '../packages/shared/api'

it('streams only committed refresh signals to other current members with active sessions', async () => {
  const db = new Store()
  const server = createApp(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const base = 'http://127.0.0.1:' + port + '/api/'
  const controller = new AbortController()

  async function post(route: string, body: object, cookie = '') {
    const res = await fetch(base + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(body),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { id: number; token: string }
    return { ...data, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' }
  }
  async function subscribe(cookie: string) {
    const stream = await fetch(base + 'events', { headers: { cookie }, signal: controller.signal })
    expect(stream.headers.get('content-type')).toContain('text/event-stream')
    expect(stream.headers.get('cache-control')).toContain('no-store')
    const reader = stream.body!.getReader()
    const decoder = new TextDecoder()
    expect(decoder.decode((await reader.read()).value)).toBe(': heartbeat\n\n')
    const messages = { text: '', closed: false }
    async function pump() {
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          messages.text += decoder.decode(value)
        }
      } catch (error) {
        if (!controller.signal.aborted) throw error
      } finally {
        messages.closed = true
      }
    }
    void pump()
    return messages
  }

  try {
    expect((await fetch(base + 'events')).status).toBe(401)
    const alice = await post('demo', { lang: 'en' })
    const bob = await post('demo', { lang: 'om' })
    const other = await post('demo', { lang: 'am' })
    const state = (await (
      await fetch(base + 'state', { headers: { cookie: alice.cookie } })
    ).json()) as State
    const projectId = state.projects[0].id
    const requirementId = state.projects[0].requirements[0].id
    const { token } = await post('invite', { projectId, role: 'developer' }, alice.cookie)
    await post('join', { token }, bob.cookie)
    const a = await subscribe(alice.cookie)
    const b = await subscribe(bob.cookie)
    const c = await subscribe(other.cookie)
    expect(() =>
      db.transaction(() => {
        db.log(projectId, bob.id, 'comment', requirementId)
        throw new Error('rollback')
      }),
    ).toThrow('rollback')

    const comment = { requirementId, text: 'A private project detail.' }
    const signal = 'data: refresh\n\n'
    await post('comment', comment, bob.cookie)
    await expect.poll(() => a.text).toBe(signal)
    await post('comment', comment, alice.cookie)
    await expect.poll(() => b.text).toBe(signal)

    // Direct test fixture mutation models a role being revoked mid-stream.
    db.run('DELETE FROM project_members WHERE projectId=? AND userId=?', projectId, bob.id)
    await post('comment', comment, alice.cookie)
    await post('logout', {}, bob.cookie)
    await post('logout', {}, other.cookie)
    await post('comment', comment, alice.cookie)
    await expect.poll(() => b.closed && c.closed).toBe(true)
    expect(a.text).toBe(signal)
    expect(b.text).toBe(signal)
    expect(c.text).toBe('')
    expect((await fetch(base + 'events', { headers: { cookie: bob.cookie } })).status).toBe(401)
  } finally {
    controller.abort()
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
    db.db.close()
  }
})
