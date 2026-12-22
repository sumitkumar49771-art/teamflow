const Workspace = require('../models/Workspace')
const { asyncHandler, httpError } = require('../utils/http')
const { roles, matrix } = require('../utils/permissions')
const mail = require('../services/email')
const ai = require('../services/ai')
const cloud = require('../services/cloudinary')

const shape = (w) => ({ name: w.name, logo: w.logo || '', invitePolicy: w.invitePolicy })
// Everything the Settings page needs besides the person's own account: the workspace, what each role may do, and which outside services the server has.
// Only the on / off state of a service is shown, never a key.
exports.get = asyncHandler(async (req, res) => {
  res.json({
    workspace: shape(await Workspace.fetch()),
    canEdit: req.user.role === 'admin',
    roles,
    matrix,
    integrations: {
      email: { configured: mail.configured(), via: process.env.RESEND_API_KEY ? 'Resend' : process.env.SMTP_HOST ? 'SMTP' : '' },
      ai: { enabled: ai.enabled() },
      storage: { configured: cloud.enabled() },
    },
  })
})
exports.update = asyncHandler(async (req, res) => {
  const w = await Workspace.fetch()
  Object.assign(w, req.body)
  await w.save()
  res.json({ workspace: shape(w) })
})
exports.logo = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Attach an image in the "file" field')
  const w = await Workspace.fetch()
  const r = await cloud.upload(req.file.buffer, 'logos')
  const old = w.logoId
  w.logo = r.secure_url
  w.logoId = r.public_id
  await w.save()
  if (old) await cloud.remove(old)
  res.json({ workspace: shape(w) })
})
exports.removeLogo = asyncHandler(async (_req, res) => {
  const w = await Workspace.fetch()
  const old = w.logoId
  w.logo = undefined
  w.logoId = undefined
  await w.save()
  if (old) await cloud.remove(old)
  res.json({ workspace: shape(w) })
})
