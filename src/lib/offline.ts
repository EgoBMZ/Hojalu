import { relaxedSimd, simd } from 'wasm-feature-detect'
import type { Language } from './types'

/** Lo rellena vite.config.ts: nombre de la caché y archivos [ruta, bytes] del motor de lectura. */
declare const __PACK__: { cache: string; files: [string, number][] }

export interface OfflineState {
  /** `idle`: falta por descargar. `ready`: lee sin conexión. */
  pack: 'checking' | 'idle' | 'downloading' | 'ready' | 'failed'
  /** De 0 a 1 mientras se descarga. */
  progress: number
  /** Tamaño de la descarga en MB. */
  size: number
  /** El navegador ofrece instalar con un botón. */
  canPrompt: boolean
  /** Hay una versión nueva esperando. */
  update: boolean
}

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const WANTED = 'sin-conexion'

export const supported = !import.meta.env.DEV && 'serviceWorker' in navigator && 'caches' in globalThis
export const standalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
/** iPhone y iPad no tienen botón de instalar: se hace desde el menú Compartir. El iPad dice ser un Mac. */
export const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

let state: OfflineState = { pack: 'checking', progress: 0, size: 0, canPrompt: false, update: false }
let installPrompt: InstallPrompt | null = null
let registration: ServiceWorkerRegistration | undefined
const listeners = new Set<() => void>()

const set = (change: Partial<OfflineState>) => {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}
export const getOffline = () => state
export const subscribeOffline = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

const absolute = (path: string) => new URL(path, document.baseURI).href

/** La variante del motor que usará este equipo; mismo criterio que tesseract.js. */
async function engineFile() {
  const variant = (await relaxedSimd()) ? '-relaxedsimd' : (await simd()) ? '-simd' : ''
  return `vendor/tesseract/tesseract-core${variant}-lstm.wasm.js`
}

async function packFiles() {
  const engine = await engineFile()
  return __PACK__.files.filter(([path]) => !path.includes('tesseract-core') || path === engine)
}

async function savedUrls() {
  const cache = await caches.open(__PACK__.cache)
  return new Set((await cache.keys()).map((request) => request.url))
}

/** ¿Está en este equipo lo necesario para leer fotos en este idioma? */
export async function canReadOffline(language: Language) {
  if (!supported) return false
  const needed = ['vendor/tesseract/worker.min.js', await engineFile(), ...language.split('+').map((l) => `vendor/tesseract/${l}.traineddata.gz`)]
  const saved = await savedUrls().catch(() => new Set<string>())
  return needed.every((path) => saved.has(absolute(path)))
}

async function check() {
  const [files, saved] = await Promise.all([packFiles(), savedUrls()])
  const missing = files.filter(([path]) => !saved.has(absolute(path)))
  const size = files.reduce((sum, [, bytes]) => sum + bytes, 0) / 1e6
  set({ size, pack: missing.length || !registration?.active ? 'idle' : 'ready' })
}

/** Descarga lo que falte. Si se corta, la próxima vez sigue donde quedó. */
export async function download() {
  if (!supported || state.pack === 'downloading') return
  set({ pack: 'downloading', progress: 0 })
  try {
    localStorage.setItem(WANTED, '1')
  } catch {
    // Navegación privada sin almacenamiento.
  }
  void navigator.storage?.persist?.()
  try {
    const [files, saved] = await Promise.all([packFiles(), savedUrls()])
    const cache = await caches.open(__PACK__.cache)
    const total = files.reduce((sum, [, bytes]) => sum + bytes, 0)
    let done = 0
    const queue = [...files]
    const next = async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        const url = absolute(file[0])
        if (!saved.has(url)) {
          const response = await fetch(url, { cache: 'no-cache' })
          if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error(`No se pudo descargar ${file[0]}`)
          // Normalmente ya lo guardó el service worker al pasar por él.
          if (!(await cache.match(url, { ignoreVary: true }))) await cache.put(url, response)
        }
        done += file[1]
        set({ progress: done / total })
      }
    }
    await Promise.all(Array.from({ length: 5 }, next))
    // La app en sí también tiene que estar guardada.
    await navigator.serviceWorker.ready
    set({ pack: 'ready', progress: 1 })
  } catch (error) {
    console.warn('Descarga sin conexión:', error)
    set({ pack: 'failed' })
  }
}

export async function install() {
  const prompt = installPrompt
  if (!prompt) return
  // El navegador solo deja usar cada aviso una vez.
  installPrompt = null
  await prompt.prompt()
  const { outcome } = await prompt.userChoice
  set({ canPrompt: false })
  if (outcome === 'accepted') void download()
}

export function applyUpdate() {
  if (!registration?.waiting) return location.reload()
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  registration.waiting.postMessage('update')
}

/** Se llama una vez al arrancar. */
export async function startOffline() {
  if (!supported) return
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt = event as InstallPrompt
    set({ canPrompt: true })
  })
  addEventListener('appinstalled', () => {
    set({ canPrompt: false })
    void download()
  })
  try {
    const current = await navigator.serviceWorker.register(absolute('sw.js'))
    registration = current
    const watch = () => {
      // Solo es una actualización si ya había una versión en marcha.
      if (current.waiting && navigator.serviceWorker.controller) set({ update: true })
    }
    watch()
    current.addEventListener('updatefound', () => current.installing?.addEventListener('statechange', watch))
    await navigator.serviceWorker.ready
    await check()
    let wanted = standalone
    try {
      wanted ||= localStorage.getItem(WANTED) === '1'
    } catch {
      // Navegación privada sin almacenamiento.
    }
    // Instalada, o ya pedida antes: se completa sola (también si una versión nueva trae otro motor).
    if (wanted && getOffline().pack !== 'ready') {
      if (navigator.onLine) void download()
      else addEventListener('online', () => void download(), { once: true })
    }
  } catch (error) {
    console.warn('Sin modo sin conexión:', error)
    set({ pack: 'failed' })
  }
}
