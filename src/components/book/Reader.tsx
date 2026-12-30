import { AnimatePresence, m } from 'framer-motion'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { explainCleaning, HEADING_PREFIX } from '../../lib/clean'
import { EASE_EDITORIAL, SPRING_TACTILE } from '../../lib/motion'
import { renderPreview } from '../../lib/pdf'
import { isIncomplete, type BookSession, type PageState } from '../../lib/session'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import Press from '../ui/Press'

interface Props {
  session: BookSession
  page: number
  state: PageState
  /** Texto limpio; falta un instante mientras se limpia una página recién leída. */
  text: string | undefined
  onSelect(page: number): void
  onReread(): void
}

type View = 'clean' | 'photo' | 'raw'
const VIEWS: [View, string][] = [['clean', 'Texto'], ['photo', 'Foto'], ['raw', 'Sin limpiar']]

const slide = {
  enter: (way: number) => ({ opacity: 0, x: way * 48 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.32, ease: EASE_EDITORIAL } },
  exit: (way: number) => ({ opacity: 0, x: way * -48, transition: { duration: 0.14 } }),
}

/** En pantallas táctiles se pasa página deslizando; con ratón eso impediría seleccionar texto. */
const touchScreen = matchMedia('(pointer: coarse)').matches

export default function Reader({ session, page, state, text, onSelect, onReread }: Props) {
  const [view, setView] = useState<View>('clean')
  const [editing, setEditing] = useState(false)
  // Sentido del paso de página, para que entre por el lado correcto.
  const [track, setTrack] = useState({ page, way: 1 })
  if (track.page !== page) {
    setTrack({ page, way: page > track.page ? 1 : -1 })
    setEditing(false)
  }

  const record = session.pages.get(page)
  const ready = (state === 'ocr' || state === 'native') && text !== undefined
  const total = session.doc.numPages
  const review = isIncomplete(record)

  const cleaning = useMemo(
    () => (record && text !== undefined ? explainCleaning(record.lines, text) : null),
    [record, text],
  )

  const go = (step: number) => {
    if (page + step >= 1 && page + step <= total) onSelect(page + step)
  }

  return (
    <section className="reader" aria-label={`Página ${page}`}>
      <div className="reader-head">
        <Press look="round" aria-label="Página anterior" disabled={page <= 1} onClick={() => go(-1)}><Icon name="back" /></Press>
        <p>
          <strong>Página {page}</strong>
          <small>
            {state === 'ocr'
              ? review ? 'Compárala con la foto' : record?.edited != null ? 'Corregida por ti' : 'Leída de la foto'
              : state === 'native' ? 'Texto copiado del PDF'
              : state === 'working' ? 'Leyendo…'
              : state === 'queued' ? 'En cola'
              : state === 'error' ? 'No se pudo leer' : 'Sin leer'}
          </small>
        </p>
        <Press look="round" aria-label="Página siguiente" disabled={page >= total} onClick={() => go(1)}><Icon name="next" /></Press>
      </div>

      <div className="tabs" role="group" aria-label="Qué ver">
        {VIEWS.map(([id, label]) => (
          <button key={id} className={id === 'photo' ? 'only-narrow' : ''} aria-pressed={view === id} onClick={() => { setView(id); setEditing(false) }}>
            {view === id && <m.span className="tab-pill" layoutId="tab" transition={SPRING_TACTILE} />}
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className={`reader-body show-${view}`}>
        <div className="photo-pane"><Photo session={session} page={page} /></div>
        <div className="text-pane">
          <AnimatePresence mode="wait" custom={track.way} initial={false}>
            <m.div
              key={`${page}-${view === 'raw'}-${ready}`}
              className="text-slide"
              custom={track.way}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              drag={touchScreen && !editing ? 'x' : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              dragMomentum={false}
              onDragEnd={(_, { offset, velocity }) => {
                if (offset.x < -70 || velocity.x < -450) go(1)
                else if (offset.x > 70 || velocity.x > 450) go(-1)
              }}
            >
              {!ready ? (
                <Waiting state={state} onReread={onReread} />
              ) : view === 'raw' && cleaning ? (
                <div className="raw">
                  {cleaning.raw.map((line, i) => (
                    <p key={i} className={`${line.removed ? 'removed' : ''} ${line.cut ? 'cut' : ''}`} style={{ '--i': Math.min(i, 20) } as React.CSSProperties}>
                      <span>
                        {line.cut ? <>{line.text.replace(/\S+$/, '')}<mark>{line.text.match(/\S+$/)?.[0]}</mark></> : line.text}
                      </span>
                    </p>
                  ))}
                </div>
              ) : editing ? (
                <Editor
                  text={text}
                  page={page}
                  onChange={(value) => session.edit(page, value)}
                />
              ) : (
                <Clean text={text} joined={cleaning?.joined} />
              )}
            </m.div>
          </AnimatePresence>
        </div>
      </div>

      {ready && view !== 'raw' && (
        <div className="reader-tools">
          <Press look={editing ? 'marker' : 'soft'} onClick={() => { setView('clean'); setEditing(!editing) }}>
            <Icon name={editing ? 'check' : 'pencil'} size={20} /> {editing ? 'Listo' : 'Corregir'}
          </Press>
          {record?.edited != null && (
            <Press look="soft" onClick={() => session.edit(page, null)}><Icon name="undo" size={20} /> Deshacer</Press>
          )}
          <Press look="soft" disabled={!!session.progress || session.elsewhere} onClick={onReread}><Icon name="scan" size={20} /> Releer</Press>
        </div>
      )}
    </section>
  )
}

function Clean({ text, joined }: { text: string; joined?: Set<string> }) {
  if (!text) return <p className="empty">Esta página no tiene texto.</p>
  return (
    <div className="prose">
      {text.split('\n\n').map((paragraph, i) =>
        paragraph.startsWith(HEADING_PREFIX) ? (
          <h3 key={i}>{paragraph.slice(HEADING_PREFIX.length)}</h3>
        ) : (
          <p key={i}>
            {joined?.size
              ? // Las palabras recompuestas brillan un momento al aparecer.
                paragraph.split(/(\p{L}+)/u).map((part, k) => (joined.has(part) ? <mark key={k}>{part}</mark> : part))
              : paragraph}
          </p>
        ),
      )}
    </div>
  )
}

function Editor({ text, page, onChange }: { text: string; page: number; onChange(text: string): void }) {
  const area = useRef<HTMLTextAreaElement>(null)
  // Se guarda aquí para que el cursor no salte mientras el texto va y vuelve del worker.
  const [value, setValue] = useState(text)
  useLayoutEffect(() => {
    const element = area.current!
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight + 2}px`
  }, [value])
  return (
    <textarea
      ref={area}
      id="text"
      aria-label={`Texto de la página ${page}`}
      value={value}
      spellCheck={false}
      onChange={(e) => {
        setValue(e.target.value)
        onChange(e.target.value)
      }}
    />
  )
}

function Waiting({ state, onReread }: { state: PageState; onReread(): void }) {
  if (state === 'error')
    return (
      <div className="waiting">
        <Face mood="sleep" />
        <p>No se pudo leer esta página.</p>
        <Press look="soft" onClick={onReread}>Intentarlo otra vez</Press>
      </div>
    )
  const busy = state !== 'pending'
  return (
    <div className="waiting">
      <Face mood={busy ? 'busy' : 'sleep'} />
      <p>{busy ? 'El texto aparecerá aquí en un momento.' : 'Esta página todavía no se ha leído.'}</p>
      {busy && <div className="skeleton" aria-hidden="true">{[94, 100, 97, 88, 99, 62].map((w, i) => <i key={i} style={{ width: `${w}%`, '--i': i } as React.CSSProperties} />)}</div>}
    </div>
  )
}

function Photo({ session, page }: { session: BookSession; page: number }) {
  const [image, setImage] = useState<{ page: number; url: string | null } | null>(null)
  const [zoom, setZoom] = useState(false)

  useEffect(() => {
    let current = true
    let url: string | null = null
    // Espera un poco: al pasar páginas deprisa no se dibujan las intermedias.
    const timer = setTimeout(() => {
      renderPreview(session.pdf, page).then(
        (blob) => {
          if (!current) return
          url = URL.createObjectURL(blob)
          setImage({ page, url })
        },
        () => current && setImage({ page, url: null }),
      )
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
      setZoom(false)
    }
  }, [session, page])

  const shown = image?.page === page ? image : null
  if (shown && !shown.url) return <p className="empty">No se pudo mostrar la foto.</p>
  return (
    <button className={`photo ${zoom ? 'zoom' : ''}`} aria-label={zoom ? 'Alejar la foto' : 'Acercar la foto'} onClick={() => setZoom(!zoom)}>
      {shown?.url ? (
        <m.img key={page} src={shown.url} alt={`Foto de la página ${page}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} />
      ) : (
        <span className="photo-wait"><Face mood="busy" /></span>
      )}
    </button>
  )
}
