import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Mail,
  Lock,
  User,
  KeyRound,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  ArrowLeft,
  Send,
  Zap,
  Users,
  BarChart3,
  Check,
  Crown,
  Settings,
} from 'lucide-react'
import { register, login, adminRegister, adminLogin, clearError, boot } from '../store'
import { api, API_URL, setSession } from '../api'

// One dark-purple look for every auth screen: sign in, sign up, forgot password, reset password (user and admin portals).
export const AUTH_CSS = `
.au { --bg:#070a24; --panel:rgba(20,16,64,.72); --line:rgba(139,120,255,.28); --field:rgba(12,10,46,.7); --txt:#fff; --mute:#b9b4e6; --acc:#7c3aed; --acc2:#a855f7; }
.au { background: radial-gradient(60% 50% at 0% 0%, #2a1b8f55, transparent), radial-gradient(50% 45% at 100% 100%, #7c3aed40, transparent), var(--bg); color: var(--txt); }
.au-grad { background: linear-gradient(90deg,#5b2df0,#a855f7) }
.au-title-acc { background: linear-gradient(90deg,#8b5cf6,#c084fc); -webkit-background-clip: text; background-clip: text; color: transparent }
.au-field { background: var(--field); border: 1px solid var(--line); transition: border-color .15s, box-shadow .15s }
.au-field:focus-within { border-color: #a78bfa; box-shadow: 0 0 0 4px rgba(124,58,237,.28) }
.au-field.bad { border-color: #f87171 }
.au-card { background: var(--panel); border: 1px solid var(--line); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); box-shadow: 0 30px 80px -30px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.05) }
.au-art { -webkit-mask-image: linear-gradient(to right, transparent, #000 14%, #000 84%, transparent), linear-gradient(to bottom, transparent, #000 26%); -webkit-mask-composite: source-in; mask-image: linear-gradient(to right, transparent, #000 14%, #000 84%, transparent), linear-gradient(to bottom, transparent, #000 26%); mask-composite: intersect }
.au-in { animation: au-in .45s ease-out both }
@keyframes au-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .au-in { animation: none } }
.au input::placeholder { color: #8f89c9 }
.au input:-webkit-autofill { -webkit-text-fill-color: #fff; -webkit-box-shadow: 0 0 0 40px #0c0a2e inset }
.au :focus-visible { outline: 2px solid #c4b5fd; outline-offset: 2px }
`

// Professional navy + blue palette for the sign-in screens only (the home page keeps AUTH_CSS as it is).
// Tailwind v4 reads its colours from CSS variables, so remapping the violet scale here recolours every violet utility on these screens.
export const AUTH_PRO_CSS = `
.au.au-pro { --bg:#060b1a; --panel:rgba(13,21,44,.78); --line:rgba(148,163,184,.22); --field:rgba(7,12,28,.72); --mute:#a9b6d3; --acc:#2563eb; --acc2:#4f46e5;
  --color-violet-100:#e0ecff; --color-violet-200:#c3d7fb; --color-violet-300:#8fb4f5; --color-violet-400:#5b8def; --color-violet-500:#3b6fe0; --color-violet-600:#2563eb; --color-violet-900:#0b1b4d; }
.au.au-pro { background: radial-gradient(55% 45% at 0% 0%, rgba(37,99,235,.30), transparent), radial-gradient(45% 40% at 100% 100%, rgba(79,70,229,.24), transparent), linear-gradient(180deg,#070c1d,#050913); }
.au-pro .au-grad { background: linear-gradient(90deg,#2563eb,#4f46e5); box-shadow: 0 10px 26px -10px rgba(37,99,235,.7) }
.au-pro .au-title-acc { background: linear-gradient(90deg,#60a5fa,#a5b4fc); -webkit-background-clip: text; background-clip: text; color: transparent }
.au-pro .au-field:focus-within { border-color: #60a5fa; box-shadow: 0 0 0 4px rgba(59,130,246,.22) }
.au-pro .au-card { box-shadow: 0 30px 80px -30px rgba(0,0,0,.75), 0 0 0 1px rgba(96,165,250,.06), inset 0 1px 0 rgba(255,255,255,.06) }
.au-pro input::placeholder { color: #7886ad }
.au-pro input:-webkit-autofill { -webkit-box-shadow: 0 0 0 40px #080e22 inset }
.au-pro :focus-visible { outline-color: #93c5fd }
.au-pro .au-art { filter: hue-rotate(-38deg) saturate(.95) }
/* moving background: drifting glow orbs, a faint grid and rising dots (behind everything, never catches the mouse) */
.au-bg { position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:0 }
.au-bg::before { content:""; position:absolute; inset:0; background-image: linear-gradient(rgba(96,165,250,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(96,165,250,.06) 1px, transparent 1px); background-size: 56px 56px; -webkit-mask-image: radial-gradient(70% 60% at 40% 45%, #000, transparent); mask-image: radial-gradient(70% 60% at 40% 45%, #000, transparent); animation: au-grid 40s linear infinite }
.au-orb { position:absolute; border-radius:50%; filter: blur(70px); opacity:.55; will-change: transform }
.au-orb.o1 { width:460px; height:460px; left:-80px; top:8%; background:#2563eb; animation: au-o1 22s ease-in-out infinite }
.au-orb.o2 { width:380px; height:380px; right:6%; bottom:-60px; background:#4f46e5; animation: au-o2 26s ease-in-out infinite }
.au-orb.o3 { width:300px; height:300px; left:38%; top:-90px; background:#0ea5e9; opacity:.35; animation: au-o3 30s ease-in-out infinite }
.au-dot { position:absolute; bottom:-12px; width:var(--s); height:var(--s); border-radius:50%; background:#93c5fd; opacity:0; box-shadow: 0 0 10px 2px rgba(147,197,253,.55); animation: au-rise var(--d) linear var(--w) infinite }
@keyframes au-o1 { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(140px,90px) scale(1.15) } }
@keyframes au-o2 { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-160px,-80px) scale(1.2) } }
@keyframes au-o3 { 0%,100% { transform: translate(0,0) } 50% { transform: translate(-200px,120px) } }
@keyframes au-grid { to { background-position: 56px 56px, 56px 56px } }
@keyframes au-rise { 0% { transform: translateY(0) translateX(0); opacity:0 } 10% { opacity:.9 } 90% { opacity:.6 } 100% { transform: translateY(-105vh) translateX(var(--x)); opacity:0 } }
@media (prefers-reduced-motion: reduce) { .au-orb, .au-dot, .au-bg::before { animation: none } .au-dot { display:none } }
`

// Slow moving background for the sign-in screens (pure CSS, honours "reduce motion")
const DOTS = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 37 + 8) % 96}%`,
  s: `${3 + ((i * 5) % 5)}px`,
  d: `${14 + ((i * 7) % 12)}s`,
  w: `-${(i * 3.1) % 14}s`,
  x: `${(i % 2 ? 1 : -1) * (20 + ((i * 11) % 50))}px`,
}))
const MovingBg = () => (
  <div className="au-bg" aria-hidden="true">
    <i className="au-orb o1" />
    <i className="au-orb o2" />
    <i className="au-orb o3" />
    {DOTS.map((d, i) => (
      <i key={i} className="au-dot" style={{ left: d.left, '--s': d.s, '--d': d.d, '--w': d.w, '--x': d.x }} />
    ))}
  </div>
)

export function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 100 78" aria-hidden="true">
      <circle cx="50" cy="15" r="13" fill="#7c3aed" />
      <circle cx="19" cy="25" r="11" fill="#5b3df5" />
      <circle cx="81" cy="25" r="11" fill="#2f7bff" />
      <path d="M24 76c0-17 11-29 26-29s26 12 26 29z" fill="#6d3cf2" />
      <path d="M0 74c0-13 7-22 19-22 4 0 8 1 11 3-5 5-8 12-8 19z" fill="#5b3df5" />
      <path d="M100 74c0-13-7-22-19-22-4 0-8 1-11 3 5 5 8 12 8 19z" fill="#2f7bff" />
    </svg>
  )
}
export const Brand = ({ size = 'text-4xl', center }) => (
  <span className={`font-bold tracking-tight ${size} ${center ? '' : ''}`}>
    Team<span className="au-title-acc">Flow</span>
  </span>
)

const GoogleIcon = () => (
  <svg width="19" height="19" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.700 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.200l7.800 6.100C12.200 13.6 17.6 9.5 24 9.500z" />
    <path fill="#4285F4" d="M46.500 24.500c0-1.6-.1-3.1-.4-4.500H24v9h12.700c-.6 3-2.2 5.5-4.7 7.200l7.600 5.900c4.400-4.1 6.9-10.1 6.9-17.600z" />
    <path fill="#FBBC05" d="M10.400 28.700A14.500 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.700l-7.8-6.100A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.800z" />
    <path
      fill="#34A853"
      d="M24 48c6.500 0 11.9-2.1 15.9-5.800l-7.6-5.900c-2.1 1.4-4.9 2.3-8.3 2.3-6.4 0-11.8-4.3-13.7-10.100l-7.8 6.100C6.500 42.6 14.6 48 24 48z"
    />
  </svg>
)
// short laptop screens: a tighter card that stays clear of "Back to Home"
const SHORT_CSS = `@media (min-width:1024px) and (max-height:860px){
.au-main{align-items:flex-start;padding-top:4.75rem;padding-bottom:1rem}
.au-main .au-card{padding-top:1.25rem;padding-bottom:1.25rem}
.au-main .au-card .au-logo{display:none}.au-main .au-card .mb-4{margin-bottom:.6rem}.au-main .au-card .mb-5{margin-bottom:.75rem}.au-main .au-card .my-5{margin-top:.75rem;margin-bottom:.75rem}
.au-main .au-card .au-head{margin-bottom:1rem}.au-main .au-card [role=tablist]{margin-bottom:1rem}
.au-main .au-card>p{margin-top:1rem}}`

// "Continue with Google": always shown; a provider without keys on the server answers "not set up"
function Social() {
  const items = [['google', 'Google', <GoogleIcon key="g" />]]
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-sm text-violet-200/70">
        <i className="h-px flex-1 bg-violet-400/20" />
        or
        <i className="h-px flex-1 bg-violet-400/20" />
      </div>
      <div className={`grid gap-3`}>
        {items.map(([k, t, icon]) => (
          <a
            key={k}
            href={`${API_URL}/auth/oauth/${k}`}
            className="au-field flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 py-3 text-[13px] font-medium text-white transition hover:border-violet-300"
          >
            {icon}Continue with {t}
          </a>
        ))}
      </div>
    </>
  )
}

function Field({ icon: Icon, right, bad, ...p }) {
  return (
    <div className={`au-field group flex items-center gap-3 rounded-xl px-4 ${bad ? 'bad' : ''}`}>
      <Icon size={19} className="shrink-0 text-violet-300" />
      <input {...p} className="w-full min-w-0 bg-transparent py-3.5 text-[15px] text-white outline-none" />
      {right}
    </div>
  )
}
const Label = ({ id, children }) => (
  <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-violet-100/80">
    {children}
  </label>
)
const Alert = ({ children, ok }) => (
  <div
    role={ok ? 'status' : 'alert'}
    className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${ok ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-red-400/30 bg-red-500/10 text-red-200'}`}
  >
    {ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
    <span>{children}</span>
  </div>
)
function Strength({ pw }) {
  const s = (pw.length >= 6) + (pw.length >= 10) + (/[A-Z]/.test(pw) && /\d/.test(pw)) + /[^A-Za-z0-9]/.test(pw)
  const tone = ['bg-red-400', 'bg-orange-400', 'bg-amber-400', 'bg-lime-400', 'bg-emerald-400'][s]
  return (
    <div className="mb-4 mt-2 flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <i key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= s ? tone : 'bg-white/10'}`} />
        ))}
      </div>
      <span className="w-12 text-right text-[11px] text-violet-200/70">{['Weak', 'Weak', 'Fair', 'Good', 'Strong'][s]}</span>
    </div>
  )
}

const FEATURES = [
  [Zap, 'Smart Workflow'],
  [Users, 'Team Collaboration'],
  [BarChart3, 'Real-time Analytics'],
  [ShieldCheck, 'Secure & Reliable'],
]
const COPY = {
  login: ['Welcome ', 'Back!', 'Sign in to your TeamFlow account', 'Collaborate with your team, manage projects, and achieve more together.'],
  register: ['Join ', 'TeamFlow!', 'Create your TeamFlow account', 'Plan projects, track tasks and chat with your team, all in one place.'],
  forgot: [
    'Forgot ',
    'password?',
    'We will e-mail you a reset link',
    'Enter the e-mail you signed up with and we will send you a link to choose a new password.',
  ],
  reset: ['Reset ', 'password', 'Choose a new password', 'Pick a strong password you have not used before. All your other devices will be signed out.'],
}

export const HomeLink = () => (
  <Link
    to="/"
    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-violet-400/40 px-3.5 py-2 text-sm text-white transition hover:bg-white/10 sm:px-4"
  >
    <ArrowLeft size={16} /> <span className="sm:hidden">Home</span>
    <span className="hidden sm:inline">Back to Home</span>
  </Link>
)

function Showcase({ mode }) {
  const [a, b, sub, desc] = COPY[mode]
  return (
    <section className="relative hidden flex-col overflow-hidden px-12 pb-0 pt-10 lg:flex" aria-label="About TeamFlow">
      <div className="flex items-center gap-4">
        <Logo size={64} />
        <div>
          <Brand size="text-4xl" />
          <p className="mt-0.5 text-sm text-violet-100/80">Build &bull; Collaborate &bull; Achieve</p>
        </div>
      </div>
      <h2 className="mt-14 text-6xl font-bold leading-[1.05] tracking-tight xl:text-7xl">
        {a}
        <span className="au-title-acc">{b}</span>
      </h2>
      <p className="mt-4 text-3xl font-light text-white/95">{sub}</p>
      <p className="mt-5 max-w-md text-lg leading-snug text-violet-100/80">{desc}</p>
      <ul className="mt-7 flex max-w-xl flex-wrap gap-x-7 gap-y-4">
        {FEATURES.map(([Icon, t]) => (
          <li key={t} className="flex items-center gap-3 text-[15px] text-white/90">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-violet-500/20 ring-1 ring-violet-400/30">
              <Icon size={19} className="text-violet-300" />
            </span>
            {t}
          </li>
        ))}
      </ul>
      <img
        src="/auth-team.webp"
        alt="A team collaborating around a laptop"
        width="880"
        height="456"
        className="au-art pointer-events-none mt-auto w-full max-w-[860px] select-none object-contain object-bottom"
        style={{ marginLeft: '-2.5rem' }}
      />
    </section>
  )
}

// Illustration for the admin portal: server rack, dashboard laptop and an ADMIN shield (inline SVG, no image file needed)
function AdminArt() {
  const bars = [
    [0, 62],
    [1, 54],
    [2, 70],
    [3, 48],
  ]
  return (
    <svg
      viewBox="0 0 860 400"
      role="img"
      aria-label="Admin shield in front of a server rack and a dashboard"
      className="au-art pointer-events-none mt-auto w-full max-w-[860px] select-none"
      style={{ marginLeft: '-2.5rem' }}
    >
      <defs>
        <radialGradient id="aa-glow" cx="50%" cy="60%" r="55%">
          <stop offset="0" stopColor="#6d3cf2" stopOpacity=".55" />
          <stop offset="1" stopColor="#6d3cf2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="aa-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6aa8ff" />
          <stop offset=".55" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#3b1fb8" />
        </linearGradient>
        <linearGradient id="aa-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1a1458" />
          <stop offset="1" stopColor="#0d0a33" />
        </linearGradient>
        <linearGradient id="aa-rack" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a63d8" />
          <stop offset="1" stopColor="#1e2a7a" />
        </linearGradient>
        <linearGradient id="aa-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6d3cf2" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id="aa-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7c3aed" stopOpacity=".45" />
          <stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
        </linearGradient>
        <filter id="aa-blur">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <ellipse cx="450" cy="340" rx="420" ry="70" fill="url(#aa-glow)" />
      <ellipse cx="450" cy="372" rx="400" ry="16" fill="#6d3cf2" opacity=".35" filter="url(#aa-blur)" />
      <path d="M170 300C300 380 640 380 790 280" fill="none" stroke="#a78bfa" strokeOpacity=".55" strokeWidth="2" />
      <path d="M200 270C330 340 640 350 800 240" fill="none" stroke="#38bdf8" strokeOpacity=".35" strokeWidth="1.5" />

      {/* server rack */}
      <g>
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(70 ${70 + i * 62})`}>
            <rect width="170" height="52" rx="9" fill="url(#aa-rack)" stroke="#7aa2ff" strokeOpacity=".6" />
            <rect x="12" y="14" width="86" height="7" rx="3.500" fill="#0b1240" opacity=".7" />
            <rect x="12" y="28" width="60" height="7" rx="3.500" fill="#0b1240" opacity=".7" />
            <circle cx="132" cy="19" r="3.500" fill="#38bdf8" />
            <circle cx="146" cy="19" r="3.500" fill="#38bdf8" opacity=".6" />
            <circle cx="158" cy="19" r="3.500" fill="#a78bfa" />
            <rect x="124" y="33" width="38" height="5" rx="2.500" fill="#38bdf8" opacity=".5" />
          </g>
        ))}
      </g>

      {/* laptop */}
      <g transform="translate(270 30)">
        <path d="M30 20 L440 0 L470 250 L60 285 Z" fill="url(#aa-screen)" stroke="#8b78ff" strokeOpacity=".7" strokeWidth="3" strokeLinejoin="round" />
        <g transform="matrix(1 -.05 .07 1 0 0)">
          {[
            [60, 'Employees', '3,560', '#38bdf8'],
            [190, 'Projects', '9,50', '#34d399'],
            [320, 'Teams', '8,310', '#a78bfa'],
          ].map(([x, l, v, c]) => (
            <g key={l} transform={`translate(${x} 38)`}>
              <rect width="115" height="52" rx="9" fill="#ffffff" fillOpacity=".07" stroke="#8b78ff" strokeOpacity=".35" />
              <circle cx="20" cy="26" r="11" fill={c} fillOpacity=".25" />
              <circle cx="20" cy="26" r="4" fill={c} />
              <rect x="40" y="14" width="44" height="5" rx="2.500" fill="#fff" opacity=".4" />
              <rect x="40" y="27" width={String(v).length * 7 + 6} height="9" rx="3" fill="#fff" opacity=".9" />
            </g>
          ))}
          <rect x="60" y="108" width="235" height="118" rx="10" fill="#ffffff" fillOpacity=".05" stroke="#8b78ff" strokeOpacity=".3" />
          <path d="M72 205 L100 190 L125 196 L152 165 L180 172 L212 138 L240 150 L282 118 L282 216 L72 216Z" fill="url(#aa-area)" />
          <path
            d="M72 205 L100 190 L125 196 L152 165 L180 172 L212 138 L240 150 L282 118"
            fill="none"
            stroke="url(#aa-line)"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <rect x="310" y="108" width="125" height="118" rx="10" fill="#ffffff" fillOpacity=".05" stroke="#8b78ff" strokeOpacity=".3" />
          <circle cx="372" cy="165" r="31" fill="none" stroke="#ffffff" strokeOpacity=".1" strokeWidth="13" />
          <circle
            cx="372"
            cy="165"
            r="31"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="13"
            strokeDasharray="120 200"
            strokeLinecap="round"
            transform="rotate(-90 372 165)"
          />
          <circle
            cx="372"
            cy="165"
            r="31"
            fill="none"
            stroke="#a78bfa"
            strokeWidth="13"
            strokeDasharray="40 200"
            strokeDashoffset="-125"
            strokeLinecap="round"
            transform="rotate(-90 372 165)"
          />
        </g>
        {/* keyboard base */}
        <path d="M60 285 L470 250 L520 296 L20 322 Z" fill="#241a7a" stroke="#8b78ff" strokeOpacity=".7" strokeWidth="2" strokeLinejoin="round" />
        <path d="M120 298 L430 276" stroke="#a78bfa" strokeOpacity=".5" strokeWidth="2" />
      </g>

      {/* right-hand list panel */}
      <g transform="translate(655 150) skewY(-4)" opacity=".95">
        <rect width="150" height="118" rx="12" fill="#150f52" stroke="#8b78ff" strokeOpacity=".5" />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(14 ${16 + i * 33})`}>
            <circle cx="10" cy="10" r="10" fill={['#38bdf8', '#34d399', '#a78bfa'][i]} fillOpacity=".35" />
            <circle cx="10" cy="10" r="4" fill={['#38bdf8', '#34d399', '#a78bfa'][i]} />
            <rect x="30" y="2" width="70" height="6" rx="3" fill="#fff" opacity=".7" />
            <rect x="30" y="13" width="48" height="5" rx="2.500" fill="#fff" opacity=".3" />
          </g>
        ))}
      </g>

      {/* admin shield */}
      <g transform="translate(190 150)">
        <path d="M110 6 L206 36 C206 130 178 196 110 236 C42 196 14 130 14 36 Z" fill="#6d3cf2" opacity=".5" filter="url(#aa-blur)" />
        <path
          d="M110 6 L206 36 C206 130 178 196 110 236 C42 196 14 130 14 36 Z"
          fill="url(#aa-shield)"
          stroke="#dbe5ff"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M110 22 L192 47 C192 126 168 181 110 216 C52 181 28 126 28 47 Z" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
        <path d="M70 108 L74 76 L92 92 L110 64 L128 92 L146 76 L150 108 Z" fill="#fff" />
        <rect x="70" y="112" width="80" height="9" rx="3" fill="#fff" />
        <circle cx="74" cy="72" r="5" fill="#fff" />
        <circle cx="110" cy="60" r="5.500" fill="#fff" />
        <circle cx="146" cy="72" r="5" fill="#fff" />
        <text x="110" y="168" textAnchor="middle" fontSize="30" fontWeight="800" letterSpacing="1" fill="#fff" fontFamily="Inter, system-ui, sans-serif">
          ADMIN
        </text>
      </g>

      {/* plant */}
      <g transform="translate(10 250)">
        <path d="M58 100 C20 80 8 50 20 22 C42 40 56 66 58 100Z" fill="#1f8f6a" />
        <path d="M60 100 C60 60 74 30 96 8 C104 44 86 80 60 100Z" fill="#2fb98a" />
        <path d="M60 100 C84 84 110 78 128 84 C112 108 86 112 60 100Z" fill="#177a5c" />
        <path d="M32 104 H92 L84 140 Q62 150 40 140 Z" fill="#8b6cf0" stroke="#c4b5fd" strokeOpacity=".6" />
      </g>
    </svg>
  )
}

const ADMIN_PILLS = [
  [ShieldCheck, 'Secure Access'],
  [BarChart3, 'Platform Control'],
  [Settings, 'System Management'],
]
function AdminShowcase() {
  return (
    <section className="relative hidden flex-col overflow-hidden px-12 pb-0 pt-10 lg:flex" aria-label="TeamFlow admin">
      <div className="flex items-center gap-4">
        <Logo size={64} />
        <Brand size="text-4xl" />
        <span className="ml-1 inline-flex items-center gap-2 rounded-full border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-[15px] font-medium text-white">
          <Crown size={17} className="text-amber-300" />
          Admin Panel
        </span>
      </div>
      <h2 className="mt-14 text-6xl font-bold leading-[1.05] tracking-tight xl:text-7xl">
        Admin <span className="au-title-acc">Access</span>
      </h2>
      <p className="mt-8 max-w-md text-[26px] font-light leading-snug text-violet-100/85">
        Manage the entire TeamFlow platform with full control and insights.
      </p>
      <ul className="mt-8 flex flex-wrap gap-4">
        {ADMIN_PILLS.map(([Icon, t]) => (
          <li key={t} className="flex items-center gap-3 rounded-full border border-violet-400/30 bg-violet-500/10 px-5 py-3.5 text-[16px] text-white/95">
            <Icon size={20} className="text-violet-300" />
            {t}
          </li>
        ))}
      </ul>
      <AdminArt />
    </section>
  )
}

export default function Auth({ portal, mode: m }) {
  const admin = portal === 'admin'
  const mode = m || 'login'
  const reg = mode === 'register',
    forgot = mode === 'forgot',
    reset = mode === 'reset'
  const dispatch = useDispatch()
  const nav = useNavigate()
  const [qs] = useSearchParams()
  const error = useSelector((s) => s.auth.error)
  const [f, setF] = useState({ name: '', email: qs.get('email') || '', password: '', confirm: '', adminCode: '' })
  const [remember, setRemember] = useState(true)
  const [local, setLocal] = useState('')
  const [note, setNote] = useState('')
  const [show, setShow] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    dispatch(clearError())
    setLocal('')
    setNote('')
  }, [portal, mode, dispatch])
  useEffect(() => {
    // back from Google/GitHub: the server has set the login cookie, so ask it who we are; or show why it failed
    if (qs.get('oauth') === '1') {
      setSession(true)
      dispatch(boot())
      nav('/login', { replace: true })
    } else if (qs.get('oauth_error')) {
      setLocal(qs.get('oauth_error'))
      nav(window.location.pathname, { replace: true })
    }
  }, [qs, dispatch, nav])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const base = admin ? '/admin' : ''
  const run = (p) => {
    setBusy(true)
    p.finally(() => setBusy(false))
  }

  const submit = (e) => {
    e.preventDefault()
    setLocal('')
    setNote('')
    const email = f.email.trim().toLowerCase()
    if (forgot) {
      setBusy(true)
      return api
        .post('/auth/forgot-password', { email })
        .then((r) => setNote(r.data.message))
        .catch((er) => setLocal(er.response?.data?.message || 'Could not send the link. Please try again.'))
        .finally(() => setBusy(false))
    }
    if (reset) {
      if (f.password.length < 6) return setLocal('Password must be at least 6 characters')
      if (f.password !== f.confirm) return setLocal('Passwords do not match')
      setBusy(true)
      return api
        .post('/auth/reset-password', { email, token: qs.get('token') || '', password: f.password })
        .then(() => nav('/login', { replace: true, state: { reset: true } }))
        .catch((er) => setLocal(er.response?.data?.message || 'Could not reset the password. Please try again.'))
        .finally(() => setBusy(false))
    }
    if (!reg) return run(dispatch((admin ? adminLogin : login)({ email, password: f.password, remember })))
    if (f.name.trim().length < 2) return setLocal('Enter your full name')
    if (f.password.length < 6) return setLocal('Password must be at least 6 characters')
    if (f.password !== f.confirm) return setLocal('Passwords do not match')
    const body = { name: f.name.trim(), email, password: f.password }
    run(dispatch(admin ? adminRegister({ ...body, adminCode: f.adminCode }) : register(body)))
  }

  const eye = (s, fn, what) => (
    <button
      type="button"
      onClick={() => fn((v) => !v)}
      aria-label={`${s ? 'Hide' : 'Show'} ${what}`}
      className="text-violet-200/80 transition hover:text-white"
    >
      {s ? <EyeOff size={19} /> : <Eye size={19} />}
    </button>
  )
  const pwType = show ? 'text' : 'password'
  const title = forgot
    ? 'Forgot password'
    : reset
      ? 'Reset password'
      : reg
        ? admin
          ? 'Create admin account'
          : 'Create account'
        : admin
          ? 'Admin sign in'
          : 'Sign in to continue'
  const flash = !reg && !forgot && !reset && window.history.state?.usr?.reset
  const badLink = reset && (!qs.get('token') || !qs.get('email'))

  return (
    <div className="au au-pro relative grid min-h-screen overflow-hidden lg:grid-cols-[1.12fr_1fr]">
      <style>{AUTH_CSS + AUTH_PRO_CSS + SHORT_CSS}</style>
      <MovingBg />

      {/* phones and tablets: the big left side shrinks to a brand header */}
      <header className="relative flex items-center justify-between gap-3 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] lg:hidden">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <div>
            <Brand size="text-2xl" />
            <p className="hidden text-xs text-violet-100/75 min-[460px]:block">Build &bull; Collaborate &bull; Achieve</p>
          </div>
        </div>
        <HomeLink />
      </header>

      {admin && !forgot && !reset ? <AdminShowcase /> : <Showcase mode={mode} />}

      <main className="au-main relative flex items-center justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="absolute right-8 top-8 hidden lg:block">
          <HomeLink />
        </div>
        <form
          key={`${portal}-${mode}`}
          onSubmit={submit}
          noValidate={false}
          className="au-card au-in w-full max-w-[470px] rounded-[28px] px-6 py-8 sm:px-10 sm:py-10"
        >
          <div className="au-head mb-7 text-center">
            <div className="hidden lg:block">
              <div className="au-logo mb-3 flex justify-center">
                <Logo size={64} />
              </div>
              <Brand size="text-4xl" />
            </div>
            <h1 className="text-xl lg:mt-3 font-normal text-white/95">{title}</h1>
            {admin && !forgot && !reset && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-xs text-violet-200">
                <ShieldCheck size={13} /> Restricted area for administrators
              </p>
            )}
          </div>

          {!forgot && !reset && (
            <div role="tablist" aria-label="Account type" className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1 text-sm">
              {[
                [false, 'Member', reg ? '/register' : '/login'],
                [true, 'Admin', reg ? '/admin/register' : '/admin/login'],
              ].map(([a, t, to]) => (
                <Link
                  key={t}
                  to={to}
                  role="tab"
                  aria-selected={admin === a}
                  className={`rounded-lg py-2 text-center font-medium transition ${admin === a ? 'au-grad text-white shadow' : 'text-violet-200/80 hover:text-white'}`}
                >
                  {t}
                </Link>
              ))}
            </div>
          )}

          {badLink && <Alert>This reset link is incomplete. Please ask for a new one.</Alert>}
          {flash && <Alert ok>Password updated. Please sign in with your new password.</Alert>}

          {reg && (
            <div className="mb-4">
              <Label id="au-name">Full name</Label>
              <Field id="au-name" icon={User} value={f.name} onChange={set('name')} placeholder="Your full name" autoComplete="name" required />
            </div>
          )}
          <div className="mb-4">
            <Label id="au-email">Email address</Label>
            <Field
              id="au-email"
              icon={Mail}
              type="email"
              value={f.email}
              onChange={set('email')}
              placeholder="Enter your email address"
              autoComplete="email"
              readOnly={reset && !!qs.get('email')}
              required
            />
          </div>
          {!forgot && (
            <div className="mb-4">
              <Label id="au-pw">{reset ? 'New password' : 'Password'}</Label>
              <Field
                id="au-pw"
                icon={Lock}
                type={pwType}
                value={f.password}
                onChange={set('password')}
                placeholder={reset ? 'Enter a new password' : 'Enter your password'}
                autoComplete={reg || reset ? 'new-password' : 'current-password'}
                right={eye(show, setShow, 'password')}
                required
              />
              {(reg || reset) && f.password && <Strength pw={f.password} />}
            </div>
          )}
          {(reg || reset) && (
            <div className="mb-4">
              <Label id="au-cf">Confirm password</Label>
              <Field
                id="au-cf"
                icon={Lock}
                type={pwType}
                value={f.confirm}
                onChange={set('confirm')}
                placeholder="Repeat password"
                autoComplete="new-password"
                bad={!!f.confirm && f.confirm !== f.password}
                required
              />
            </div>
          )}
          {reg && admin && (
            <div className="mb-4">
              <Label id="au-code">Admin code</Label>
              <Field
                id="au-code"
                icon={KeyRound}
                type={showCode ? 'text' : 'password'}
                value={f.adminCode}
                onChange={set('adminCode')}
                placeholder="Enter admin code"
                autoComplete="off"
                right={eye(showCode, setShowCode, 'admin code')}
                required
              />
            </div>
          )}

          {mode === 'login' && (
            <div className="mb-5 flex items-center justify-between gap-3 text-sm">
              <label className="flex cursor-pointer select-none items-center gap-2.5 text-white/90">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="peer sr-only" />
                <span className="grid h-5 w-5 place-items-center rounded-md border border-violet-400/60 bg-black/20 text-white transition peer-checked:border-transparent peer-checked:bg-violet-600 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-300">
                  <Check size={14} strokeWidth={3} className={remember ? 'opacity-100' : 'opacity-0'} />
                </span>
                Remember me
              </label>
              <Link to="/forgot-password" className="font-medium text-violet-300 hover:text-violet-200">
                Forgot password?
              </Link>
            </div>
          )}

          {(local || error) && <Alert>{local || error}</Alert>}
          {note && <Alert ok>{note}</Alert>}

          <button
            disabled={busy || badLink}
            className="au-grad inline-flex w-full items-center justify-center gap-2.5 rounded-xl px-4 py-3.5 text-base font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Please wait…
              </>
            ) : forgot ? (
              <>
                <Send size={18} /> Send reset link
              </>
            ) : reset ? (
              <>
                <KeyRound size={18} /> Update password
              </>
            ) : reg ? (
              <>
                <UserPlus size={18} /> Create account
              </>
            ) : (
              <>
                <LogIn size={18} /> Sign In
              </>
            )}
          </button>

          {!admin && (mode === 'login' || reg) && <Social />}

          <p className="mt-6 text-center text-sm text-violet-100/80">
            {forgot || reset ? (
              <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-violet-300 hover:text-violet-200">
                <ArrowLeft size={15} /> Back to sign in
              </Link>
            ) : (
              <>
                {reg ? 'Already have an account? ' : "Don't have an account? "}
                <Link className="font-semibold text-violet-300 hover:text-violet-200" to={`${base}${reg ? '/login' : '/register'}`}>
                  {reg ? 'Sign in' : 'Sign Up'}
                </Link>
              </>
            )}
          </p>
        </form>
      </main>
    </div>
  )
}
