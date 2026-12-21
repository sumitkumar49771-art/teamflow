import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

// The robot card at the bottom of the sidebar. The text and the place the button leads to follow the page you are on.
const COPY = {
  '/': ['Automate your workflows effortlessly!', 'Create Automation', '/workflows'],
  '/projects': ['Work Smarter with TeamFlow!', 'Explore AI Features', '/impact'],
  '/tasks': ['Stay Productive with TeamFlow!', 'Explore Features', '/workflows'],
  '/team': ['Build a stronger team with TeamFlow!', 'Explore Features', '/chat'],
  '/chat': ['Stay Connected with TeamFlow!', 'Explore Features', '/team'],
  '/impact': ['Understand a change before you make it!', 'Open Risk Predictor', '/predictor'],
  '/workflows': ['Automate more with TeamFlow!', 'Create Automation', '/workflows'],
}
const FALLBACK = ['Work Smarter with TeamFlow!', 'Explore AI Features', '/impact']

function Robot() {
  return (
    <svg aria-hidden viewBox="0 0 80 72" className="h-11 w-11">
      <path d="M40 6v8" stroke="#a5b4fc" strokeWidth="2.5" strokeLinecap="round" /><circle cx="40" cy="5" r="3.2" fill="#22d3ee" />
      <rect x="12" y="14" width="56" height="40" rx="18" fill="#e0e7ff" /><rect x="18" y="21" width="44" height="26" rx="13" fill="#1e1b4b" />
      <circle cx="31" cy="34" r="4.5" fill="#22d3ee" /><circle cx="49" cy="34" r="4.5" fill="#22d3ee" /><path d="M35 42q5 4 10 0" stroke="#22d3ee" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="5" y="28" width="7" height="14" rx="3.5" fill="#818cf8" /><rect x="68" y="28" width="7" height="14" rx="3.5" fill="#818cf8" />
      <path d="M24 56h32l-4 12H28z" fill="#6366f1" /><path d="M70 10l1.4 3.2 3.2 1.4-3.2 1.4L70 19l-1.4-3-3.2-1.4 3.2-1.4zM8 12l1 2.2 2.2 1-2.2 1L8 18.4l-1-2.2-2.2-1 2.2-1z" fill="#fde68a" />
    </svg>
  )
}

export default function PromoCard() {
  const { pathname } = useLocation()
  const [title, label, to] = COPY[pathname] || FALLBACK
  // shown only when the window is tall enough, so it never pushes the menu into a scroll
  return (
    <aside aria-label="Tip" className="mt-3 hidden shrink-0 flex-col items-center rounded-2xl border border-indigo-400/25 bg-gradient-to-b from-indigo-500/25 to-violet-500/10 p-2.5 text-center [@media(min-height:780px)]:flex">
      <Robot />
      <p className="mt-1 text-sm font-semibold leading-snug text-white">{title}</p>
      <Link to={to} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-900/40 hover:brightness-110">{label}<ArrowRight size={13} /></Link>
    </aside>
  )
}
