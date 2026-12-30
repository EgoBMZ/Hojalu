import { AnimatePresence, m } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { SPRING_SOFT, SPRING_TACTILE } from '../../lib/motion'
import { isIncomplete, type BookSession, type Progress } from '../../lib/session'
import { useCleanBook } from '../../lib/useCleanBook'
import type { Language } from '../../lib/types'
import BottomSheet from '../ui/BottomSheet'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import Odometer from '../ui/Odometer'
import Press from '../ui/Press'
import ExportSheet from './ExportSheet'
import PageStrip from './PageStrip'
import Reader from './Reader'
import { LanguagePicker, Switch } from './Setup'

function remaining(progress: Progress) {
  if (progress.phase === 'inspect') return 'Buscando texto que ya esté en el PDF'
  if (progress.ocrDone < 3) return 'Calculando cuánto falta'
  const seconds = Math.round(((progress.ocrElapsed / progress.ocrDone) * (progress.ocrTotal - progress.ocrDone)) / 1000)
  if (seconds < 60) return 'Queda menos de un minuto'
  const minutes = Math.round(seconds / 60)
  return minutes === 1 ? 'Queda 1 minuto' : `Quedan unos ${minutes} minutos`
}

interface Props {
  session: BookSession
  /** Se eligió un PDF que ya estaba guardado. */
  known: boolean
  onClose(): void
  onDelete(): Promise<void>
}

export default function Workspace({ session, known, onClose, onDelete }: Props) {
  const version = useSyncExternalStore(session.subscribe, session.getVersion)
  const { doc, progress, notice } = session
  const [selected, setSelected] = useState(1)
  const [whole, setWhole] = useState(false)
  const [sheet, setSheet] = useState<'settings' | 'export' | 'reread' | 'delete' | null>(null)
  const [toast, setToast] = useState<string | null>(known ? 'Ya tenías este libro. Sigues donde lo dejaste' : null)
  const [dropRunning, setDropRunning] = useState(true)
  const [redo, setRedo] = useState(false)
  const [forceOcr, setForceOcr] = useState(false)
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState(String(doc.numPages))
  const cleaned = useCleanBook(session, dropRunning)

  const states = useMemo(
    () => Array.from({ length: doc.numPages }, (_, i) => session.stateOf(i + 1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` cambia con cada estado
    [session, doc.numPages, version],
  )
  const review = useMemo(
    () => [...session.pages.values()].filter(isIncomplete).map((record) => record.page).sort((a, b) => a - b),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- igual que arriba
    [session, version],
  )

  const ready = states.filter((s) => s === 'ocr' || s === 'native').length
  const copied = states.filter((s) => s === 'native').length
  const busy = !!progress
  const complete = ready === doc.numPages
  const first = Number(from)
  const last = Number(to)
  const validRange = Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last <= doc.numPages && first <= last
  const pending = validRange ? states.slice(first - 1, last).filter((s, i) => s === 'error' || session.needsWork(first + i)).length : 0
  const canStart = validRange && (redo || forceOcr || pending > 0)
  // El rango elegido ya está, pero al libro le faltan páginas: el botón principal sigue con ellas.
  const rest = validRange && !canStart && !complete
  const started = ready > 0 || busy || session.elsewhere
  // Solo hay porcentaje de lo que se está haciendo; en reposo, el del libro.
  const percent = progress
    ? Math.floor((progress.done / Math.max(1, progress.total)) * 100)
    : Math.floor((ready / doc.numPages) * 100)
  const name = doc.name.replace(/\.pdf$/i, '').trim() || 'libro'

  // Al terminar una tanda, avisa una vez.
  const wasBusy = useRef(false)
  useEffect(() => {
    if (wasBusy.current && !busy && complete && !notice) setToast('Tu libro está listo')
    wasBusy.current = busy
  }, [busy, complete, notice])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), Math.max(2600, toast.length * 90))
    return () => clearTimeout(timer)
  }, [toast])

  const select = useCallback((page: number) => {
    setWhole(false)
    setSelected(page)
  }, [])

  function readRest() {
    setFrom('1')
    setTo(String(doc.numPages))
    void session.run({ from: 1, to: doc.numPages, redo: false, forceOcr: false })
  }

  function start() {
    setSheet(null)
    if (!session.pages.has(selected)) setSelected(first)
    setRedo(false)
    setForceOcr(false)
    void session.run({ from: first, to: last, redo, forceOcr })
  }

  function reread() {
    setSheet(null)
    void session.run({ from: selected, to: selected, redo: true, forceOcr: true })
  }

  function setLanguage(language: Language) {
    session.setLanguage(language)
    try {
      localStorage.setItem('idioma', language)
    } catch {
      // Navegación privada sin almacenamiento.
    }
  }

  const mood = busy || session.elsewhere ? 'busy' : started ? 'happy' : 'sleep'

  return (
    <div className="workspace">
      <header className="book-top">
        <Press look="round" aria-label="Volver al inicio" onClick={onClose}><Icon name="back" /></Press>
        <h1>{name}</h1>
        <Press look="round" aria-label="Ajustes de lectura" onClick={() => setSheet('settings')}><Icon name="tune" /></Press>
      </header>

      <main className="book-main">
        <section className={`status ${busy || session.elsewhere ? 'busy' : complete ? 'complete' : 'idle'}`}>
          <div className="status-face" aria-hidden="true"><span><Face mood={mood} /></span></div>
          {started ? (
            <>
              <p className="percent"><Odometer value={percent} /><small>%</small></p>
              <p className="status-line" role="status">
                {progress ? remaining(progress) : session.elsewhere ? 'Leyendo en otra pestaña' : complete ? 'Todo el libro está listo' : 'En pausa. Tu avance está guardado'}
              </p>
              <div className="bar"><i style={{ transform: `scaleX(${percent / 100})` }} /></div>
              <dl>
                <div><dt>Listas</dt><dd><Odometer value={ready} /></dd></div>
                <div><dt>Leídas de foto</dt><dd><Odometer value={ready - copied} /></dd></div>
                <div><dt>Copiadas</dt><dd><Odometer value={copied} /></dd></div>
              </dl>
              {/* Siempre ocupa su sitio: si apareciera y desapareciera, todo lo de abajo saltaría. */}
              <p className="stay">
                {busy ? 'No cierres esta pestaña mientras lee.' : session.elsewhere ? 'Aquí aparecen las páginas según se leen.' : complete ? 'Toca Exportar para llevártelo.' : 'Puedes seguir cuando quieras.'}
              </p>
            </>
          ) : (
            <>
              <p className="ready-title"><strong>{doc.numPages}</strong> páginas por leer</p>
              <LanguagePicker value={doc.language} disabled={busy} onChange={setLanguage} />
              <button className="link" onClick={() => setSheet('settings')}>
                {first === 1 && last === doc.numPages ? 'Leer solo una parte' : `Solo de la ${from} a la ${to}. Cambiar`}
              </button>
            </>
          )}
          {notice && <p className="problem" role="alert">{notice}</p>}
        </section>

        <PageStrip session={session} states={states} selected={selected} onSelect={select} />

        <div className="shortcuts">
          <button aria-pressed={whole} disabled={!cleaned.book} onClick={() => setWhole(!whole)}>
            {whole ? 'Volver a la página' : 'Libro completo'}
          </button>
          {review.length > 0 && (
            <button className="to-review" onClick={() => select(review.find((page) => page > selected) ?? review[0])}>
              {review.length} por revisar <Icon name="next" size={18} />
            </button>
          )}
        </div>

        {whole ? (
          <article className="whole prose">
            {cleaned.book.split('\n\n').map((p, i) => (p.startsWith('## ') ? <h3 key={i}>{p.slice(3)}</h3> : <p key={i}>{p}</p>))}
          </article>
        ) : (
          <Reader
            session={session}
            page={selected}
            state={states[selected - 1]}
            text={session.pages.get(selected)?.edited ?? cleaned.pages.get(selected)}
            onSelect={select}
            onReread={() => (session.pages.get(selected)?.edited == null ? reread() : setSheet('reread'))}
          />
        )}
      </main>

      <div className="dock">
        <AnimatePresence>
          {toast && (
            <m.p className="toast" role="status" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} transition={SPRING_TACTILE}>
              <Icon name="check" size={20} /> {toast}
            </m.p>
          )}
        </AnimatePresence>
        <div className="dock-bar">
          {!session.elsewhere && (busy || !complete || redo || forceOcr) && (
            <Press look="marker" className="main" disabled={!busy && !canStart && !rest} onClick={busy ? () => session.pause() : rest ? readRest : start}>
              <span className="dock-fill" style={{ transform: `scaleX(${busy ? percent / 100 : 0})` }} />
              <span className="dock-label">
                <span className={`play ${busy ? 'is-busy' : ''}`} aria-hidden="true"><i /><i /></span>
                {busy ? 'Pausar' : rest ? 'Leer el resto' : started ? 'Continuar' : 'Leer el libro'}
              </span>
            </Press>
          )}
          <AnimatePresence initial={false}>
            {started && (
              <m.div className={complete && !busy ? 'main' : ''} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING_SOFT}>
                <Press disabled={!cleaned.book} onClick={() => setSheet('export')}><Icon name="save" /> Exportar</Press>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ExportSheet open={sheet === 'export'} book={cleaned.book} name={name} pending={doc.numPages - ready} onClose={() => setSheet(null)} onDone={setToast} />

      <BottomSheet open={sheet === 'reread'} title="¿Volver a leer la página?" onClose={() => setSheet(null)}>
        <p>Se perderán las correcciones que hiciste en la página {selected}.</p>
        <div className="sheet-actions">
          <Press look="soft" onClick={() => setSheet(null)}>Conservarlas</Press>
          <Press onClick={reread}>Volver a leer</Press>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'delete'} title="¿Borrar este libro?" onClose={() => setSheet(null)}>
        <p>Se borrarán de este navegador su copia, el texto y tus correcciones. Tu archivo PDF original no se toca.</p>
        <div className="sheet-actions">
          <Press look="soft" onClick={() => setSheet(null)}>Conservar</Press>
          <Press className="danger" onClick={() => void onDelete()}>Borrar</Press>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'settings'} title="Ajustes de lectura" onClose={() => setSheet(null)}>
        <LanguagePicker value={doc.language} disabled={busy} onChange={setLanguage} />
        <fieldset className="range" disabled={busy}>
          <legend>¿Qué páginas?</legend>
          <label>De la <input id="from" type="number" inputMode="numeric" min={1} max={doc.numPages} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>a la <input id="to" type="number" inputMode="numeric" min={1} max={doc.numPages} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <Press look="soft" className="small" onClick={() => { setFrom('1'); setTo(String(doc.numPages)) }}>Todas</Press>
          {!validRange && <p className="problem">Escribe números entre 1 y {doc.numPages}.</p>}
        </fieldset>
        <Switch checked={dropRunning} label="Quitar encabezados y folios" hint="No hace falta volver a leer" onChange={setDropRunning} />
        <Switch checked={redo} disabled={busy} label="Repetir páginas ya leídas" hint="Se pierden tus correcciones en ellas" onChange={setRedo} />
        <Switch checked={forceOcr} disabled={busy} label="Leer siempre la imagen" hint="Aunque la página traiga texto" onChange={setForceOcr} />
        <button className="link delete-book" onClick={() => setSheet('delete')}><Icon name="trash" size={20} /> Borrar este libro</button>
        <div className="sheet-actions">
          {busy ? (
            <Press onClick={() => setSheet(null)}>Cerrar</Press>
          ) : (
            <Press look="marker" disabled={!canStart || session.elsewhere} onClick={start}>{session.elsewhere ? 'Leyendo en otra pestaña' : canStart || !validRange ? 'Leer estas páginas' : 'Ya están leídas'}</Press>
          )}
        </div>
      </BottomSheet>
    </div>
  )
}
