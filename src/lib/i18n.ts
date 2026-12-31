import { useSyncExternalStore } from 'react'

export type Lang = 'es' | 'en'

const KEY = 'idioma-web' // «idioma» a secas es el del último libro
const listeners = new Set<() => void>()

/** Lo que eligió el usuario; si no, español en dispositivos en español e inglés en los demás. */
function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'es' || saved === 'en') return saved
  } catch {
    // Navegación privada sin almacenamiento.
  }
  return /^es\b/i.test(navigator.languages?.[0] ?? navigator.language) ? 'es' : 'en'
}

let lang = detect()

/** Cada texto se escribe en los dos idiomas en el mismo sitio: así no se olvida ninguno. */
export const t = <T>(es: T, en: T): T => (lang === 'es' ? es : en)

/** Pone el idioma también fuera de React: pestaña, lectores de pantalla y app instalada. */
export function describePage() {
  document.documentElement.lang = lang
  document.title = t('Hojalu: convierte tus libros de PDF a texto', 'Hojalu: turn your PDF books into text')
  document.querySelector('meta[name="description"]')?.setAttribute(
    'content',
    t(
      'Saca el texto limpio de tus libros en PDF, normales o escaneados, desde el móvil y sin que el archivo salga de tu equipo.',
      'Get clean text from your PDF books, digital or scanned, on your phone. The file never leaves your device.',
    ),
  )
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', t('./manifest.webmanifest', './manifest.en.webmanifest'))
}

export function setLang(next: Lang) {
  if (next === lang) return
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Navegación privada sin almacenamiento.
  }
  describePage()
  listeners.forEach((listener) => listener())
}

/** App lo usa para volver a dibujarse entera al cambiar de idioma. */
export const useLang = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => lang,
  )
