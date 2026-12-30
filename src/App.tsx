import { AnimatePresence, domMax, LazyMotion, m, MotionConfig } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Home from './components/home/Home'
import Face from './components/ui/Face'
import { deleteDoc, getDoc, listDocs } from './lib/db'
import { listen, tell } from './lib/tabs'
import { EASE_EDITORIAL } from './lib/motion'
import type { BookSession } from './lib/session'
import type { Language } from './lib/types'

// El motor de PDF pesa: se descarga aparte para que la portada abra al instante en el móvil.
const loadEngine = () => Promise.all([import('./lib/session'), import('./components/book/Workspace')])
const Workspace = lazy(() => import('./components/book/Workspace'))

function explain(error: unknown) {
  const name = error instanceof Error ? error.name : ''
  if (name === 'PasswordException') return 'Este PDF tiene contraseña. Guarda una copia sin protección y vuelve a abrirla.'
  if (name === 'InvalidPDFException') return 'El archivo no es un PDF válido o está dañado.'
  return `No se pudo abrir el PDF. ${error instanceof Error ? error.message : ''}`
}

const screen = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.3, ease: EASE_EDITORIAL },
}

const defaultLanguage = (): Language => {
  try {
    const last = localStorage.getItem('idioma') as Language | null
    if (last) return last
  } catch {
    // Navegación privada sin almacenamiento.
  }
  return navigator.language.startsWith('es') ? 'spa' : 'eng'
}

/** Libro que estaba abierto en esta entrada del historial: sobrevive a recargar la página. */
const bookInHistory = (): string | null => {
  const book = (history.state as { book?: unknown } | null)?.book
  return typeof book === 'string' ? book : null
}

export default function App() {
  const input = useRef<HTMLInputElement>(null)
  const [session, setSession] = useState<BookSession | null>(null)
  // Ya había texto de este libro y se volvió a elegir el archivo: conviene explicarlo.
  const [known, setKnown] = useState(false)
  const [restoring, setRestoring] = useState(() => bookInHistory() !== null)
  const [opening, setOpening] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    // Con la portada ya visible, se adelanta la descarga.
    const timer = setTimeout(() => void loadEngine().catch(() => {}), 1500)
    return () => clearTimeout(timer)
  }, [])

  const open = useCallback(async (file: Blob, name: string, language: Language, from: 'list' | 'file' | 'history' = 'list') => {
    setProblem(null)
    setOpening(name)
    try {
      const [{ BookSession }] = await loadEngine()
      const opened = await BookSession.open(file, name, language)
      opened.refreshOutdated()
      // Una entrada en el historial: el gesto de volver del móvil cierra el libro, no la web.
      if (from !== 'history') history.pushState({ book: opened.doc.id }, '')
      setKnown(from === 'file' && opened.pages.size > 0)
      scrollTo(0, 0)
      setSession(opened)
    } catch (cause) {
      setProblem(explain(cause))
    } finally {
      setOpening(null)
    }
  }, [])

  /** Abre el libro que corresponde a esta entrada del historial, si lo hay. */
  const restore = useCallback(async () => {
    const id = bookInHistory()
    if (!id) return
    setRestoring(true)
    const doc = await getDoc(id).catch(() => undefined)
    if (doc?.file) await open(doc.file, doc.name, doc.language, 'history')
    else {
      history.replaceState(null, '')
      // En navegación privada, Safari guarda el texto pero no el archivo.
      if (doc) setProblem(`Vuelve a elegir «${doc.name}» para continuar. Su texto está guardado.`)
    }
    setRestoring(false)
  }, [open])

  async function remove() {
    if (!session) return
    const { id } = session.doc
    session.close()
    await deleteDoc(id).then(
      () => tell({ id, kind: 'deleted' }),
      () => setProblem('No se pudo borrar el libro. Inténtalo otra vez.'),
    )
    history.back()
  }

  const pick = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
        setProblem(`«${file.name}» no es un PDF.`)
        return
      }
      const known = (await listDocs().catch(() => [])).find((doc) => doc.name === file.name)
      await open(file, file.name, known?.language ?? defaultLanguage(), 'file')
    },
    [open],
  )

  useEffect(() => {
    const move = () => {
      session?.close()
      setSession(null)
      void restore()
    }
    addEventListener('popstate', move)
    return () => removeEventListener('popstate', move)
  }, [session, restore])

  // Si el libro abierto se borra en otra pestaña, aquí se cierra.
  useEffect(() => {
    if (!session) return
    return listen(({ id, kind }) => {
      if (kind !== 'deleted' || id !== session.doc.id) return
      setProblem('Este libro se borró en otra pestaña.')
      history.back()
    })
  }, [session])

  // Al recargar por accidente se vuelve al libro, no a la portada.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void restore()
  }, [restore])

  useEffect(() => {
    if (session) return
    // Los elementos hijos también emiten dragleave: se cuenta cuántas entradas quedan abiertas.
    let depth = 0
    const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (hasFile(e) && ++depth) setDragging(true)
    }
    const leave = (e: DragEvent) => {
      if (hasFile(e) && --depth <= 0) {
        depth = 0
        setDragging(false)
      }
    }
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      void pick(e.dataTransfer?.files[0])
    }
    addEventListener('dragenter', enter)
    addEventListener('dragleave', leave)
    addEventListener('dragover', over)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('dragenter', enter)
      removeEventListener('dragleave', leave)
      removeEventListener('dragover', over)
      removeEventListener('drop', drop)
    }
  }, [session, pick])

  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <input
          ref={input}
          id="file"
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            void pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <AnimatePresence mode="wait" initial={false}>
          {session ? (
            <m.div key={session.doc.id} {...screen}>
              <Suspense>
                <Workspace session={session} known={known} onClose={() => history.back()} onDelete={remove} />
              </Suspense>
            </m.div>
          ) : restoring ? (
            <div key="restoring" className="restoring" role="status"><Face mood="busy" /><p>Abriendo tu libro…</p></div>
          ) : (
            <m.div key="home" {...screen}>
              <Home
                onPick={() => input.current?.click()}
                onOpen={open}
                onProblem={setProblem}
                opening={opening}
                problem={problem}
                dragging={dragging}
              />
            </m.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {dragging && (
            <m.div className="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <svg aria-hidden="true"><rect width="100%" height="100%" rx="28" /></svg>
              <m.strong initial={{ scale: 0.9 }} animate={{ scale: 1 }}>Suelta tu PDF aquí</m.strong>
              <span>Se leerá en tu equipo</span>
            </m.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </LazyMotion>
  )
}
