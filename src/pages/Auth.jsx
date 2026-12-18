import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Mail, Lock, User, KeyRound, Eye, EyeOff, ArrowRight, AlertCircle, CheckCircle2, ShieldCheck, Loader2,
  MessageSquare, Zap, Users, BarChart3, FolderKanban, Activity, UserPlus,
} from 'lucide-react'
import { register, login, adminRegister, adminLogin, clearError } from '../store'

// Optional: paste a photo URL (or an import from /src/assets) to show a real photo behind the gradient.
const PHOTO = { user: '', admin: '' }

const css = `
@keyframes af-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }
@keyframes af-up { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
@keyframes af-drift { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(24px,-18px) scale(1.08) } }
@keyframes af-grow { from { transform: scaleY(.1) } to { transform: scaleY(1) } }
.af-float { animation: af-float 6s ease-in-out infinite }
.af-up { animation: af-up .6s cubic-bezier(.2,.8,.2,1) both }
.af-drift { animation: af-drift 14s ease-in-out infinite }
.af-grow { transform-origin: bottom; animation: af-grow .9s cubic-bezier(.2,.8,.2,1) both }
.af-glass { background: rgba(255,255,255,.14); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); border: 1px solid rgba(255,255,255,.28); box-shadow: 0 20px 50px -12px rgba(0,0,0,.35) }
@media (prefers-reduced-motion: reduce) { .af-float,.af-up,.af-drift,.af-grow { animation: none } }
`

const theme = {
  user: {
    brand: 'text-indigo-600', logo: 'from-indigo-500 to-violet-600', tabOn: 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200',
    focus: 'focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/15', icon: 'group-focus-within:text-indigo-500',
    btn: 'from-indigo-600 to-violet-600 shadow-indigo-500/30 hover:shadow-indigo-500/40', link: 'text-indigo-600 hover:text-indigo-700',
    panel: 'from-indigo-600 via-violet-600 to-fuchsia-600',
  },
  admin: {
    brand: 'text-amber-600', logo: 'from-amber-500 to-orange-600', tabOn: 'bg-white text-amber-600 shadow-sm ring-1 ring-slate-200',
    focus: 'focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-500/15', icon: 'group-focus-within:text-amber-500',
    btn: 'from-amber-500 to-orange-600 shadow-amber-500/30 hover:shadow-amber-500/40', link: 'text-amber-600 hover:text-amber-700',
    panel: 'from-slate-950 via-slate-800 to-amber-600',
  },
}

function Input({ icon: Icon, th, right, ...p }) {
  return (
    <div className={`group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 transition ${th.focus}`}>
      <Icon size={16} className={`shrink-0 text-slate-400 transition-colors ${th.icon}`} />
      <input {...p} className="w-full bg-transparent py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400" />
      {right}
    </div>
  )
}
const Row = ({ label, hint, children }) => (
  <label className="block mb-4 text-sm">
    <span className="mb-1.5 flex items-baseline justify-between"><span className="font-medium text-slate-700">{label}</span>{hint && <span className="text-[11px] text-slate-400">{hint}</span>}</span>
    {children}
  </label>
)

function Strength({ pw }) {
  const s = (pw.length >= 6) + (pw.length >= 10) + (/[A-Z]/.test(pw) && /\d/.test(pw)) + /[^A-Za-z0-9]/.test(pw)
  const tone = ['bg-red-400', 'bg-orange-400', 'bg-amber-400', 'bg-lime-500', 'bg-emerald-500'][s]
  return (
    <div className="-mt-2 mb-4 flex items-center gap-2">
      <div className="flex flex-1 gap-1">{[1, 2, 3, 4].map((i) => <i key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= s ? tone : 'bg-slate-200'}`} />)}</div>
      <span className="w-12 text-right text-[11px] text-slate-400">{['Weak', 'Weak', 'Fair', 'Good', 'Strong'][s]}</span>
    </div>
  )
}

/* ---------- right-hand visuals ---------- */
const Col = ({ name, items }) => (
  <div className="rounded-xl bg-white/15 p-2">
    <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/80">{name}</p>
    <div className="flex flex-col gap-1.5">
      {items.map(([t, c]) => (
        <div key={t} className="rounded-lg bg-white p-2 shadow-md">
          <p className="text-[10px] font-semibold leading-tight text-slate-700">{t}</p>
          <div className="mt-1.5 flex items-center justify-between"><i className={`h-1.5 w-8 rounded-full ${c}`} /><i className="h-3.5 w-3.5 rounded-full bg-gradient-to-br from-pink-400 to-orange-300" /></div>
        </div>
      ))}
    </div>
  </div>
)

function UserVisual() {
  return (
    <div className="relative mx-auto h-[330px] w-full max-w-[470px]">
      <div className="af-glass af-float absolute inset-x-3 top-8 rounded-2xl p-3.5">
        <div className="mb-3 flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-300" /><i className="h-2 w-2 rounded-full bg-amber-300" /><i className="h-2 w-2 rounded-full bg-emerald-300" /><span className="ml-2 text-[11px] font-medium text-white/90">Sprint board</span></div>
        <div className="grid grid-cols-3 gap-2.5">
          <Col name="To Do" items={[['Design login page', 'bg-rose-300'], ['Write API docs', 'bg-sky-300']]} />
          <Col name="In Progress" items={[['Kanban drag & drop', 'bg-amber-300'], ['Team chat', 'bg-violet-300']]} />
          <Col name="Done" items={[['Set up project', 'bg-emerald-300'], ['Auth & roles', 'bg-emerald-300']]} />
        </div>
      </div>
      <div className="af-glass af-float absolute -left-1 bottom-0 flex items-center gap-3 rounded-2xl px-3.5 py-3" style={{ animationDelay: '-2s' }}>
        <svg width="54" height="54" viewBox="0 0 64 64" className="-rotate-90"><circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="7" /><circle cx="32" cy="32" r="26" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeDasharray="163.4" strokeDashoffset="36" /></svg>
        <div className="text-white"><p className="text-lg font-bold leading-none">Sprint</p><p className="text-[11px] text-white/75">See progress live</p></div>
      </div>
      <div className="af-glass af-float absolute -right-1 top-0 flex items-center gap-2 rounded-2xl px-3 py-2.5" style={{ animationDelay: '-4s' }}>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-400 text-white"><CheckCircle2 size={15} /></span>
        <div className="text-white"><p className="text-[11px] font-semibold leading-tight">Company Brain</p><p className="text-[10px] text-white/70">Answers with sources</p></div>
      </div>
      <div className="af-glass af-float absolute bottom-3 right-0 rounded-2xl px-3.5 py-3" style={{ animationDelay: '-1s' }}>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-white"><MessageSquare size={12} /> Team chat</div>
        <div className="flex -space-x-2">{['from-pink-400 to-rose-500', 'from-sky-400 to-blue-500', 'from-amber-300 to-orange-500', 'from-emerald-300 to-teal-500'].map((g) => <i key={g} className={`h-6 w-6 rounded-full bg-gradient-to-br ${g} ring-2 ring-white/60`} />)}<span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[9px] font-bold text-indigo-600 ring-2 ring-white/60">+8</span></div>
      </div>
    </div>
  )
}

/* ---------- mobile header (the big side panel is hidden on phones) ---------- */
function MobileHero({ admin, th }) {
  const chips = admin
    ? [[Users, 'Users', 'and roles'], [FolderKanban, 'Projects', 'in one place'], [BarChart3, 'Reports', 'live data']]
    : [[CheckCircle2, 'Tasks', 'Kanban board'], [Activity, 'Risk', 'early warning'], [MessageSquare, 'Chat', 'with your team']]
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br px-6 pb-14 pt-[max(2.5rem,env(safe-area-inset-top))] text-white lg:hidden ${th.panel}`}>
      <span className="af-drift pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
      <span className="af-drift pointer-events-none absolute -left-20 top-24 h-48 w-48 rounded-full bg-fuchsia-300/20 blur-3xl" style={{ animationDelay: '-6s' }} />
      <span className="pointer-events-none absolute right-6 top-6 h-24 w-24 rounded-full border border-white/25" />
      <span className="pointer-events-none absolute right-12 top-12 h-24 w-24 rounded-full border border-white/15" />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur"><Zap size={20} /></span>
          <span className="text-xl font-bold tracking-tight">TeamFlow{admin && ' Admin'}</span>
        </div>
        <p className="mt-5 max-w-[16rem] text-[22px] font-semibold leading-snug">{admin ? 'Manage people, projects and access.' : 'Plan, chat and ship with your team.'}</p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {chips.map(([Icon, v, l], i) => (
            <div key={l} className="af-glass af-float rounded-2xl px-3 py-2.5" style={{ animationDelay: `-${i * 1.7}s` }}>
              <Icon size={14} className="mb-1.5 text-amber-200" />
              <p className="text-base font-bold leading-none">{v}</p>
              <p className="mt-1 text-[10px] text-white/75">{l}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const Stat = ({ icon: Icon, v, l }) => (
  <div className="rounded-xl bg-white/15 p-2.5 text-white"><Icon size={14} className="mb-1.5 text-amber-200" /><p className="text-base font-bold leading-none">{v}</p><p className="mt-1 text-[10px] text-white/70">{l}</p></div>
)
function AdminVisual() {
  const bars = [38, 62, 48, 80, 58, 92, 70]
  return (
    <div className="relative mx-auto h-[330px] w-full max-w-[470px]">
      <div className="af-glass af-float absolute inset-x-3 top-8 rounded-2xl p-3.5">
        <div className="mb-3 flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-300" /><i className="h-2 w-2 rounded-full bg-amber-300" /><i className="h-2 w-2 rounded-full bg-emerald-300" /><span className="ml-2 text-[11px] font-medium text-white/90">Workspace overview</span></div>
        <div className="grid grid-cols-3 gap-2.5"><Stat icon={Users} v="Users" l="and roles" /><Stat icon={FolderKanban} v="Projects" l="in one place" /><Stat icon={BarChart3} v="Reports" l="live data" /></div>
        <div className="mt-2.5 rounded-xl bg-white/15 p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-white/80">Weekly activity</p>
          <div className="flex h-24 items-end gap-2">{bars.map((h, i) => <i key={i} className="af-grow flex-1 rounded-t-md bg-gradient-to-t from-amber-300 to-white" style={{ height: `${h}%`, animationDelay: `${i * 90}ms` }} />)}</div>
        </div>
      </div>
      <div className="af-glass af-float absolute -left-1 bottom-0 flex items-center gap-2.5 rounded-2xl px-3.5 py-3" style={{ animationDelay: '-2s' }}>
        <span className="relative grid h-8 w-8 place-items-center rounded-full bg-emerald-400/90 text-white"><Activity size={15} /><i className="absolute inset-0 animate-ping rounded-full bg-emerald-300/50" /></span>
        <div className="text-white"><p className="text-xs font-semibold leading-tight">System status</p><p className="text-[10px] text-white/70">Live health checks</p></div>
      </div>
      <div className="af-glass af-float absolute -right-1 top-0 flex items-center gap-2 rounded-2xl px-3 py-2.5" style={{ animationDelay: '-4s' }}>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-sky-400 text-white"><UserPlus size={14} /></span>
        <div className="text-white"><p className="text-[11px] font-semibold leading-tight">Audit trail</p><p className="text-[10px] text-white/70">Who changed what</p></div>
      </div>
      <div className="af-glass af-float absolute bottom-3 right-0 flex items-center gap-2 rounded-2xl px-3.5 py-3 text-white" style={{ animationDelay: '-1s' }}>
        <ShieldCheck size={16} className="text-amber-200" /><span className="text-[11px] font-medium">Role-based access</span>
      </div>
    </div>
  )
}

const copy = {
  user: { title: 'Plan, track and ship together.', sub: 'Projects, Kanban tasks, team chat and analytics in one place.', points: ['Drag & drop Kanban boards', 'Real-time team chat', 'Clear progress analytics'] },
  admin: { title: 'Run the whole workspace.', sub: 'Manage users, projects and tasks, and watch system-wide analytics.', points: ['Manage users and roles', 'Oversee every project and task', 'System-wide analytics'] },
}

function Showcase({ admin }) {
  const k = admin ? 'admin' : 'user'; const th = theme[k]; const c = copy[k]
  return (
    <div className={`relative hidden overflow-hidden bg-gradient-to-br text-white lg:flex lg:flex-col lg:justify-between lg:p-12 ${th.panel}`}>
      {PHOTO[k] && <><img src={PHOTO[k]} alt="" className="absolute inset-0 h-full w-full object-cover" /><div className={`absolute inset-0 bg-gradient-to-br opacity-80 ${th.panel}`} /></>}
      <div className="af-drift pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/20 blur-3xl" />
      <div className="af-drift pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-fuchsia-400/25 blur-3xl" style={{ animationDelay: '-6s' }} />
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at center, #000 30%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at center, #000 30%, transparent 75%)' }} />

      <div className="relative flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20 ring-1 ring-white/30 backdrop-blur"><Zap size={18} /></span><span className="text-lg font-bold tracking-tight">TeamFlow{admin && ' Admin'}</span></div>

      <div className="relative my-6">{admin ? <AdminVisual /> : <UserVisual />}</div>

      <div className="relative mx-auto w-full max-w-[470px]">
        <h2 className="af-up text-3xl font-bold leading-tight xl:text-4xl">{c.title}</h2>
        <p className="af-up mt-2 text-white/80" style={{ animationDelay: '.1s' }}>{c.sub}</p>
        <ul className="mt-5 flex flex-col gap-2 text-sm">
          {c.points.map((p, i) => <li key={p} className="af-up flex items-center gap-2 text-white/90" style={{ animationDelay: `${0.2 + i * 0.08}s` }}><CheckCircle2 size={16} className="text-emerald-300" />{p}</li>)}
        </ul>
      </div>
    </div>
  )
}

export default function Auth({ portal, mode }) {
  const admin = portal === 'admin'; const reg = mode === 'register'; const th = theme[admin ? 'admin' : 'user']
  const dispatch = useDispatch(); const error = useSelector((s) => s.auth.error)
  const [f, setF] = useState({ name: '', email: new URLSearchParams(window.location.search).get('email') || '', password: '', confirm: '', adminCode: '' })
  const [local, setLocal] = useState(''); const [show, setShow] = useState(false); const [showCode, setShowCode] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { dispatch(clearError()); setLocal('') }, [portal, mode, dispatch])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const base = admin ? '/admin' : ''
  const run = (p) => { setBusy(true); p.finally(() => setBusy(false)) }

  const submit = (e) => {
    e.preventDefault(); setLocal('')
    const email = f.email.trim().toLowerCase()
    if (!reg) return run(dispatch((admin ? adminLogin : login)({ email, password: f.password })))
    if (f.name.trim().length < 2) return setLocal('Enter your full name')
    if (f.password.length < 6) return setLocal('Password must be at least 6 characters')
    if (f.password !== f.confirm) return setLocal('Passwords do not match')
    const body = { name: f.name.trim(), email, password: f.password }
    run(dispatch(admin ? adminRegister({ ...body, adminCode: f.adminCode }) : register(body)))
  }
  const tab = (on) => `flex-1 rounded-lg py-2 text-center text-sm font-medium transition ${on ? th.tabOn : 'text-slate-500 hover:text-slate-700'}`
  const eye = (
    <button type="button" tabIndex={-1} onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="text-slate-400 transition hover:text-slate-600">
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  )
  const codeEye = (
    <button type="button" tabIndex={-1} onClick={() => setShowCode((v) => !v)} aria-label={showCode ? 'Hide admin code' : 'Show admin code'} className="text-slate-400 transition hover:text-slate-600">
      {showCode ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  )
  const pwType = show ? 'text' : 'password'

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <style>{css}</style>
      <div className="relative flex flex-col overflow-hidden lg:grid lg:place-items-center lg:p-6" style={{ background: `radial-gradient(60% 45% at 0% 0%, ${admin ? 'rgba(245,158,11,.12)' : 'rgba(99,102,241,.12)'}, transparent), radial-gradient(50% 40% at 100% 100%, ${admin ? 'rgba(234,88,12,.08)' : 'rgba(168,85,247,.09)'}, transparent), #f6f7fb` }}>
        <MobileHero admin={admin} th={th} />
        <form key={`${portal}-${mode}`} onSubmit={submit} className="af-up relative z-10 -mt-8 w-full max-w-md flex-1 self-center rounded-t-[28px] bg-white px-6 pb-10 pt-7 shadow-[0_-14px_40px_-14px_rgba(15,23,42,.35)] lg:mt-0 lg:max-w-sm lg:flex-none lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
          <div className="mb-6 hidden items-center gap-2.5 lg:flex">
            <span className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg ${th.logo}`}><Zap size={18} /></span>
            <p className={`text-xl font-bold tracking-tight ${th.brand}`}>TeamFlow{admin && ' Admin'}</p>
          </div>
          <div className="mb-7 flex gap-1 rounded-xl bg-slate-200/60 p-1">
            <Link to={reg ? '/register' : '/login'} className={tab(!admin)}>User</Link>
            <Link to={reg ? '/admin/register' : '/admin/login'} className={tab(admin)}>Admin</Link>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{reg ? (admin ? 'Create admin account' : 'Create an account') : (admin ? 'Admin sign in' : 'Welcome back!')}</h1>
          <p className="mb-6 mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">{admin && <ShieldCheck size={14} className="text-amber-500" />}{admin ? 'Restricted area for administrators.' : reg ? 'Start managing your team in minutes.' : 'Sign in to continue.'}</p>

          {reg && <Row label="Full name"><Input th={th} icon={User} value={f.name} onChange={set('name')} placeholder="Your full name" autoComplete="name" required /></Row>}
          <Row label="Email"><Input th={th} icon={Mail} type="email" value={f.email} onChange={set('email')} placeholder="you@company.com" autoComplete="email" required /></Row>
          <Row label="Password"><Input th={th} icon={Lock} type={pwType} value={f.password} onChange={set('password')} placeholder="••••••••" autoComplete={reg ? 'new-password' : 'current-password'} right={eye} required /></Row>
          {reg && f.password && <Strength pw={f.password} />}
          {reg && <Row label="Confirm password"><Input th={th} icon={Lock} type={pwType} value={f.confirm} onChange={set('confirm')} placeholder="Repeat password" autoComplete="new-password" required /></Row>}
          {reg && admin && <Row label="Admin code"><Input th={th} icon={KeyRound} type={showCode ? 'text' : 'password'} value={f.adminCode} onChange={set('adminCode')} placeholder="Enter admin code" autoComplete="off" right={codeEye} required /></Row>}

          {(local || error) && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-600"><AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{local || error}</span></div>
          )}

          <button disabled={busy} className={`group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 ${th.btn}`}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Please wait…</> : <>{reg ? 'Create account' : 'Sign in'}<ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" /></>}
          </button>
          <p className="mt-5 text-center text-sm text-slate-500">
            {reg ? 'Already have an account? ' : "Don't have an account? "}
            <Link className={`font-semibold ${th.link}`} to={`${base}${reg ? '/login' : '/register'}`}>{reg ? 'Sign in' : 'Sign up'}</Link>
          </p>
        </form>
      </div>
      <Showcase admin={admin} />
    </div>
  )
}