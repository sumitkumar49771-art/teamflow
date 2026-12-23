import { reportError } from './reportErrors'
import { Component } from 'react'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'

// After a new deploy the old page may ask for a script file that no longer exists: that needs a reload, not a "bug" message.
const isStaleBuild = (e) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(
    `${e?.name} ${e?.message}`
  )

// Catches a crash while a screen is drawing, so the person sees a clear message and a way out instead of a blank white page.
// scope="app": last resort around everything. scope="page": around one page, so the menu keeps working.
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error, info) {
    reportError(error)
    console.error('Screen crashed:', error, info?.componentStack)
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const stale = isStaleBuild(error)
    const app = this.props.scope === 'app'
    return (
      <div role="alert" className={`grid place-items-center px-4 ${app ? 'min-h-screen' : 'py-16'}`}>
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white">
            TF
          </span>
          <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-amber-50 text-amber-500">
            <AlertTriangle size={20} />
          </div>
          <h1 className="text-lg font-semibold text-slate-800">{stale ? 'A new version of TeamFlow is ready' : 'Something went wrong on this screen'}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {stale
              ? 'Please reload the page to get the latest version. Your work is saved.'
              : 'Your data is safe. Reload the page, or go back to the start and try again.'}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <RefreshCw size={15} />
              Reload page
            </button>
            <a
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Home size={15} />
              Go to start
            </a>
          </div>
          {!stale && (
            <details className="mt-4 text-left text-xs text-slate-400">
              <summary className="cursor-pointer text-center">Technical details (for support)</summary>
              <p className="mt-2 break-words rounded bg-slate-50 p-2 font-mono">{String(error?.message || error).slice(0, 300)}</p>
            </details>
          )}
        </div>
      </div>
    )
  }
}
