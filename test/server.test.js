import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { server } from '../server.js'

test('only same-origin clients can request a scoped grant', async t => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = fetch
  process.env.MOSS_API_KEY = 'test-key'
  const upstream = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ connect_credential: 'temporary' }))
  const grant = source => request(origin + '/api/grant', {
    method: 'POST', headers: { Origin: source, 'Content-Type': 'application/json' },
    body: '{"model":"other"}',
  })

  for (const path of ['/.env', '/server.js']) {
    assert.equal((await request(origin + path)).status, 404)
  }
  assert.equal((await request(origin + '/api/grant')).status, 403)
  assert.equal((await grant('https://example.org')).status, 403)
  assert.equal(upstream.mock.callCount(), 0)
  const result = await grant(origin)
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await result.json(), { connect_credential: 'temporary' })
  const [url, options] = upstream.mock.calls[0].arguments
  assert.equal(url, 'https://api.mosi.cn/v1/realtime/rtc/grants')
  assert.equal(options.headers.Authorization, 'Bearer test-key')
  assert.deepEqual(JSON.parse(options.body), { model: 'moss-live-1.1' })
})
