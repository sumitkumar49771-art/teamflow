// Public addresses an automation can listen on: POST /api/hooks/<token> and the form page /api/forms/<token>.
// The token in the address is the secret, so these need no login. Both are rate limited.
const Workflow = require('../models/Workflow')
const engine = require('../services/engine')
const G = require('../utils/graph')
const { allow } = require('../utils/limit')
const { asyncHandler: h, httpError } = require('../utils/http')

const find = (token, type) => Workflow.findOne({ hookToken: String(token).slice(0, 60), triggerType: type, enabled: true })
const config = (wf) => G.graphOf(wf).nodes.find((n) => G.isTrigger(n.type))?.config || {}
const page = (
  title,
  inner
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${G.esc(title)}</title>
<style>body{margin:0;background:#f4f5f8;font:16px/1.5 system-ui,sans-serif;color:#1b1f29}main{max-width:420px;margin:8vh auto;padding:28px;background:#fff;border-radius:14px;box-shadow:0 2px 18px rgba(20,30,60,.1)}h1{font-size:20px;margin:0 0 16px}label{display:block;margin:12px 0 4px;font-size:14px;font-weight:600}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #c9cdd8;border-radius:8px;font:inherit}button{margin-top:18px;width:100%;padding:11px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:inherit;font-weight:600;cursor:pointer}</style></head><body><main>${inner}</main></body></html>`

exports.webhook = h(async (req, res) => {
  if (!allow(`hook:${req.params.token}:${req.ip}`, 30, 60000) || !allow(`hook:${req.params.token}`, 60, 60000))
    throw httpError(429, 'Too many requests. Try again in a minute.')
  const wf = await find(req.params.token, 'webhook')
  if (!wf) throw httpError(404, 'This webhook is not active')
  const started = await engine.start(wf, { body: req.body ?? {}, query: req.query, method: req.method })
  res.status(202).json({ ok: true, run: started?.run.id }) // the blocks keep running after the answer is sent
})

exports.formPage = h(async (req, res) => {
  const wf = await find(req.params.token, 'form')
  if (!wf)
    return res.status(404).type('html').send(page('Form not found', '<h1>This form is not active</h1><p>Ask the person who shared it for a new link.</p>'))
  const c = config(wf)
  const inputs = G.formFields(c)
    .map((f) => `<label for="${f.key}">${G.esc(f.label)}</label><input id="${f.key}" name="${f.key}" maxlength="1000">`)
    .join('')
  res
    .type('html')
    .send(page(c.title || wf.name, `<h1>${G.esc(c.title || wf.name)}</h1><form method="post">${inputs}<button type="submit">Send</button></form>`))
})

exports.formSubmit = h(async (req, res) => {
  if (!allow(`form:${req.params.token}:${req.ip}`, 10, 60000) || !allow(`form:${req.params.token}`, 60, 60000))
    throw httpError(429, 'Too many submissions. Try again in a minute.')
  const wf = await find(req.params.token, 'form')
  if (!wf) throw httpError(404, 'This form is not active')
  const fields = Object.fromEntries(
    G.formFields(config(wf)).map((f) => [
      f.key,
      String(req.body?.[f.key] ?? '')
        .trim()
        .slice(0, 1000),
    ])
  )
  await engine.start(wf, { fields })
  if (req.accepts(['html', 'json']) === 'json') return res.status(202).json({ ok: true })
  res.type('html').send(page('Thank you', '<h1>Thank you</h1><p>Your answers were sent.</p>'))
})
