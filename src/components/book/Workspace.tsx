import { AnimatePresence, m } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { SPRING_SOFT, SPRING_TACTILE } from '../../lib/motion'
import { reviewOf } from '../../lib/review'
import type { BookSession, Progress } from '../../lib/session'
import { useCleanBook } from '../../lib/useCleanBook'
import type { Language } from '../../lib/types'
import { setTheme, useTheme } from '../../lib/theme'
import BackToTop from '../ui/BackToTop'
import BottomSheet from '../ui/BottomSheet'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import LangSwitch from '../ui/LangSwitch'
import Odometer from '../ui/Odometer'
import Press from '../ui/Press'
import ThemeButton from '../ui/ThemeButton'
import ExportSheet from './ExportSheet'
import PageText from './PageText'
import PageStrip from './PageStrip'
import Reader from './Reader'
import { LanguagePicker, Switch } from './Setup'
import { t } from '../../lib/i18n'

function remaining(progress: Progress) {
  if (progress.phase === 'inspect') return t('Buscando texto que ya esté en el PDF', 'Looking for text already in the PDF')
  if (progress.ocrDone < 3) return t('Calculando cuánto falta', 'Working out how long is left')
  const seconds = Math.round(((progress.ocrElapsed / progress.ocrDone) * (progress.ocrTotal - progress.ocrDone)) / 1000)
  if (seconds < 60) return t('Queda menos de un minuto', 'Less than a minute left')
  const minutes = Math.round(seconds / 60)
  return minutes === 1 ? t('Queda 1 minuto', '1 minute left') : t(`Quedan unos ${minutes} minutos`, `About ${minutes} minutes left`)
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
  const theme = useTheme()
  const [selected, setSelected] = useState(1)
  const [whole, setWhole] = useState(false)
  const [sheet, setSheet] = useState<'settings' | 'export' | 'reread' | 'delete' | null>(null)
  const [toast, setToast] = useState<string | null>(known ? t('Ya tenías este libro. Sigues donde lo dejaste', 'You already had this book. Picking up where you left off') : null)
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
    () => [...session.pages.values()].filter((record) => reviewOf(record, cleaned.words.get(record.page), cleaned.pictures.get(record.page))).map((record) => record.page).sort((a, b) => a - b),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- igual que arriba
    [session, version, cleaned],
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
  const name = doc.name.replace(/\.pdf$/i, '').trim() || t('libro', 'book')

  // Al terminar una tanda, avisa una vez.
  const wasBusy = useRef(false)
  useEffect(() => {
    if (wasBusy.current && !busy && complete && !notice) setToast(t('Tu libro está listo', 'Your book is ready'))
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

  const nextReview = review.find((page) => page > selected) ?? review[0]

  function approve() {
    const left = review.filter((page) => page !== selected)
    session.approve(selected)
    setToast(
      !left.length ? t('Listo. No quedan páginas con dudas', 'Done. No more pages to check')
        : left.length === 1 ? t('Anotado. Queda 1 página con dudas', 'Noted. 1 page left to check')
        : t(`Anotado. Quedan ${left.length} páginas con dudas`, `Noted. ${left.length} pages left to check`),
    )
    if (left.length) select(left.find((page) => page > selected) ?? left[0])
  }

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
        <Press look="round" aria-label={t('Volver al inicio', 'Back to home')} onClick={onClose}><Icon name="back" /></Press>
        <h1>{name}</h1>
        <ThemeButton className="only-roomy" />
        <Press look="round" aria-label={t('Ajustes de lectura', 'Reading settings')} onClick={() => setSheet('settings')}><Icon name="tune" /></Press>
      </header>

      <main className="book-main">
        <section className={`status ${busy || session.elsewhere ? 'busy' : complete ? 'complete' : 'idle'}`}>
          <div className="status-face" aria-hidden="true"><span><Face mood={mood} /></span></div>
          {started ? (
            <>
              <p className="percent"><Odometer value={percent} /><small>%</small></p>
              <p className="status-line" role="status">
                {progress ? remaining(progress) : session.elsewhere ? t('Leyendo en otra pestaña', 'Reading in another tab') : complete ? t('Todo el libro está listo', 'The whole book is ready') : t('En pausa. Tu avance está guardado', 'Paused. Your progress is saved')}
              </p>
              <div className="bar"><i style={{ transform: `scaleX(${percent / 100})` }} /></div>
              <dl>
                <div><dt>{t('Listas', 'Ready')}</dt><dd><Odometer value={ready} /></dd></div>
                <div><dt>{t('Leídas de foto', 'Read from photo')}</dt><dd><Odometer value={ready - copied} /></dd></div>
                <div><dt>{t('Copiadas', 'Copied')}</dt><dd><Odometer value={copied} /></dd></div>
              </dl>
              {/* Siempre ocupa su sitio: si apareciera y desapareciera, todo lo de abajo saltaría. */}
              <p className="stay">
                {busy ? t('No cierres esta pestaña mientras lee.', 'Do not close this tab while it is reading.') : session.elsewhere ? t('Aquí aparecen las páginas según se leen.', 'Pages appear here as they are read.') : complete ? t('Toca Exportar para llevártelo.', 'Tap Export to take it with you.') : t('Puedes seguir cuando quieras.', 'You can continue whenever you like.')}
              </p>
            </>
          ) : (
            <>
              <p className="ready-title"><strong>{doc.numPages}</strong> {t('páginas por leer', 'pages to read')}</p>
              <LanguagePicker value={doc.language} disabled={busy} onChange={setLanguage} />
              <button className="link" onClick={() => setSheet('settings')}>
                {first === 1 && last === doc.numPages ? t('Leer solo una parte', 'Read only part of it') : t(`Solo de la ${from} a la ${to}. Cambiar`, `Only ${from} to ${to}. Change`)}
              </button>
            </>
          )}
          {notice && <p className="problem" role="alert">{notice}</p>}
        </section>

        <PageStrip doubtful={review} states={states} selected={selected} onSelect={select} />

        <div className="shortcuts">
          <button aria-pressed={whole} disabled={!cleaned.book} onClick={() => setWhole(!whole)}>
            {whole ? t('Volver a la página', 'Back to the page') : t('Libro completo', 'Whole book')}
          </button>
          {review.length > 0 && (
            <button className="to-review" onClick={() => select(nextReview)}>
              {review.length} {t('con dudas', 'to check')} <Icon name="next" size={18} />
            </button>
          )}
        </div>

        {whole ? (
          <article className="whole prose">
            <PageText text={cleaned.book} pdf={session.pdf} marked={[...cleaned.pictures.values()].flat()} />
          </article>
        ) : (
          <Reader
            session={session}
            page={selected}
            state={states[selected - 1]}
            text={session.pages.get(selected)?.edited ?? cleaned.pages.get(selected)}
            review={reviewOf(session.pages.get(selected), cleaned.words.get(selected), cleaned.pictures.get(selected))}
            pictures={cleaned.pictures.get(selected)}
            onSelect={select}
            onApprove={approve}
            onReread={() => (session.pages.get(selected)?.edited == null ? reread() : setSheet('reread'))}
          />
        )}
      </main>

      <BackToTop raised />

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
                {busy ? t('Pausar', 'Pause') : rest ? t('Leer el resto', 'Read the rest') : started ? t('Continuar', 'Continue') : t('Leer el libro', 'Read the book')}
              </span>
            </Press>
          )}
          <AnimatePresence initial={false}>
            {started && (
              <m.div className={complete && !busy ? 'main' : ''} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING_SOFT}>
                <Press disabled={!cleaned.book} onClick={() => setSheet('export')}><Icon name="save" /> {t('Exportar', 'Export')}</Press>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ExportSheet open={sheet === 'export'} book={cleaned.book} name={name} pdf={session.pdf} pictures={cleaned.pictures} pending={doc.numPages - ready} scanned={ready > copied} doubtful={review.length} onClose={() => setSheet(null)} onDone={setToast} />

      <BottomSheet open={sheet === 'reread'} title={t('¿Volver a leer la página?', 'Read the page again?')} onClose={() => setSheet(null)}>
        <p>{t(`Se perderán las correcciones que hiciste en la página ${selected}.`, `The corrections you made on page ${selected} will be lost.`)}</p>
        <div className="sheet-actions">
          <Press look="soft" onClick={() => setSheet(null)}>{t('Conservarlas', 'Keep them')}</Press>
          <Press onClick={reread}>{t('Volver a leer', 'Read again')}</Press>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'delete'} title={t('¿Borrar este libro?', 'Delete this book?')} onClose={() => setSheet(null)}>
        <p>{t('Se borrarán de este navegador su copia, el texto y tus correcciones. Tu archivo PDF original no se toca.', 'This browser’s copy, its text and your corrections will be deleted. Your original PDF file is not touched.')}</p>
        <div className="sheet-actions">
          <Press look="soft" onClick={() => setSheet(null)}>{t('Conservar', 'Keep it')}</Press>
          <Press className="danger" onClick={() => void onDelete()}>{t('Borrar', 'Delete')}</Press>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'settings'} title={t('Ajustes de lectura', 'Reading settings')} onClose={() => setSheet(null)}>
        <LanguagePicker value={doc.language} disabled={busy} onChange={setLanguage} />
        <fieldset className="range" disabled={busy}>
          <legend>{t('¿Qué páginas?', 'Which pages?')}</legend>
          <label>{t('De la', 'From')} <input id="from" type="number" inputMode="numeric" min={1} max={doc.numPages} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>{t('a la', 'to')} <input id="to" type="number" inputMode="numeric" min={1} max={doc.numPages} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <Press look="soft" className="small" onClick={() => { setFrom('1'); setTo(String(doc.numPages)) }}>{t('Todas', 'All')}</Press>
          {!validRange && <p className="problem">{t('Escribe números entre 1 y', 'Enter numbers between 1 and')} {doc.numPages}.</p>}
        </fieldset>
        <Switch checked={dropRunning} label={t('Quitar encabezados y folios', 'Remove headers and page numbers')} hint={t('No hace falta volver a leer', 'No need to read again')} onChange={setDropRunning} />
        <Switch checked={redo} disabled={busy} label={t('Repetir páginas ya leídas', 'Repeat pages already read')} hint={t('Se pierden tus correcciones en ellas', 'Your corrections on them are lost')} onChange={setRedo} />
        <Switch checked={forceOcr} disabled={busy} label={t('Leer siempre la imagen', 'Always read the image')} hint={t('Aunque la página traiga texto', 'Even if the page has text')} onChange={setForceOcr} />
        <Switch checked={theme === 'dark'} label={t('Modo oscuro', 'Dark mode')} hint={t('Más cómodo con poca luz', 'Easier on the eyes in low light')} onChange={(dark) => setTheme(dark ? 'dark' : 'light')} />
        <div className="app-lang"><span>{t('Idioma de la app', 'App language')}</span><LangSwitch /></div>
        <button className="link delete-book" onClick={() => setSheet('delete')}><Icon name="trash" size={20} /> {t('Borrar este libro', 'Delete this book')}</button>
        <div className="sheet-actions">
          {busy ? (
            <Press onClick={() => setSheet(null)}>{t('Cerrar', 'Close')}</Press>
          ) : (
            <Press look="marker" disabled={!canStart || session.elsewhere} onClick={start}>{session.elsewhere ? t('Leyendo en otra pestaña', 'Reading in another tab') : canStart || !validRange ? t('Leer estas páginas', 'Read these pages') : t('Ya están leídas', 'Already read')}</Press>
          )}
        </div>
      </BottomSheet>
    </div>
  )
}
