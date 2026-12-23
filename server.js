import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'

const port = Number(process.env.PORT || 3000)
const files = new Map([
  ['/', 'public/index.html'],
  ['/style.css', 'public/style.css'],
  ['/app.js', 'public/app.js'],
  ['/wave.js', 'public/wave.js'],
  ['/icons.svg', 'public/icons.svg'],
])
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' }

export const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' https://api.mosi.cn; frame-ancestors 'none'; base-uri 'none'")
  const fail = status => res.writeHead(status).end()
  if (!['localhost', '127.0.0.1'].some(host => req.headers.host === host + ':' + req.socket.localPort)) return fail(403)
  const path = req.url
  if (path === '/api/grant') {
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + req.headers.host ||
        req.headers['content-type'] !== 'application/json') return fail(403)
    // Allow adding a key while the local demo is already running.
    let key = process.env.MOSS_API_KEY?.trim()
    if (!key) {
      try { key = parseEnv(await readFile('.env', 'utf8')).MOSS_API_KEY?.trim() } catch (error) {
        if (error.code !== 'ENOENT') return fail(500)
      }
    }
    if (!key) return fail(503)
    try {
      const response = await fetch('https://api.mosi.cn/v1/realtime/rtc/grants', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'moss-live-1.1' }),
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) return fail(response.status === 503 ? 502 : response.status)
      const grant = await response.json()
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(grant))
    } catch {
      fail(502)
    }
    return
  }

  const file = /^\/sdk\/[a-z-]+\.js$/.test(path) ? 'vendor/mosslive/' + path.slice(5) : files.get(path)
  if (!file || req.method !== 'GET') return fail(404)
  try {
    const body = await readFile(new URL(file, import.meta.url))
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] + '; charset=utf-8' }).end(body)
  } catch {
    fail(404)
  }
})

if (import.meta.main) {
  server.listen(port, '127.0.0.1', () => console.log('MOSS Live Console  http://localhost:' + port))
}
