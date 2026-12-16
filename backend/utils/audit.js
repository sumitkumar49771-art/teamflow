const AuditLog = require('../models/AuditLog')

const clip = (s, n = 300) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n)

// Writing the log must never break the thing the person was doing, so errors are only printed.
async function log(req, { action, module, details = '', user = req.user, name }) {
  try {
    await AuditLog.create({
      user: user?._id || null, userName: clip(name ?? user?.name, 120), role: user?.role || null,
      action: clip(action, 80), module: clip(module, 40), details: clip(details), ip: req.ip,
    })
  } catch (e) { console.error('audit log failed:', e.message) }
}

// Route middleware: after the request has SUCCEEDED, write one row. `model`/`field` look up the name of the thing
// being changed before it is gone (a deleted project has no name afterwards). `detail(req, name)` builds the text.
const audited = (action, module, { model, field = 'name', detail, skip } = {}) => async (req, res, next) => {
  let name = '', before = null
  if (model && /^[a-f\d]{24}$/i.test(String(req.params.id || ''))) {
    try { before = await model.findById(req.params.id).select(skip ? `${field} status` : field).lean(); name = before?.[field] || '' } catch { /* the name is only a nicety */ }
  }
  res.on('finish', () => { if (res.statusCode < 400 && req.user && !skip?.(req, before)) log(req, { action, module, details: detail ? detail(req, name) : name }) })
  next()
}

module.exports = { log, audited, clip }
