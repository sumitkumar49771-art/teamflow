import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { isMac, openPalette } from './CommandPalette'

// Header search box.
//  - On the Tasks page it filters live while you type (debounced, written to ?q= in the URL).
//  - On any other page, Enter opens the full search (tasks, projects and team members) with what you typed.
//  - "/" focuses it, Esc clears it, the X button clears it, and the Ctrl/Cmd+K badge opens the full search palette.
// The ellipsis is written as \u2026 so it can never show up as garbled characters if a file is saved with the wrong encoding.
const PLACEHOLDER = 'Search projects, tasks, or team members\u2026'
const TASKS_PLACEHOLDER = 'Search tasks\u2026' // on the Tasks page the box filters that list live
const typing = (el) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)

export default function HeaderSearch() {
  const { pathname } = useLocation()
  const [sp, setSp] = useSearchParams()
  const onTasks = pathname === '/tasks'
  const urlQ = onTasks ? sp.get('q') || '' : ''

  const [value, setValue] = useState(urlQ)
  const inputRef = useRef(null)
  const timer = useRef(null)
  const sent = useRef(urlQ) // last value we wrote to the URL, so our own update is never echoed back over what you are typing

  // follow the URL when it changes from outside (back button, a link, leaving the Tasks page)
  useEffect(() => {
    if (urlQ !== sent.current) {
      sent.current = urlQ
      setValue(urlQ)
    }
  }, [urlQ])

  useEffect(() => () => clearTimeout(timer.current), [])

  // "/" jumps to the search box (ignored while typing somewhere else)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement)) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const push = useCallback(
    (text) => {
      const v = text.trim()
      sent.current = v
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev)
          if (v) n.set('q', v)
          else n.delete('q')
          return n
        },
        { replace: true }
      )
    },
    [setSp]
  )

  const change = (e) => {
    const v = e.target.value
    setValue(v)
    if (!onTasks) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => push(v), 200)
  }

  const submit = (e) => {
    e.preventDefault()
    clearTimeout(timer.current)
    const v = value.trim()
    if (onTasks) push(v)
    else {
      openPalette(v)
      setValue('')
    }
    inputRef.current?.blur()
  }

  const clear = () => {
    clearTimeout(timer.current)
    setValue('')
    if (onTasks) push('')
    inputRef.current?.focus()
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return
    if (value) {
      e.preventDefault()
      clear()
    } else inputRef.current?.blur()
  }

  return (
    <form
      role="search"
      onSubmit={submit}
      className="group flex min-w-0 flex-1 max-w-md items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm shadow-sm transition hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10"
    >
      <Search size={16} className="shrink-0 text-slate-400 transition-colors group-focus-within:text-blue-500" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={change}
        onKeyDown={onKeyDown}
        placeholder={onTasks ? TASKS_PLACEHOLDER : PLACEHOLDER}
        aria-label={onTasks ? 'Search tasks' : 'Search projects, tasks or team members'}
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        className="header-search-input min-w-0 flex-1 bg-transparent text-slate-800 placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={14} />
        </button>
      ) : (
        <button
          type="button"
          onClick={openPalette}
          aria-label="Open full search (command palette)"
          title="Search everything"
          className="hidden shrink-0 items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 transition hover:border-slate-300 hover:text-slate-600 sm:flex"
        >
          {isMac ? '\u2318K' : 'Ctrl K'}
        </button>
      )}
    </form>
  )
}
