const { z } = require('zod')
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id')
const email = z.string().trim().toLowerCase().email()
const name = z.string().trim().min(2).max(60)
const STATUS = ['To Do', 'In Progress', 'Review', 'Done']
const task = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  project: id.nullable().optional(),
  assignee: id.nullable().optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
  status: z.enum(STATUS).optional(),
  dueDate: z.coerce.date().nullable().optional(),
})
const project = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(),
  status: z.enum(['Planning', 'In Progress', 'On Track', 'Review', 'Completed', 'On Hold', 'Archived']).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  members: z.array(id).max(50).optional(),
})
// the only reactions allowed (kept as escapes so the file encoding can never break them)
const REACTIONS = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F622}', '\u{1F64F}']
module.exports = {
  STATUS,
  REACTIONS,
  reaction: z.object({ emoji: z.enum(REACTIONS) }),
  seen: z.object({ channel: z.string().max(100) }),
  mute: z.object({ channel: z.string().max(100), muted: z.boolean() }),
  register: z.object({ name, email, password: z.string().min(6).max(100) }),
  adminRegister: z.object({ name, email, password: z.string().min(6).max(100), adminCode: z.string().min(1).max(200) }),
  login: z.object({ email, password: z.string().min(1), remember: z.boolean().optional() }),
  forgot: z.object({ email }),
  reset: z.object({ email, token: z.string().regex(/^[a-f\d]{64}$/i, 'Invalid reset link'), password: z.string().min(6).max(100) }),
  profile: z.object({
    name: name.optional(),
    email: email.optional(),
    title: z.string().trim().max(40).optional(),
    timezone: z.string().trim().max(60).optional(),
    prefs: z.object({ theme: z.enum(['light', 'dark', 'system']).optional() }).optional(),
  }),
  workspace: z
    .object({ name: z.string().trim().min(1).max(60).optional(), invitePolicy: z.enum(['owners', 'admins']).optional() })
    .refine((b) => b.name || b.invitePolicy, 'Nothing to change'),
  password: z.object({ current: z.string().min(1), next: z.string().min(6).max(100) }),
  role: z
    .object({ role: z.enum(['admin', 'member']).optional(), title: z.string().trim().min(1).max(40).optional() })
    .refine((b) => b.role || b.title, 'Send a role or a title'),
  invite: z.object({
    email,
    name: name.optional(),
    title: z.string().trim().max(40).optional(),
    project: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
  }),
  project,
  projectUpdate: project.partial(),
  task,
  taskUpdate: task.partial(),
  move: z.object({ status: z.enum(STATUS) }),
  teamReport: z.object({ lang: z.enum(['en', 'hinglish']).default('en') }),
  ask: z.object({ question: z.string().trim().min(3).max(300) }),
  help: z.object({ question: z.string().trim().min(1).max(500) }),
  comment: z.object({ text: z.string().trim().min(1).max(1000) }),
  message: z
    .object({ channel: z.string().max(100).optional(), to: id.optional(), text: z.string().trim().min(1).max(2000), replyTo: id.optional() })
    .refine((m) => m.channel || m.to, 'channel or to is required'),
}
