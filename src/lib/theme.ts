import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'

// El script de index.html aplica el tema antes de dibujar nada; aquí se cambia después.
const KEY = 'tema'
const system = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
const root = document.documentElement

function chosen(): Theme | null {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    return null
  }
}

const current = (): Theme => (root.dataset.theme === 'dark' ? 'dark' : 'light')

function apply(theme: Theme) {
  if (theme === current()) return
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#161513' : '#f6f5f2')
  listeners.forEach((listener) => listener())
}

const follow = () => apply(chosen() ?? (system.matches ? 'dark' : 'light'))
// Mientras no se elija uno, acompaña al dispositivo. Las demás pestañas también se enteran.
system.addEventListener('change', follow)
addEventListener('storage', (event) => event.key === KEY && follow())

/** Cambia el tema; si el navegador puede, se extiende en círculo desde el punto tocado. */
export function setTheme(theme: Theme, from?: DOMRect) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Navegación privada sin almacenamiento.
  }
  if (!from || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply(theme)
  const x = from.left + from.width / 2
  const y = from.top + from.height / 2
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.classList.add('theme-change')
  const change = document.startViewTransition(() => flushSync(() => apply(theme)))
  change.ready.then(
    () =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    () => {},
  )
  void change.finished.finally(() => root.classList.remove('theme-change'))
}

export const useTheme = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, current)
