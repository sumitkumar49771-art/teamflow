// What a person sees when something fails in production: a crash says only "Server error", but a 503 our own code raised on purpose
// (for example "uploads are not set up") keeps its message, so people know what to do. No database needed.
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { errorHandler } = require('../middleware/error')
const { httpError } = require('../utils/http')

const run = (err) => {
  let out
  errorHandler(
    err,
    {},
    {
      status(c) {
        out = { code: c }
        return { json: (b) => Object.assign(out, b) }
      },
    },
    () => {}
  )
  return out
}
let was
before(() => {
  was = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
})
after(() => {
  process.env.NODE_ENV = was
})

describe('error messages in production', () => {
  const quiet = (fn) => {
    const e = console.error
    console.error = () => {}
    try {
      return fn()
    } finally {
      console.error = e
    }
  }
  it('hides the details of an unexpected crash', () => {
    const r = quiet(() => run(new Error('connect ECONNREFUSED 10.0.0.5:27017')))
    assert.equal(r.code, 500)
    assert.equal(r.message, 'Server error')
  })
  it('hides the text of other server errors too', () => {
    const r = quiet(() => run(httpError(500, 'internal detail')))
    assert.equal(r.message, 'Server error')
  })
  it('shows a 503 that our own code raised on purpose', () => {
    const r = quiet(() => run(httpError(503, 'Voice messages and file uploads are not set up on this server yet. Ask an admin to add the Cloudinary keys.')))
    assert.equal(r.code, 503)
    assert.match(r.message, /not set up on this server/)
  })
  it('still shows normal 4xx messages', () => {
    assert.equal(run(httpError(400, 'Choose a photo')).message, 'Choose a photo')
  })
})
