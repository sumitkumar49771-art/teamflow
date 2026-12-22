import { Link } from 'react-router-dom'
import { LogIn, ArrowRight, FolderKanban, MessageSquare, BarChart3, Workflow, Brain, ShieldCheck } from 'lucide-react'
import { AUTH_CSS, Logo, Brand } from './Auth'

// Public start page for visitors who are not signed in. Same dark-purple look as the sign-in pages.
const FEATURES = [
  [FolderKanban, 'Projects & Kanban', 'Plan projects and move tasks across To Do, In Progress, Review and Done.'],
  [MessageSquare, 'Team chat', 'Talk to your team, share files and keep every project conversation in one place.'],
  [BarChart3, 'Real-time analytics', 'See progress, workload and risks as they change, with clear charts.'],
  [Workflow, 'Smart workflows', 'Automate repeated work with a visual builder instead of doing it by hand.'],
  [Brain, 'Company Brain', 'Ask questions and get answers from your own team knowledge, with sources.'],
  [ShieldCheck, 'Secure & reliable', 'Role-based access, protected sessions and a full audit trail.'],
]

export default function Home() {
  return (
    <div className="au min-h-screen">
      <style>{AUTH_CSS}</style>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
        <Link to="/" className="flex items-center gap-3" aria-label="TeamFlow home">
          <Logo size={44} />
          <Brand size="text-2xl" />
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link to="/login" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-white/90 transition hover:bg-white/10">
            <LogIn size={16} /> Sign in
          </Link>
          <Link
            to="/register"
            className="au-grad rounded-full px-5 py-2 font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-6 px-5 pb-6 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-14">
          <div>
            <h1 className="text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
              Your team&rsquo;s work, <span className="au-title-acc">in one flow.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-snug text-violet-100/80">
              Projects, Kanban tasks, team chat and analytics together, so everyone knows what to do next.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="au-grad inline-flex items-center gap-2 rounded-xl px-6 py-3.5 font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110"
              >
                Create free account <ArrowRight size={18} />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 px-6 py-3.5 font-medium text-white transition hover:bg-white/10"
              >
                Sign in
              </Link>
            </div>
          </div>
          <img
            src="/auth-team.webp"
            alt="A team collaborating around a laptop"
            width="880"
            height="456"
            className="au-art pointer-events-none w-full select-none object-contain"
            style={{
              WebkitMaskImage:
                'linear-gradient(to right, transparent, #000 14%, #000 84%, transparent), linear-gradient(to bottom, transparent, #000 26%, #000 80%, transparent)',
              WebkitMaskComposite: 'source-in',
              maskImage:
                'linear-gradient(to right, transparent, #000 14%, #000 84%, transparent), linear-gradient(to bottom, transparent, #000 26%, #000 80%, transparent)',
              maskComposite: 'intersect',
            }}
          />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 pt-6 sm:px-8" aria-label="Features">
          <ul className="grid gap-x-10 gap-y-8 border-t border-violet-400/20 pt-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, t, d]) => (
              <li key={t}>
                <h2 className="flex items-center gap-2.5 text-lg font-semibold">
                  <Icon size={20} className="text-violet-300" aria-hidden="true" />
                  {t}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-violet-100/75">{d}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl gap-5 px-5 pb-8 text-sm text-violet-100/75 sm:px-8">
        <a href="/privacy.html" className="hover:text-white">Privacy Policy</a>
        <a href="/terms.html" className="hover:text-white">Terms of Service</a>
      </footer>
    </div>
  )
}
