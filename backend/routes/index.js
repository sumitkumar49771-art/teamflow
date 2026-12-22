const express = require('express')
const multer = require('multer')
const { protect, authorize } = require('../middleware/auth')
const { validate, checkId } = require('../middleware/validate')
const s = require('../utils/schemas')
const { httpError } = require('../utils/http')
const { allow } = require('../utils/limit')
const auth = require('../controllers/authController')
const users = require('../controllers/userController')
const projects = require('../controllers/projectController')
const tasks = require('../controllers/taskController')
const misc = require('../controllers/miscController')
const aiC = require('../controllers/aiController')
const analytics = require('../controllers/analyticsController')
const adminC = require('../controllers/adminController')
const { audited } = require('../utils/audit')
const Project = require('../models/Project'),
  Task = require('../models/Task'),
  User = require('../models/User'),
  Knowledge = require('../models/Knowledge')

// defParamCharset: without it, Hindi and other non-English file names arrive garbled
const upload = multer({
  defParamCharset: 'utf8',
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => cb(null, /^(image\/|application\/pdf)/.test(f.mimetype)),
})
// chat accepts voice messages, photos, PDFs and Office/text documents (no SVG or HTML: those can carry scripts)
const CHAT_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]
const imageUpload = multer({
  defParamCharset: 'utf8',
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => cb(null, /^image\//.test(f.mimetype)),
})
const chatUpload = multer({
  defParamCharset: 'utf8',
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => cb(null, CHAT_TYPES.includes(String(f.mimetype).split(';')[0])),
}) // browsers add ";codecs=opus" to recordings
const brain = require('../controllers/brainController')
const r = () => {
  const x = express.Router()
  x.param('id', checkId)
  return x
}

// limits against scripts. Sign-ups are counted per address, and a whole office can share one, so it is generous
const limited =
  (name, max, ms, message, by = (req) => req.user.id) =>
  (req, _res, next) =>
    allow(`${name}:${by(req)}`, max, ms) ? next() : next(httpError(429, message))
const signupLimit = limited(
  'signup',
  Number(process.env.SIGNUP_LIMIT) || 100,
  36e5,
  'Too many new accounts from this network. Try again in an hour.',
  (req) => req.ip
)
const fileLimit = limited('file', 20, 60000, 'You are sending files too fast. Please wait a moment.') // checked BEFORE the upload is stored
// every AI call costs money / free-tier quota, so one signed-in user gets 20 a minute
const aiLimit = limited('ai', 20, 60000, 'You are asking the AI too fast. Please wait a moment.')
// on top of the per-email lock in authController: one address trying MANY different emails (credential stuffing). Generous, because an office shares one address
const loginIpLimit = limited('login-ip', 100, 15 * 60000, 'Too many login attempts from this network. Try again in a few minutes.', (req) => req.ip)
const forgotLimit = limited('forgot', 5, 15 * 60000, 'Too many reset requests. Try again in a few minutes.', (req) => req.ip)
const authR = r()
authR.post('/register', signupLimit, validate(s.register), auth.register)
authR.post('/login', loginIpLimit, validate(s.login), auth.login)
authR.post('/admin/register', validate(s.adminRegister), auth.adminRegister)
authR.post('/admin/login', validate(s.login), auth.adminLogin)
authR.post('/forgot-password', forgotLimit, validate(s.forgot), auth.forgotPassword)
authR.post('/reset-password', validate(s.reset), auth.resetPassword)
authR.get('/providers', auth.providers)
authR.get('/verify-email', require('../services/verifyEmail').confirm)
authR.get('/oauth/:provider', loginIpLimit, auth.oauthStart)
authR.get('/oauth/:provider/callback', loginIpLimit, auth.oauthCallback)
authR.get('/me', protect, auth.me)
authR.post('/session', protect, auth.session)
authR.post('/logout', auth.logout)

const userR = r()
userR.use(protect)
userR.get('/', users.list)
userR.get('/logins', authorize('admin'), users.logins)
userR.patch('/me', validate(s.profile), users.updateMe)
userR.patch('/me/password', audited('Changed password', 'Security', { detail: () => 'Own password' }), validate(s.password), users.changePassword)
userR.post('/me/avatar', imageUpload.single('file'), users.avatar)
userR.get('/me/sessions', users.sessions)
userR.get('/me/export', limited('export', 6, 36e5, 'You exported your data too often. Try again in an hour.'), users.exportMe)
userR.post('/me/logout-all', audited('Signed out all devices', 'Security', { detail: () => 'Own account' }), users.logoutAll)
userR.delete('/me', audited('Deleted own account', 'Users', { detail: (req) => req.user.email }), users.removeMe)
userR.post(
  '/invite',
  limited('invite', 20, 36e5, 'You sent too many invitations. Try again in an hour.'),
  audited('Invited Member', 'Users', { detail: (req) => req.body.email }),
  validate(s.invite),
  users.invite
)
userR.patch(
  '/:id/role',
  authorize('admin'),
  audited('Changed Role', 'Security', { model: User, detail: (req, name) => `${name || 'User'} → ${req.body.role || req.body.title}` }),
  validate(s.role),
  users.setRole
)
userR.delete('/:id', authorize('admin'), audited('Removed User', 'Users', { model: User }), users.remove)

// workspace settings: everyone reads them, only admins change them
const settings = require('../controllers/settingsController')
const settingsR = r()
settingsR.use(protect)
settingsR.get('/', settings.get)
settingsR.patch(
  '/workspace',
  authorize('admin'),
  validate(s.workspace),
  audited('Changed workspace settings', 'Security', { detail: (req) => Object.keys(req.body).join(', ') }),
  settings.update
)
settingsR.post(
  '/workspace/logo',
  authorize('admin'),
  imageUpload.single('file'),
  audited('Changed workspace logo', 'Security', { detail: () => 'Uploaded a new logo' }),
  settings.logo
)
settingsR.delete('/workspace/logo', authorize('admin'), audited('Removed workspace logo', 'Security', { detail: () => 'Logo removed' }), settings.removeLogo)

const projR = r()
projR.use(protect)
projR
  .route('/')
  .get(projects.list)
  .post(audited('Created Project', 'Projects', { detail: (req) => req.body.name }), validate(s.project), projects.create)
const risk = require('../controllers/riskController')
projR.get('/:id/risk', risk.get)
projR.post('/:id/risk/analyze', risk.analyze)
projR.post('/:id/risk/advice', risk.advice)
projR.post('/:id/risk/warn', risk.warn)
const impact = require('../controllers/impactController')
projR.route('/:id/impact').get(impact.options).post(impact.analyze)
projR.put('/:id/impact/depends', impact.depends)
projR.get('/:id/impact/history', impact.history)
projR.patch('/:id/impact/history/:runId', impact.applied)
const flow = require('../controllers/workflowController')
projR
  .route('/:id/workflows')
  .get(flow.list)
  .post(audited('Saved Automation', 'Automation', { model: Project }), flow.save)
  .delete(audited('Deleted Automation', 'Automation', { model: Project }), flow.remove)
projR.param('wid', checkId)
projR.get('/:id/workflow-runs', flow.history)
projR.post('/:id/workflows/preview', flow.preview)
projR.post('/:id/workflows/:wid/run', audited('Ran Automation', 'Automation', { model: Project }), flow.run)
projR.get('/:id/workflows/:wid/runs', flow.runs)
projR.get('/:id/workflows/:wid/records', flow.records)
projR.post('/:id/workflows/:wid/token', flow.token)
projR.get('/:id/files', projects.files)
projR.post('/:id/leave', audited('Left Project', 'Projects', { model: Project }), projects.leave)
projR
  .route('/:id')
  .get(projects.get)
  .patch(audited('Updated Project', 'Projects', { model: Project }), validate(s.projectUpdate), projects.update)
  .delete(audited('Deleted Project', 'Projects', { model: Project }), projects.remove)

const taskR = r()
taskR.use(protect)
taskR
  .route('/')
  .get(tasks.list)
  .post(audited('Created Task', 'Tasks', { detail: (req) => req.body.title }), validate(s.task), tasks.create)
taskR
  .route('/:id')
  .get(tasks.get)
  .patch(audited('Updated Task', 'Tasks', { model: Task, field: 'title' }), validate(s.taskUpdate), tasks.update)
  .delete(audited('Deleted Task', 'Tasks', { model: Task, field: 'title' }), tasks.remove)
taskR.patch(
  '/:id/move',
  audited('Updated Task', 'Tasks', {
    model: Task,
    field: 'title',
    skip: (req, t) => t?.status === req.body.status,
    detail: (req, name) => `${name}: status → ${req.body.status}`,
  }),
  validate(s.move),
  tasks.move
)
taskR.route('/:id/comments').get(tasks.comments).post(validate(s.comment), tasks.addComment)
taskR.post('/:id/attachments', upload.single('file'), tasks.attach)

const notifR = r()
notifR.use(protect)
notifR.get('/', misc.notifications)
notifR.patch('/read-all', misc.readAll)
notifR.route('/preferences').get(misc.getPrefs).patch(misc.setPrefs)
notifR.delete('/', misc.clearAll)
notifR.patch('/:id/read', misc.readOne)
notifR.delete('/:id', misc.removeOne)

const chatR = r()
chatR.use(protect)
const adminOnly = (req, _res, next) => (req.user.role === 'admin' ? next() : next(httpError(403, 'Admins only')))
chatR.get('/channels', misc.channels)
chatR.get('/summary', misc.chatSummary)
chatR.get('/files', misc.chatFiles)
chatR.post('/mute', validate(s.mute), misc.mute)
chatR.get('/admin/conversations', adminOnly, misc.adminConversations)
chatR.get('/admin/files', adminOnly, misc.adminFiles)
chatR.get('/admin/search', adminOnly, misc.adminSearch)
chatR.delete(
  '/admin/groups/:projectId',
  adminOnly,
  audited('Cleared group chat', 'Chat', { detail: (req) => `Project ${req.params.projectId}` }),
  misc.adminClearGroup
)
chatR.get('/messages', misc.messages)
chatR.post('/messages', validate(s.message), misc.sendMessage)
chatR.delete('/messages/:id', misc.deleteMessage)
chatR.post('/messages/upload', fileLimit, chatUpload.single('file'), misc.sendFile)
chatR.post('/seen', validate(s.seen), misc.seen)
chatR.post('/messages/:id/reactions', validate(s.reaction), misc.reactMessage)

const anaR = r()
anaR.use(protect)
anaR.get('/me', misc.myProgress)
anaR.get('/overview', analytics.overview)
anaR.get('/export', analytics.exportReport)
anaR.post('/ai-summary', aiLimit, analytics.aiSummary) // the Analytics page: real numbers, scoped to what the person may see
anaR.get('/summary', authorize('admin'), misc.summary)
anaR.get('/risk-history', risk.history)

const aiR = r()
aiR.use(protect)
aiR.get('/status', aiC.status)
aiR.post('/team-report', authorize('admin'), aiLimit, validate(s.teamReport), aiC.teamReport)
aiR.post('/ask', authorize('admin'), aiLimit, validate(s.ask), aiC.ask)
aiR.post('/my-plan', aiLimit, aiC.myPlan)
aiR.route('/help').get(aiC.helpHistory).delete(aiC.helpClear).post(aiLimit, validate(s.help), aiC.help) // any signed-in user: their own help chat
aiR.delete('/help/:id', aiC.helpDeleteOne) // delete one message of your own help chat

const brainR = r()
brainR.use(protect)
const docUpload = multer({ defParamCharset: 'utf8', storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })
brainR
  .route('/')
  .get(brain.list)
  .post(
    docUpload.single('file'),
    audited('Added to Company Brain', 'Company Brain', { detail: (req) => req.body.title || req.file?.originalname }),
    brain.create
  )
brainR.post('/ask', brain.ask)
brainR.get('/history', brain.history)
brainR.delete('/history', brain.clearChats) // before '/:id' so "history" is not read as an id
brainR.get('/history/:cid', brain.thread)
brainR.delete('/history/:cid', brain.dropChat)
brainR.get('/:id/file', checkId, brain.file)
brainR.post('/summary', brain.summary)
brainR.patch('/:id', audited('Edited knowledge', 'Company Brain', { model: Knowledge, field: 'title' }), brain.update)
brainR.patch('/:id/approve', audited('Approved knowledge', 'Company Brain', { model: Knowledge, field: 'title' }), brain.approve)
brainR.delete('/:id', audited('Deleted knowledge', 'Company Brain', { model: Knowledge, field: 'title' }), brain.remove)

// public addresses for webhook and form triggers: the token in the address is the secret
const hooks = require('../controllers/hookController')
const hookR = r()
hookR.post('/:token', hooks.webhook)
const formR = r()
formR.get('/:token', hooks.formPage)
formR.post('/:token', express.urlencoded({ extended: false, limit: '50kb' }), hooks.formSubmit)

// everything the Security, Audit trail and System status pages read. Admins only.
const adminR = r()
adminR.use(protect, authorize('admin'))
adminR.get('/audit', adminC.audit)
adminR.get('/audit/export', adminC.auditCsv)
// Audit Trail for every role: the controller narrows what a person sees (admin: all, project owner: their projects, others: themselves)
const auditC = require('../controllers/auditController')
const auditR = r()
auditR.use(protect)
auditR.get('/', auditC.list)
auditR.get('/overview', auditC.overview)
auditR.get('/security', auditC.security)
auditR.get('/export', auditC.export)
adminR.get('/security', adminC.security)
adminR.get('/system', adminC.system)

module.exports = { auditR, adminR, hookR, formR, brainR, authR, userR, settingsR, projR, taskR, notifR, chatR, anaR, aiR }
