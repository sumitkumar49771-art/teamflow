import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

// Light / dark switch. The choice is remembered in this browser; the dark colours are in index.css.
const apply = (dark) => document.documentElement.classList.toggle('dark', dark)
let saved = false
try { saved = localStorage.getItem('theme') === 'dark' } catch { /* storage blocked: start light */ }
apply(saved)

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const flip = () => { apply(!dark); setDark(!dark); try { localStorage.setItem('theme', dark ? 'light' : 'dark') } catch { /* not remembered */ } }
  return <button onClick={flip} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Light mode' : 'Dark mode'} className="grid h-9 w-9 place-items-center rounded-full text-slate-700 hover:bg-slate-200/70">{dark ? <Moon size={19} /> : <Sun size={19} />}</button>
}

// true while the page is in dark mode; charts use it because their colours are props, not CSS
export function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const el = document.documentElement; const sync = () => setDark(el.classList.contains('dark'))
    const mo = new MutationObserver(sync); mo.observe(el, { attributes: true, attributeFilter: ['class'] }); sync()
    return () => mo.disconnect()
  }, [])
  return dark
}
