const { test } = require('node:test')
const assert = require('node:assert')
const http = require('http')
const safe = require('../utils/safeHttp')

test('private and translated addresses are blocked', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1', '::ffff:192.168.0.1', '64:ff9b::a9fe:a9fe', '2002:7f00:1::'])
    assert.ok(safe.isBlockedAddress(ip), ip)
  assert.ok(!safe.isBlockedAddress('8.8.8.8'))
})
test('a slow answer cannot hold a request open', async () => {
  const srv = http
    .createServer((_q, res) => {
      const t = setInterval(() => res.write('.'), 50)
      res.on('close', () => clearInterval(t))
    })
    .listen(0)
  const started = Date.now()
  await safe.request({ url: `http://127.0.0.1:${srv.address().port}`, allowPrivate: true, timeout: 200 }).catch(() => {})
  assert.ok(Date.now() - started < 3000)
  srv.closeAllConnections()
  srv.close()
})
