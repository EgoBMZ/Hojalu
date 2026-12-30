/*
 * Service worker: hace que la app se abra y lea sin conexión.
 * vite.config.ts rellena las tres constantes y lo publica como sw.js.
 *
 * SHELL: la app en sí; se guarda entera al instalarse y cambia con cada versión.
 * PACK:  motor de lectura e idiomas (pesado); solo cambia si cambian esos archivos.
 */
const SHELL = '__SHELL__'
const PACK = '__PACK__'
const FILES = ['__FILES__']

// Otras webs pueden compartir dominio (GitHub Pages): solo se tocan las cachés propias.
const OURS = 'extractor-'
const scope = new URL(self.registration.scope)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      // Otra pestaña puede estar leyendo un libro con la versión anterior: sus archivos se quedan.
      if (windows.length <= 1)
        for (const name of await caches.keys())
          if (name.startsWith(OURS) && name !== SHELL && name !== PACK) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'update') void self.skipWaiting()
})

async function respond(request) {
  const url = new URL(request.url)
  const path = url.pathname.slice(scope.pathname.length)
  if (request.mode === 'navigate') {
    if (path !== '' && path !== 'index.html') return fetch(request)
    return (await (await caches.open(SHELL)).match('./', { ignoreVary: true })) ?? fetch(request)
  }
  const saved = await caches.match(request.url, { ignoreVary: true })
  if (saved) return saved
  const pack = path.startsWith('vendor/')
  if (!pack && !path.startsWith('assets/')) return fetch(request)
  const response = await fetch(request.url, { cache: 'no-cache' })
  // Algunos servidores responden con la portada cuando falta un archivo: eso no se guarda.
  if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
    try {
      await (await caches.open(pack ? PACK : SHELL)).put(request.url, response.clone())
    } catch {
      // Sin espacio: funciona igual mientras haya conexión.
    }
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope.href)) return
  event.respondWith(respond(request))
})
