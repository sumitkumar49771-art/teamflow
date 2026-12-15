// Security headers: needs no database, so it runs in a second.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const app = require('../app')

test('every response carries a Content-Security-Policy that only allows our own scripts', async () => {
  const res = await request(app).get('/api/health')
  const csp = res.headers['content-security-policy'] || ''
  assert.match(csp, /script-src 'self'(;|$)/)
  assert.match(csp, /object-src 'none'/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.doesNotMatch(csp, /unsafe-eval/)
})

test('basic hardening headers are on', async () => {
  const res = await request(app).get('/api/health')
  assert.equal(res.headers['x-content-type-options'], 'nosniff')
  assert.equal(res.headers['x-powered-by'], undefined)
})
