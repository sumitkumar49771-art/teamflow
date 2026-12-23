import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  AtSign,
  Bell,
  Building2,
  Camera,
  Check,
  Cloud,
  Copy,
  Crown,
  Download,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Minus,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Puzzle,
  Save,
  Settings as Gear,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  UserMinus,
  UserPlus,
  Users,
  Webhook,
  X,
  CalendarDays,
} from 'lucide-react'
import {
  useMe,
  updateProfile,
  savePrefs,
  loadNotifPrefs,
  saveNotifPrefs,
  uploadAvatar,
  setPassword,
  deleteAccount,
  logoutOthers,
  saveWorkspace,
  uploadLogo,
  removeLogo,
  loadSettings,
  setRole,
  removeMember,
  inviteMember,
} from '../store'
import { api } from '../api'
import { Modal, ask, initialsOf } from '../ui'
import { getTheme, setTheme } from '../theme'
import { TYPES } from './notifUi'

// Settings: a menu on the left, the chosen section on the right. Every section has its own Save Changes and saves to the database.
// Colours come from the theme tokens (index.css), so the page follows the light / dark switch. Admin-only controls are switched off for
// members here, and the server refuses them as well.
const panel = 'rounded-2xl border border-pj-line bg-pj-panel shadow-sm shadow-slate-400/10 dark:shadow-none'
const field =
  'w-full rounded-xl border border-pj-line bg-pj-field px-3 py-2.5 text-sm text-pj-fg outline-none placeholder:text-pj-dim focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/15 disabled:cursor-not-allowed disabled:opacity-60 read-only:opacity-80'
const primary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/30 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:brightness-100'
const ghost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-pj-line bg-pj-btn px-4 py-2.5 text-sm font-medium text-pj-fg2 hover:bg-pj-btnh disabled:cursor-not-allowed disabled:opacity-45'
const dangerBtn =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-45 dark:text-red-400'

const TABS = [
  ['profile', 'Profile', User],
  ['account', 'Account', Lock],
  ['workspace', 'Workspace', Building2],
  ['team', 'Team & Roles', Users],
  ['notifications', 'Notifications', Bell],
  ['appearance', 'Appearance', Palette],
  ['security', 'Security', Shield],
  ['integrations', 'Integrations', Puzzle],
  ['privacy', 'Data & Privacy', ShieldCheck],
]
// the same seven kinds as the Notifications page (icons and colours come from there); the switches are the same saved setting
const NOTIFY = [
  ['task', 'Task Updates', 'Assigned to you, marked Done, or commented on'],
  ['project', 'Project Updates', 'New projects and deadline reminders'],
  ['team', 'Team Activity', 'Added to a project team, new members'],
  ['chat', 'Chat Messages', 'New messages and @mentions in your chats'],
  ['automation', 'Automation Alerts', 'Your automations ran'],
  ['risk', 'Risk Alerts', 'A project reaches High Risk'],
  ['system', 'System Alerts', 'Account and system alerts'],
]

// ---- small pieces ----------------------------------------------------------------------------------------------------------------
const longDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '-')
const whenAt = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
// older browsers still report the old spelling of a few zones; show the current one
const ALIAS = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon' }
const norm = (z) => ALIAS[z] || z
const browserZone = () => {
  try {
    return norm(Intl.DateTimeFormat().resolvedOptions().timeZone)
  } catch {
    return 'UTC'
  }
}
const zoneList = () => {
  try {
    return [...new Set(Intl.supportedValuesOf('timeZone').map(norm))]
  } catch {
    return ['Asia/Kolkata', 'UTC', 'Europe/London', 'America/New_York', 'Asia/Dubai', 'Asia/Singapore', 'Australia/Sydney']
  }
}
const zoneLabel = (tz) => {
  try {
    const off =
      new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || ''
    return `(${off || 'GMT'}) ${tz.replace(/_/g, ' ')}`
  } catch {
    return tz
  }
}

// a copy of what is saved that the person edits; dirty when it differs, reset puts the saved values back
function useDraft(saved) {
  const key = JSON.stringify(saved)
  const [draft, setDraft] = useState(saved)
  useEffect(() => {
    setDraft(saved)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return [draft, setDraft, JSON.stringify(draft) !== key, () => setDraft(saved)]
}
function Face({ name = '?', src, size = 96 }) {
  const [bad, setBad] = useState(false)
  const ini = name
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return src && !bad ? (
    <img src={src} alt="" onError={() => setBad(true)} style={{ width: size, height: size }} className="rounded-full object-cover ring-4 ring-indigo-500/25" />
  ) : (
    <span
      style={{ width: size, height: size, fontSize: size / 2.6 }}
      className="grid place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-semibold text-white ring-4 ring-indigo-500/25"
    >
      {ini}
    </span>
  )
}
const Switch = ({ on, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!on)}
    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? 'bg-gradient-to-r from-indigo-500 to-violet-500' : 'bg-slate-300 dark:bg-slate-600'}`}
  >
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
  </button>
)
function Card({ icon: Icon, title, sub, right, children, className = '' }) {
  return (
    <section className={`${panel} ${className}`}>
      <header className="flex items-center gap-3 border-b border-pj-hair px-5 py-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500/25 to-violet-500/25 text-violet-600 dark:text-violet-300">
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-tight text-pj-fg">{title}</h2>
          {sub && <p className="text-xs text-pj-dim">{sub}</p>}
        </div>
        {right}
      </header>
      <div className="p-5">{children}</div>
    </section>
  )
}
const Lbl = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-medium text-pj-fg2">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-pj-dim">{hint}</span>}
  </label>
)
const AdminNote = () => (
  <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
    Only admins can change this. You can see the current setting.
  </p>
)
function SaveBar({ dirty, saving, onReset, label = 'Save Changes', note }) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
      {note && <p className="mr-auto text-xs text-pj-dim">{note}</p>}
      <button type="submit" disabled={!dirty || saving} className={primary}>
        <Save size={16} />
        {saving ? 'Saving…' : label}
      </button>
      <button type="button" onClick={onReset} disabled={!dirty || saving} className={ghost}>
        <X size={16} />
        Cancel
      </button>
    </div>
  )
}
// runs a save, keeps the button busy meanwhile, and reports whether the server accepted it (errors already show as a toast)
const useSaving = () => {
  const [saving, setSaving] = useState(false)
  const run = async (fn) => {
    setSaving(true)
    try {
      const r = await fn()
      return !r?.meta || r.meta.requestStatus === 'fulfilled'
    } finally {
      setSaving(false)
    }
  }
  return [saving, run]
}

// ---- Profile -------------------------------------------------------------------------------------------------------------------------
function ProfileCard() {
  const dispatch = useDispatch()
  const me = useMe()
  const pic = useRef(null)
  const [editing, setEditing] = useState(false)
  const [saving, run] = useSaving()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [d, setD, dirty, reset] = useDraft({
    name: me.name,
    email: me.email,
    title: me.role === 'Member' ? '' : me.role,
    timezone: me.timezone || browserZone(),
  })
  const zones = useMemo(() => {
    const l = zoneList()
    return l.includes(d.timezone) ? l : [d.timezone, ...l]
  }, [d.timezone])
  const save = async (e) => {
    e.preventDefault()
    setErr('')
    if (!d.name.trim()) return setErr('Please enter your name.')
    if (
      await run(() =>
        dispatch(updateProfile({ name: d.name.trim(), email: d.email.trim().toLowerCase(), title: d.title.trim() || 'Member', timezone: d.timezone }))
      )
    )
      setEditing(false)
  }
  const cancel = () => {
    reset()
    setEditing(false)
    setErr('')
  }
  const photo = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 5 * 1024 * 1024) return setErr('Please choose a photo under 5 MB.')
    setErr('')
    setBusy(true)
    await dispatch(uploadAvatar(f))
    setBusy(false)
  }
  return (
    <Card
      icon={User}
      title="Profile Settings"
      sub="Update your personal information"
      right={
        !editing && (
          <button type="button" onClick={() => setEditing(true)} className={ghost}>
            <Pencil size={15} />
            Edit Profile
          </button>
        )
      }
    >
      <form onSubmit={save} className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2 text-center md:border-r md:border-pj-hair md:pr-6">
          <div className="relative">
            <Face name={me.name} src={me.avatar} size={112} />
            <button
              type="button"
              onClick={() => pic.current?.click()}
              disabled={busy}
              aria-label="Change profile photo"
              title="Change profile photo"
              className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full bg-indigo-600 text-white shadow-lg ring-4 ring-pj-panel hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? '…' : <Camera size={16} />}
            </button>
            <input ref={pic} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={photo} />
          </div>
          <p className="mt-2 text-lg font-bold text-pj-fg">{me.name}</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-200">
            {me.access === 'admin' && <Crown size={12} />}
            {me.access === 'admin' ? 'Admin' : me.role}
          </span>
          <p className="break-all text-sm text-pj-dim">{me.email}</p>
        </div>
        <div className="space-y-3.5">
          <Lbl label="Full Name">
            <input className={field} value={d.name} readOnly={!editing} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Lbl>
          <Lbl label="Email Address">
            <input type="email" className={field} value={d.email} readOnly={!editing} onChange={(e) => setD({ ...d, email: e.target.value })} />
          </Lbl>
          <Lbl label="Job Title">
            <input
              className={field}
              value={d.title}
              readOnly={!editing}
              maxLength={40}
              placeholder="e.g. Project Manager"
              onChange={(e) => setD({ ...d, title: e.target.value })}
            />
          </Lbl>
          <Lbl label="Time Zone">
            <select className={field} value={d.timezone} disabled={!editing} onChange={(e) => setD({ ...d, timezone: e.target.value })}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {zoneLabel(z)}
                </option>
              ))}
            </select>
          </Lbl>
          {err && (
            <p role="alert" className="text-sm text-red-500">
              {err}
            </p>
          )}
          {editing && <SaveBar dirty={dirty} saving={saving} onReset={cancel} />}
        </div>
      </form>
    </Card>
  )
}

// ---- Workspace (admins change it, everyone sees it) ------------------------------------------------------------------------------
const INVITE = { owners: 'Admins and project owners', admins: 'Only admins' }
function WorkspaceCard({ compact = false }) {
  const dispatch = useDispatch()
  const { workspace: ws, canEdit } = useSelector((s) => s.settings)
  const logoPick = useRef(null)
  const [d, setD, dirty, reset] = useDraft({ name: ws.name, invitePolicy: ws.invitePolicy })
  const [saving, run] = useSaving()
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState('')
  const url = window.location.origin
  const save = async (e) => {
    e.preventDefault()
    setErr('')
    if (!d.name.trim()) return setErr('The workspace needs a name.')
    await run(() => dispatch(saveWorkspace({ name: d.name.trim(), invitePolicy: d.invitePolicy })))
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* the address is on screen to copy by hand */
    }
  }
  const logo = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 5 * 1024 * 1024) return setErr('Please choose a logo under 5 MB.')
    setErr('')
    await dispatch(uploadLogo(f))
  }
  return (
    <Card icon={Building2} title="Workspace Preferences" sub="Configure your workspace settings">
      <form onSubmit={save} className="space-y-3.5">
        {!canEdit && <AdminNote />}
        {!compact && (
          <div className="flex items-center gap-4">
            {ws.logo ? (
              <img src={ws.logo} alt="Workspace logo" className="h-16 w-16 rounded-2xl object-cover ring-2 ring-pj-line" />
            ) : ws.name === 'TeamFlow' ? (
              <img src="/icon.svg" alt="TeamFlow logo" className="h-16 w-16" />
            ) : (
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-indigo-400 to-violet-500 text-lg font-bold text-white">
                {initialsOf(ws.name)}
              </span>
            )}
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-pj-fg2">Workspace Logo</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!canEdit} onClick={() => logoPick.current?.click()} className={`${ghost} !px-3 !py-1.5`}>
                  <Upload size={14} />
                  {ws.logo ? 'Replace' : 'Upload'}
                </button>
                {ws.logo && (
                  <button type="button" disabled={!canEdit} onClick={() => dispatch(removeLogo())} className={`${ghost} !px-3 !py-1.5`}>
                    <Trash2 size={14} />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-xs text-pj-dim">Shown in the sidebar. PNG or JPG, up to 5 MB.</p>
              <input ref={logoPick} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={logo} />
            </div>
          </div>
        )}
        <Lbl label="Workspace Name">
          <input className={field} value={d.name} maxLength={60} disabled={!canEdit} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Lbl>
        <Lbl label="Workspace URL">
          <div className="flex gap-2">
            <input readOnly aria-label="Workspace URL" className={field} value={url} onFocus={(e) => e.target.select()} />
            <button type="button" onClick={copy} aria-label="Copy workspace URL" title="Copy" className={`${ghost} !px-3`}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
        </Lbl>
        <Lbl label="Project Visibility" hint="Projects are visible to their owner, their team and admins.">
          <div className={`${field} flex items-center gap-2 opacity-80`}>
            <Lock size={15} className="text-pj-dim" />
            Private to the project team
          </div>
        </Lbl>
        <Lbl
          label="Member Invitation"
          hint={d.invitePolicy === 'admins' ? 'Project owners can no longer invite people.' : 'Admins, and members who own a project, can invite people.'}
        >
          <select className={field} value={d.invitePolicy} disabled={!canEdit} onChange={(e) => setD({ ...d, invitePolicy: e.target.value })}>
            {Object.entries(INVITE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Lbl>
        {err && (
          <p role="alert" className="text-sm text-red-500">
            {err}
          </p>
        )}
        {canEdit && (
          <SaveBar
            dirty={dirty}
            saving={saving}
            onReset={() => {
              reset()
              setErr('')
            }}
          />
        )}
      </form>
    </Card>
  )
}

// ---- Notifications ---------------------------------------------------------------------------------------------------------------
function NotificationsCard() {
  const dispatch = useDispatch()
  const [saved, setSaved] = useState(null) // what the server has; null while loading
  useEffect(() => {
    let live = true
    dispatch(loadNotifPrefs()).then((a) => live && setSaved(Object.fromEntries(NOTIFY.map(([k]) => [k, a.payload?.[k] !== false]))))
    return () => {
      live = false
    }
  }, [dispatch])
  const [d, setD, dirty, reset] = useDraft(saved || {})
  const [saving, run] = useSaving()
  const save = async (e) => {
    e.preventDefault()
    const changes = Object.fromEntries(NOTIFY.filter(([k]) => d[k] !== saved[k]).map(([k]) => [k, d[k]]))
    const r = await dispatch(saveNotifPrefs(changes))
    if (r.meta.requestStatus === 'fulfilled') setSaved(Object.fromEntries(NOTIFY.map(([k]) => [k, r.payload?.[k] !== false])))
  }
  return (
    <Card icon={Bell} title="Notification Preferences" sub="Choose what notifications you want to receive">
      {!saved ? (
        <p className="py-6 text-center text-sm text-pj-dim">Loading…</p>
      ) : (
        <form onSubmit={(e) => run(() => save(e))}>
          <ul className="divide-y divide-pj-hair">
            {NOTIFY.map(([k, title, sub]) => {
              const Icon = TYPES[k].icon
              return (
                <li key={k} className="flex items-center gap-3 py-3 first:pt-0">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${TYPES[k].solid}`}>
                    <Icon size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-pj-fg">{title}</p>
                    <p className="text-xs text-pj-dim">{sub}</p>
                  </div>
                  <Switch on={d[k] !== false} onChange={(v) => setD({ ...d, [k]: v })} label={title} />
                </li>
              )
            })}
          </ul>
          <SaveBar dirty={dirty} saving={saving} onReset={reset} note="Turned-off kinds are never sent to you." />
        </form>
      )}
    </Card>
  )
}

function ProfileSection() {
  return (
    <div className="space-y-4">
      <ProfileCard />
      <div className="grid gap-4 2xl:grid-cols-2">
        <WorkspaceCard compact />
        <NotificationsCard />
      </div>
    </div>
  )
}

// ---- Account ---------------------------------------------------------------------------------------------------------------------
function AccountSection({ go }) {
  const dispatch = useDispatch()
  const me = useMe()
  const ws = useSelector((s) => s.settings.workspace)
  const [d, setD, dirty, reset] = useDraft({ email: me.email })
  const [saving, run] = useSaving()
  const row = (k, v) => (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <dt className="text-pj-dim">{k}</dt>
      <dd className="text-right font-medium text-pj-fg">{v}</dd>
    </div>
  )
  return (
    <div className="space-y-4">
      <Card icon={AtSign} title="Sign-in email" sub="The email you use to log in to TeamFlow">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            await run(() => dispatch(updateProfile({ email: d.email.trim().toLowerCase() })))
          }}
        >
          <Lbl label="Email Address">
            <input type="email" required className={field} value={d.email} onChange={(e) => setD({ email: e.target.value })} />
          </Lbl>
          <SaveBar dirty={dirty} saving={saving} onReset={reset} />
        </form>
      </Card>
      <Card icon={Lock} title="Account details" sub="How your account is set up">
        <dl className="divide-y divide-pj-hair">
          {row(
            'Access level',
            <span className="inline-flex items-center gap-1.5">
              {me.access === 'admin' && <Crown size={13} className="text-amber-500" />}
              {me.access === 'admin' ? 'Admin' : 'Member'}
            </span>
          )}
          {row('Job title', me.role)}
          {row('Member since', longDate(me.joined))}
          {row('Workspace', ws.name)}
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pj-soft px-4 py-3">
          <p className="text-sm text-pj-fg2">Want to change your password? You can do it under Security.</p>
          <button type="button" onClick={() => go('security')} className={ghost}>
            <Shield size={15} />
            Go to Security
          </button>
        </div>
      </Card>
    </div>
  )
}

// ---- Team & Roles ----------------------------------------------------------------------------------------------------------------
function TeamSection() {
  const dispatch = useDispatch()
  const me = useMe()
  const team = useSelector((s) => s.team)
  const { roles, matrix, workspace: ws, canEdit } = useSelector((s) => s.settings)
  const [inv, setInv] = useState({ email: '', name: '' })
  const [invMsg, setInvMsg] = useState(null)
  const [sending, setSending] = useState(false)
  const [titleFor, setTitleFor] = useState(null)
  const [open, setOpen] = useState(false)
  const canInvite = canEdit || ws.invitePolicy === 'owners'
  const sendInvite = async (e) => {
    e.preventDefault()
    setSending(true)
    setInvMsg(null)
    const r = await dispatch(inviteMember({ email: inv.email.trim().toLowerCase(), ...(inv.name.trim() && { name: inv.name.trim() }) }))
    setSending(false)
    if (r.meta.requestStatus === 'fulfilled') {
      setInvMsg(r.payload)
      setInv({ email: '', name: '' })
    } else setInvMsg({ error: String(r.payload || 'The invitation could not be sent.') })
  }
  const remove = async (u) => {
    if (await ask(`${u.name} will lose access to TeamFlow and be taken out of projects and tasks.`, { title: 'Remove member?', confirmLabel: 'Remove' }))
      dispatch(removeMember(u.id))
  }
  const level = (l) =>
    l === 'full' ? (
      <Check size={16} className="text-emerald-500" aria-label="Yes" />
    ) : l === 'own' ? (
      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Own</span>
    ) : (
      <Minus size={16} className="text-pj-dim" aria-label="No" />
    )
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((r) => (
          <section key={r.id} className={`${panel} p-5`}>
            <div className="flex items-center gap-3">
              <span
                className={`grid h-10 w-10 place-items-center rounded-xl text-white ${r.id === 'admin' ? 'bg-gradient-to-br from-amber-400 to-orange-500' : 'bg-gradient-to-br from-indigo-500 to-violet-600'}`}
              >
                {r.id === 'admin' ? <Crown size={19} /> : <User size={19} />}
              </span>
              <div>
                <h3 className="text-base font-bold text-pj-fg">{r.name}</h3>
                <p className="text-xs text-pj-dim">
                  {team.filter((u) => u.access === r.id).length} {team.filter((u) => u.access === r.id).length === 1 ? 'person' : 'people'}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm text-pj-fg2">{r.summary}</p>
          </section>
        ))}
      </div>
      <Card icon={Users} title="Members" sub={canEdit ? 'Change roles, job titles and remove people' : 'Everyone in your workspace'}>
        {!canEdit && (
          <div className="mb-3">
            <AdminNote />
          </div>
        )}
        <ul className="divide-y divide-pj-hair">
          {team.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <Face name={u.name} src={u.avatar} size={38} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm font-semibold text-pj-fg">
                  {u.name}
                  {u.id === me.id && <span className="ml-1.5 text-xs font-normal text-pj-dim">(you)</span>}
                </p>
                <p className="truncate text-xs text-pj-dim">{u.email}</p>
              </div>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setTitleFor(u)}
                title={canEdit ? 'Edit job title' : undefined}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-pj-mute enabled:hover:bg-pj-soft2"
              >
                {u.role}
                {canEdit && <Pencil size={11} />}
              </button>
              <select
                aria-label={`Role of ${u.name}`}
                value={u.access}
                disabled={!canEdit || u.id === me.id}
                title={u.id === me.id ? 'You cannot change your own role' : undefined}
                onChange={(e) => dispatch(setRole({ id: u.id, role: e.target.value }))}
                className={`${field} !w-32 !py-1.5`}
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              {canEdit && (
                <button
                  type="button"
                  disabled={u.id === me.id}
                  onClick={() => remove(u)}
                  aria-label={`Remove ${u.name}`}
                  title="Remove"
                  className="grid h-9 w-9 place-items-center rounded-lg text-pj-dim enabled:hover:bg-red-500/10 enabled:hover:text-red-500 disabled:opacity-30"
                >
                  <UserMinus size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card icon={UserPlus} title="Invite a member" sub="They get an email with a link to create their account">
        {canInvite ? (
          <form onSubmit={sendInvite} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Lbl label="Email">
                <input
                  required
                  type="email"
                  className={field}
                  value={inv.email}
                  onChange={(e) => setInv({ ...inv, email: e.target.value })}
                  placeholder="name@company.com"
                />
              </Lbl>
              <Lbl label="Name (optional)">
                <input className={field} value={inv.name} maxLength={80} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
              </Lbl>
            </div>
            {invMsg &&
              (invMsg.error ? (
                <p role="alert" className="text-sm text-red-500">
                  {invMsg.error}
                </p>
              ) : (
                <div role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                  {invMsg.message}
                  {!invMsg.sent && invMsg.link && (
                    <div className="mt-2 flex gap-2">
                      <input
                        readOnly
                        aria-label="Invitation link"
                        className={`${field} !py-1.5 font-mono text-xs`}
                        value={invMsg.link}
                        onFocus={(e) => e.target.select()}
                      />
                      <button type="button" onClick={() => navigator.clipboard?.writeText(invMsg.link)} className={`${ghost} !px-3 !py-1.5`}>
                        <Copy size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            <button disabled={sending || !inv.email} className={primary}>
              <UserPlus size={16} />
              {sending ? 'Sending…' : 'Send Invitation'}
            </button>
          </form>
        ) : (
          <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">Your workspace lets only admins invite people.</p>
        )}
      </Card>
      <Card
        icon={ShieldCheck}
        title="What each role can do"
        sub="These rules are enforced by the server"
        right={
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`${ghost} !px-3 !py-1.5`}>
            {open ? 'Hide' : 'Show'}
          </button>
        }
      >
        {open ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-pj-dim">
                  <th className="pb-2 font-semibold">Feature</th>
                  {roles.map((r) => (
                    <th key={r.id} className="pb-2 text-center font-semibold">
                      {r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-pj-hair">
                {matrix.map((m) => (
                  <tr key={m.feature}>
                    <td className="py-2 pr-3 text-pj-fg2">{m.feature}</td>
                    {roles.map((r) => (
                      <td key={r.id} className="py-2 text-center" title={m[r.id]?.[1] || undefined}>
                        {level(m[r.id]?.[0])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-pj-dim">“Own” means only for their own work (their projects, their tasks, their chats).</p>
          </div>
        ) : (
          <p className="text-sm text-pj-dim">Admins have full access. Members work on the projects they belong to.</p>
        )}
      </Card>
      {titleFor && <TitleModal u={titleFor} onClose={() => setTitleFor(null)} />}
    </div>
  )
}
function TitleModal({ u, onClose }) {
  const dispatch = useDispatch()
  const [v, setV] = useState(u.role === 'Member' ? '' : u.role)
  const [saving, run] = useSaving()
  const save = async (e) => {
    e.preventDefault()
    if (await run(() => dispatch(setRole({ id: u.id, title: v.trim() })))) onClose()
  }
  return (
    <Modal title={`Job title for ${u.name}`} dark onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <input autoFocus className={field} value={v} maxLength={40} placeholder="e.g. Developer" onChange={(e) => setV(e.target.value)} />
        <button disabled={saving || !v.trim()} className={`${primary} w-full`}>
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </form>
    </Modal>
  )
}

// ---- Appearance ------------------------------------------------------------------------------------------------------------------
function AppearanceSection() {
  const dispatch = useDispatch()
  const me = useMe()
  const [current, setCurrent] = useState(getTheme)
  const [pick, setPick] = useState(current)
  const [saving, run] = useSaving()
  const opts = [
    ['light', 'Light', Sun, 'bg-white text-slate-800', 'Bright and clean'],
    ['dark', 'Dark', Moon, 'bg-[#0f1538] text-slate-100', 'Easy on the eyes at night'],
    ['system', 'Match my device', Monitor, 'bg-gradient-to-r from-white to-[#0f1538] text-slate-600', 'Follows your device setting'],
  ]
  const save = async (e) => {
    e.preventDefault()
    const r = await run(() => dispatch(savePrefs({ theme: pick })))
    if (r) {
      setTheme(pick)
      setCurrent(pick)
    }
  }
  return (
    <Card icon={Palette} title="Appearance" sub="Choose how TeamFlow looks">
      <form onSubmit={save}>
        <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
          {opts.map(([k, label, Icon, prev, sub]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={pick === k}
              onClick={() => setPick(k)}
              className={`rounded-2xl border-2 p-3 text-left transition ${pick === k ? 'border-indigo-500 bg-pj-soft2 shadow-md shadow-indigo-500/15' : 'border-pj-line hover:bg-pj-soft'}`}
            >
              <span className={`mb-3 grid h-20 place-items-center rounded-xl border border-black/10 ${prev}`}>
                <Icon size={26} />
              </span>
              <span className="flex items-center justify-between text-sm font-semibold text-pj-fg">
                {label}
                {pick === k && <Check size={16} className="text-indigo-500" />}
              </span>
              <span className="text-xs text-pj-dim">{sub}</span>
            </button>
          ))}
        </div>
        <SaveBar
          dirty={pick !== current}
          saving={saving}
          onReset={() => setPick(current)}
          note={me.prefs?.theme ? 'Saved to your account: other devices use it too.' : 'Saved to your account, so other devices use it too.'}
        />
      </form>
    </Card>
  )
}

// ---- Security --------------------------------------------------------------------------------------------------------------------
function PasswordCard() {
  const dispatch = useDispatch()
  const [w, setW] = useState({ current: '', next: '', again: '' })
  const [err, setErr] = useState('')
  const [saving, run] = useSaving()
  const save = async (e) => {
    e.preventDefault()
    setErr('')
    if (w.next.length < 6) return setErr('The new password needs at least 6 characters.')
    if (w.next !== w.again) return setErr('The two new passwords do not match.')
    if (await run(() => dispatch(setPassword({ current: w.current, next: w.next })))) setW({ current: '', next: '', again: '' })
  }
  const set = (k) => (e) => setW({ ...w, [k]: e.target.value })
  return (
    <Card icon={Lock} title="Change Password" sub="Other devices are signed out when you change it">
      <form onSubmit={save} className="space-y-3.5">
        <Lbl label="Current password">
          <input type="password" autoComplete="current-password" className={field} value={w.current} onChange={set('current')} />
        </Lbl>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Lbl label="New password (min 6 characters)">
            <input type="password" autoComplete="new-password" className={field} value={w.next} onChange={set('next')} />
          </Lbl>
          <Lbl label="Repeat new password">
            <input type="password" autoComplete="new-password" className={field} value={w.again} onChange={set('again')} />
          </Lbl>
        </div>
        {err && (
          <p role="alert" className="text-sm text-red-500">
            {err}
          </p>
        )}
        <SaveBar
          dirty={!!(w.current || w.next || w.again)}
          saving={saving}
          onReset={() => {
            setW({ current: '', next: '', again: '' })
            setErr('')
          }}
          label="Update Password"
        />
      </form>
    </Card>
  )
}
function SecuritySection() {
  const dispatch = useDispatch()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [bump, setBump] = useState(0)
  useEffect(() => {
    let live = true
    api
      .get('/users/me/sessions')
      .then((r) => live && setData(r.data))
      .catch(() => live && setData({ sessions: [], current: '' }))
    return () => {
      live = false
    }
  }, [bump])
  const out = async () => {
    if (
      !(await ask('Every other phone, tablet and browser will be signed out right away. This device stays signed in.', {
        title: 'Log out of all other devices?',
        confirmLabel: 'Log them out',
        danger: false,
      }))
    )
      return
    setBusy(true)
    await dispatch(logoutOthers())
    setBusy(false)
  }
  const thisOne = data?.sessions.find((s) => s.device === data.current)?.id
  return (
    <div className="space-y-4">
      <PasswordCard />
      <Card icon={LogOut} title="Log out of all devices" sub="Use this if you lost a device or signed in on a shared computer">
        <button type="button" onClick={out} disabled={busy} className={dangerBtn}>
          <LogOut size={16} />
          {busy ? 'Signing out…' : 'Log out of all other devices'}
        </button>
      </Card>
      <Card
        icon={Laptop}
        title="Recent sign-ins"
        sub="Where your account was signed in lately (the last 10)"
        right={
          <button
            type="button"
            onClick={() => {
              setData(null)
              setBump((b) => b + 1)
            }}
            className={`${ghost} !px-3 !py-1.5`}
          >
            Refresh
          </button>
        }
      >
        {!data ? (
          <p className="text-sm text-pj-dim">Loading…</p>
        ) : !data.sessions.length ? (
          <p className="text-sm text-pj-dim">No sign-ins recorded yet.</p>
        ) : (
          <ul className="divide-y divide-pj-hair">
            {data.sessions.map((s) => {
              const phone = /Android|iOS/.test(s.device || '')
              const Icon = phone ? Smartphone : Laptop
              return (
                <li key={s.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-pj-soft2 text-pj-link">
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-pj-fg">
                      {s.device || 'Unknown device'}
                      {s.id === thisOne && (
                        <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          This device
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-pj-dim">
                      {s.kind === 'signup' ? 'Account created' : 'Signed in'} · {whenAt(s.at)}
                      {s.ip ? ` · ${s.ip}` : ''}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}

// ---- Integrations ----------------------------------------------------------------------------------------------------------------
function IntegrationsSection() {
  const { integrations: it, canEdit } = useSelector((s) => s.settings)
  const status = (on, yes = 'Connected', no = 'Not set up') => (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${on ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}
    >
      {on ? yes : no}
    </span>
  )
  const items = !it
    ? []
    : [
        [
          Mail,
          'Email',
          'Invitations and email actions in workflows',
          it.email.configured,
          it.email.configured ? `Connected through ${it.email.via}` : 'Add SMTP_HOST (or RESEND_API_KEY) to backend/.env',
        ],
        [Sparkles, 'AI assistant', 'Answers, summaries and team reports', it.ai.enabled, it.ai.enabled ? 'Connected' : 'Add GEMINI_API_KEY to backend/.env'],
        [
          Cloud,
          'File storage',
          'Photos, files and voice messages',
          it.storage.configured,
          it.storage.configured ? 'Connected' : 'Add the Cloudinary keys to backend/.env',
        ],
        [Webhook, 'Webhooks and forms', 'Start automations from other apps', true, 'Always available. Create them in Workflow Automation.'],
      ]
  return (
    <div className="space-y-4">
      <Card icon={Puzzle} title="Integrations" sub="The outside services your TeamFlow server is connected to">
        {!it ? (
          <p className="text-sm text-pj-dim">Loading…</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {items.map(([Icon, name, sub, on, hint]) => (
              <li key={name} className="rounded-2xl border border-pj-line bg-pj-card p-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-pj-soft2 text-pj-link">
                    <Icon size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-pj-fg">{name}</p>
                    <p className="text-xs text-pj-dim">{sub}</p>
                  </div>
                  {status(on)}
                </div>
                {(canEdit || on) && <p className="mt-3 text-xs text-pj-mute">{hint}</p>}
                {name === 'Webhooks and forms' && (
                  <Link
                    to={window.location.pathname.startsWith('/admin') ? '/admin/workflows' : '/workflows'}
                    className="mt-2 inline-block text-xs font-semibold text-pj-link hover:underline"
                  >
                    Open Workflow Automation
                  </Link>
                )}
              </li>
            ))}
            <li className="rounded-2xl border border-dashed border-pj-line p-4 opacity-70">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-pj-soft2 text-pj-dim">
                  <CalendarDays size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-pj-fg">Calendar</p>
                  <p className="text-xs text-pj-dim">Show deadlines in your calendar</p>
                </div>
                <span className="rounded-full bg-pj-soft2 px-2.5 py-0.5 text-xs font-semibold text-pj-mute">Coming soon</span>
              </div>
            </li>
          </ul>
        )}
        <p className="mt-4 text-xs text-pj-dim">
          These are switched on in the server settings (the <code>.env</code> file), so they are shown here but not edited here.
          {!canEdit && ' Ask an admin to connect one.'}
        </p>
      </Card>
    </div>
  )
}

// ---- Data & privacy --------------------------------------------------------------------------------------------------------------
function PrivacySection() {
  const dispatch = useDispatch()
  const me = useMe()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const download = async () => {
    setBusy(true)
    setMsg('')
    setErr('')
    try {
      const r = await api.get('/users/me/export', { responseType: 'blob' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(r.data)
      a.download = 'teamflow-my-data.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      setMsg('Your data was downloaded.')
    } catch (e) {
      setErr(e.response?.status === 429 ? 'You exported your data too often. Try again in an hour.' : 'The export did not work. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const del = async () => {
    setErr('')
    if (
      !(await ask('Your account and access will be permanently removed. This cannot be undone.', {
        title: 'Delete your account?',
        confirmLabel: 'Delete account',
      }))
    )
      return
    const r = await dispatch(deleteAccount())
    if (r.meta.requestStatus === 'rejected') setErr(String(r.payload || 'Could not delete the account.'))
  }
  return (
    <div className="space-y-4">
      <Card icon={Download} title="Export your data" sub="A copy of what TeamFlow has about you">
        <p className="text-sm text-pj-fg2">
          One file (JSON) with your profile, your projects and tasks, your notifications, your AI assistant conversation and the chat messages you sent.
          Passwords are never included.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={download} disabled={busy} className={primary}>
            <Download size={16} />
            {busy ? 'Preparing…' : 'Download my data'}
          </button>
          {msg && (
            <p role="status" className="text-sm text-emerald-600 dark:text-emerald-300">
              {msg}
            </p>
          )}
        </div>
      </Card>
      <Card icon={Trash2} title="Delete account" sub="This cannot be undone">
        <p className="text-sm text-pj-fg2">
          Your sign-in is removed and you are taken out of every project and task. Projects you own pass to an admin.{' '}
          {me.access === 'admin' && 'If you are the only admin, make someone else an admin first.'}
        </p>
        <button type="button" onClick={del} className={`${dangerBtn} mt-4`}>
          <Trash2 size={16} />
          Delete my account
        </button>
        {err && (
          <p role="alert" className="mt-3 text-sm text-red-500">
            {err}
          </p>
        )}
      </Card>
    </div>
  )
}

// ---- the page --------------------------------------------------------------------------------------------------------------------
export default function Settings() {
  const dispatch = useDispatch()
  const [sp, setSp] = useSearchParams()
  const tab = TABS.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : 'profile'
  const go = (k) => setSp(k === 'profile' ? {} : { tab: k }, { replace: true })
  useEffect(() => {
    dispatch(loadSettings())
  }, [dispatch]) // fresh workspace settings each time the page opens
  const body = {
    profile: <ProfileSection />,
    account: <AccountSection go={go} />,
    workspace: <WorkspaceCard />,
    team: <TeamSection />,
    notifications: <NotificationsCard />,
    appearance: <AppearanceSection />,
    security: <SecuritySection />,
    integrations: <IntegrationsSection />,
    privacy: <PrivacySection />,
  }[tab]
  return (
    <div className="pj-page mx-auto max-w-[1280px] space-y-5">
      <header className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
          <Gear size={26} />
        </span>
        <div>
          <h1 className="text-3xl font-bold leading-tight text-pj-fg">Settings</h1>
          <p className="text-sm text-pj-dim">Manage your account, workspace and preferences</p>
        </div>
      </header>
      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className={`${panel} h-fit p-2 max-lg:flex max-lg:gap-1 max-lg:overflow-x-auto lg:p-3`}>
          {TABS.map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => go(k)}
              aria-current={tab === k ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition max-lg:whitespace-nowrap lg:w-full ${tab === k ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25' : 'text-pj-fg2 hover:bg-pj-soft2'}`}
            >
              <Icon size={18} className={tab === k ? '' : 'text-pj-link'} />
              {label}
            </button>
          ))}
        </nav>
        <div key={tab} className="pane-in min-w-0">
          {body}
        </div>
      </div>
    </div>
  )
}
