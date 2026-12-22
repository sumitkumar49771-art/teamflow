import { Link } from 'react-router-dom'
import { FolderPlus } from 'lucide-react'

// Shown instead of an empty dropdown and empty panels while loading, on error, or with no project
export default function NoProjects({ title, loading, error }) {
  return (
    <div className="rounded-2xl bg-slate-900 p-6 text-center text-slate-100">
      <h1 className="text-xl font-bold text-white">{title}</h1>
      {loading ? (
        <p role="status" className="mt-3 text-sm text-slate-400">
          Loading your projects…
        </p>
      ) : error ? (
        <>
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
          <button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white">
            Try again
          </button>
        </>
      ) : (
        <>
          <FolderPlus size={40} className="mx-auto mt-4 text-indigo-400" />
          <p className="mt-3 text-sm text-slate-300">You are not in any project yet. Create one, or ask a project owner to add you.</p>
          <Link to="../projects" relative="path" className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">
            Go to Projects
          </Link>
        </>
      )}
    </div>
  )
}
