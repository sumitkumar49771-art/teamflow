import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

// Light / dark switch. The choice is remembered in this browser; the dark colours are in index.css.
const apply = (dark) => document.documentElement.classList.toggle('dark', dark)
const stored = () => {
  try {
    return localStorage.getItem('theme')
  } catch {
    return null
  }
} // 'light' | 'dark' | 'system'
const wantsDark = (mode) => mode === 'dark' || (mode === 'system' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches)
apply(wantsDark(stored()))
// "Match my device" follows the system setting while it is chosen
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (stored() === 'system') apply(wantsDark('system'))
})
export const getTheme = () => stored() || 'light'
export const setTheme = (mode) => {
  try {
    localStorage.setItem('theme', mode)
  } catch {
    /* not remembered */
  }
  apply(wantsDark(mode))
}
// the theme saved on the account is used on a device where nothing was picked yet
export const adoptAccountTheme = (mode) => {
  if (mode && !stored()) setTheme(mode)
}

export function ThemeToggle() {
  const dark = useDark()
  const flip = () => setTheme(dark ? 'light' : 'dark')
  return (
    <button
      onClick={flip}
      aria-label={dark ? 'Light mode' : 'Dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className="grid h-9 w-9 place-items-center rounded-full text-slate-700 hover:bg-slate-200/70"
    >
      {dark ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  )
}

// true while the page is in dark mode; charts use it because their colours are props, not CSS
export function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const el = document.documentElement
    const sync = () => setDark(el.classList.contains('dark'))
    const mo = new MutationObserver(sync)
    mo.observe(el, { attributes: true, attributeFilter: ['class'] })
    sync()
    return () => mo.disconnect()
  }, [])
  return dark
}
