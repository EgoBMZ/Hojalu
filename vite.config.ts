import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { SITE } from './src/site.ts'

/**
 * Copia a public/vendor los binarios que PDF.js y Tesseract cargan en tiempo de
 * ejecución. Así todo se sirve desde el propio sitio y nada depende de un CDN.
 */
function vendorAssets(pack: Pack): Plugin {
  return {
    name: 'vendor-assets',
    config(_, { mode }) {
      if (mode === 'test') return { define: { __PACK__: JSON.stringify(pack) } }
      const nm = join(import.meta.dirname, 'node_modules')
      const out = join(import.meta.dirname, 'public/vendor')
      for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs'])
        cpSync(join(nm, 'pdfjs-dist', dir), join(out, 'pdfjs', dir), { recursive: true })
      mkdirSync(join(out, 'tesseract'), { recursive: true })
      cpSync(join(nm, 'tesseract.js/dist/worker.min.js'), join(out, 'tesseract/worker.min.js'))
      for (const file of readdirSync(join(nm, 'tesseract.js-core')))
        if (file.endsWith('lstm.wasm.js'))
          cpSync(join(nm, 'tesseract.js-core', file), join(out, 'tesseract', file))
      for (const lang of ['eng', 'spa'])
        cpSync(
          join(nm, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
          join(out, `tesseract/${lang}.traineddata.gz`),
        )
      // Las licencias y las versiones sin WebAssembly no hacen falta para leer sin conexión.
      const files = listFiles(out).filter((file) => !/LICENSE|nowasm/.test(file))
      pack.cache = `extractor-lector-${fingerprint(out, files)}`
      pack.files = files.map((file) => [`vendor/${file}`, statSync(join(out, file)).size])
      return { define: { __PACK__: JSON.stringify(pack) } }
    },
  }
}

interface Pack {
  cache: string
  files: [string, number][]
}

const listFiles = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1).split(sep).join('/'))
    .sort()

function fingerprint(dir: string, files: string[]) {
  const hash = createHash('sha256')
  for (const file of files) hash.update(file).update(readFileSync(join(dir, file)))
  return hash.digest('hex').slice(0, 12)
}

/**
 * Guarda en public/stars.json las estrellas del repositorio. Se piden aquí y no en el
 * navegador para no enviar visitas a GitHub. Si falla, la web no muestra el número.
 */
function starCount(): Plugin {
  let checked = 0
  async function update() {
    checked = Date.now()
    const token = process.env.GITHUB_TOKEN
    try {
      const response = await fetch(SITE.repo.replace('https://github.com/', 'https://api.github.com/repos/'), {
        headers: token ? { authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(5000),
      })
      const { stargazers_count: stars } = (await response.json()) as { stargazers_count?: number }
      if (!response.ok || !Number.isInteger(stars)) throw new Error(`GitHub respondió ${response.status}`)
      writeFileSync(join(import.meta.dirname, 'public/stars.json'), JSON.stringify({ stars }))
    } catch (error) {
      console.warn('No se pudieron contar las estrellas:', error instanceof Error ? error.message : error)
    }
  }
  return {
    name: 'star-count',
    async config(_, { mode }) {
      if (mode !== 'test' && SITE.repo) await update()
    },
    // El servidor de desarrollo puede pasar días abierto: al recargar se vuelve a contar,
    // como mucho cada 2 minutos porque GitHub limita las consultas a 60 por hora.
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (!SITE.repo || !request.url?.startsWith('/stars.json') || Date.now() - checked < 120_000) return next()
        void update().then(() => next())
      })
    },
  }
}

/** Publica src/sw.js con la lista de archivos de esta versión. */
function serviceWorker(pack: Pack): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    writeBundle({ dir }) {
      const files = listFiles(dir!).filter(
        // De las letras solo se guardan las latinas; las demás se piden si aparecen en un libro.
        // stars.json cambia a diario y no debe contar como una versión nueva de la app.
        (file) => file !== 'sw.js' && file !== 'stars.json' && !file.startsWith('vendor/') && !/(cyrillic|greek|vietnamese)/.test(file),
      )
      const source = readFileSync(join(import.meta.dirname, 'src/sw.js'), 'utf8')
      const version = createHash('sha256').update(fingerprint(dir!, files)).update(source).digest('hex').slice(0, 12)
      // Se pide «./» y no index.html: muchos servidores redirigen el segundo, y eso no vale para abrir la app.
      const urls = files.map((file) => (file === 'index.html' ? './' : `./${file}`))
      writeFileSync(
        join(dir!, 'sw.js'),
        source
          .replace("'__SHELL__'", JSON.stringify(`extractor-app-${version}`))
          .replace("'__PACK__'", JSON.stringify(pack.cache))
          .replace("['__FILES__']", JSON.stringify(urls)),
      )
    },
  }
}

const pack: Pack = { cache: '', files: [] }

export default defineConfig({
  // Rutas relativas: el build funciona también dentro de una subcarpeta.
  base: './',
  plugins: [vendorAssets(pack), starCount(), react(), serviceWorker(pack)],
  worker: { format: 'es' },
})
