import { AnimatePresence, m } from 'framer-motion'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { explainCleaning } from '../../lib/clean'
import { EASE_EDITORIAL, SPRING_TACTILE } from '../../lib/motion'
import { renderPreview } from '../../lib/pdf'
import { wholeWords, type Review } from '../../lib/review'
import type { BookSession, PageState } from '../../lib/session'
import type { Pdf } from '../../lib/pdf'
import type { Box, Picture } from '../../lib/types'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import Press from '../ui/Press'
import { t } from '../../lib/i18n'
import PageText from './PageText'
import ReviewCard, { Marks, type Preview } from './ReviewCard'

interface Props {
  session: BookSession
  page: number
  state: PageState
  /** Texto limpio; falta un instante mientras se limpia una página recién leída. */
  text: string | undefined
  /** Motivos para revisarla, si los hay. */
  review: Review | null
  /** Fotos e ilustraciones de la página. */
  pictures?: Picture[]
  onSelect(page: number): void
  /** Da la página por buena y pasa a la siguiente con dudas. */
  onApprove(): void
  onReread(): void
}

type View = 'clean' | 'photo' | 'raw'
const views = (): [View, string][] => [['clean', t('Texto', 'Text')], ['photo', t('Foto', 'Photo')], ['raw', t('Sin limpiar', 'Raw')]]

const slide = {
  enter: (way: number) => ({ opacity: 0, x: way * 48 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.32, ease: EASE_EDITORIAL } },
  exit: (way: number) => ({ opacity: 0, x: way * -48, transition: { duration: 0.14 } }),
}

/** En pantallas táctiles se pasa página deslizando; con ratón eso impediría seleccionar texto. */
const touchScreen = matchMedia('(pointer: coarse)').matches

export default function Reader({ session, page, state, text, review, pictures, onSelect, onApprove, onReread }: Props) {
  const [view, setView] = useState<View>('clean')
  const [editing, setEditing] = useState(false)
  // La página tenía dudas al empezar a corregirla; al arreglarlas, desaparecen solas.
  const [flagged, setFlagged] = useState(false)
  // Sentido del paso de página, para que entre por el lado correcto.
  const [track, setTrack] = useState({ page, way: 1 })
  if (track.page !== page) {
    setTrack({ page, way: page > track.page ? 1 : -1 })
    setEditing(false)
  }

  const record = session.pages.get(page)
  const ready = (state === 'ocr' || state === 'native') && text !== undefined
  const total = session.doc.numPages
  const preview = usePreview(session, page)
  const boxes = useMemo(() => (review ? [...review.gaps, ...review.words] : []), [review])

  const cleaning = useMemo(
    () => (record && text !== undefined ? explainCleaning(record.lines, text) : null),
    [record, text],
  )

  function toggleEditor() {
    setView('clean')
    setEditing(!editing)
    if (!editing) setFlagged(!!review)
    // «Listo» da la página por buena aunque no se haya cambiado nada.
    else if (flagged) onApprove()
  }

  const go = (step: number) => {
    if (page + step >= 1 && page + step <= total) onSelect(page + step)
  }

  return (
    <section className="reader" aria-label={`${t('Página', 'Page')} ${page}`}>
      <div className="reader-head">
        <Press look="round" aria-label={t('Página anterior', 'Previous page')} disabled={page <= 1} onClick={() => go(-1)}><Icon name="back" /></Press>
        <p>
          <strong>{t('Página', 'Page')} {page}</strong>
          <small>
            {state === 'ocr'
              ? record?.edited != null ? t('Corregida por ti', 'Corrected by you') : record?.reviewed ? t('Revisada por ti', 'Checked by you') : t('Leída de la foto', 'Read from the photo')
              : state === 'native' ? t('Texto copiado del PDF', 'Text copied from the PDF')
              : state === 'working' ? t('Leyendo…', 'Reading…')
              : state === 'queued' ? t('En cola', 'Queued')
              : state === 'error' ? t('No se pudo leer', 'Could not be read') : t('Sin leer', 'Not read')}
          </small>
        </p>
        <Press look="round" aria-label={t('Página siguiente', 'Next page')} disabled={page >= total} onClick={() => go(1)}><Icon name="next" /></Press>
      </div>

      <div className="tabs" role="group" aria-label={t('Qué ver', 'What to show')}>
        {views().map(([id, label]) => (
          <button key={id} className={id === 'photo' ? 'only-narrow' : ''} aria-pressed={view === id} onClick={() => { setView(id); setEditing(false) }}>
            {view === id && <m.span className="tab-pill" layoutId="tab" transition={SPRING_TACTILE} />}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {ready && review && view !== 'raw' && (
        <ReviewCard key={page} review={review} preview={preview} editing={editing} onApprove={onApprove} onEdit={toggleEditor} />
      )}

      <div className={`reader-body show-${view}`}>
        <div className="photo-pane"><Photo key={page} page={page} preview={preview} boxes={boxes} /></div>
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
                  doubts={review?.words.map((word) => word.text)}
                  onChange={(value) => session.edit(page, value)}
                  // Quien corrige y pasa de página sin tocar «Listo» también la ha revisado.
                  onLeave={() => session.pages.get(page)?.edited != null && session.approve(page)}
                />
              ) : (
                <Clean text={text} pdf={session.pdf} pictures={pictures} joined={cleaning?.joined} doubts={review?.words.map((word) => word.text)} />
              )}
            </m.div>
          </AnimatePresence>
        </div>
      </div>

      {ready && view !== 'raw' && (
        <div className="reader-tools">
          <Press look={editing ? 'marker' : 'soft'} onClick={toggleEditor}>
            <Icon name={editing ? 'check' : 'pencil'} size={20} /> {editing ? t('Listo', 'Done') : t('Corregir', 'Edit')}
          </Press>
          {record?.edited != null && (
            <Press look="soft" onClick={() => { setEditing(false); session.edit(page, null) }}><Icon name="undo" size={20} /> {t('Deshacer', 'Undo')}</Press>
          )}
          <Press look="soft" disabled={!!session.progress || session.elsewhere} onClick={onReread}><Icon name="scan" size={20} /> {t('Releer', 'Read again')}</Press>
        </div>
      )}
    </section>
  )
}

function Clean({ text, pdf, pictures, joined, doubts }: { text: string; pdf: Pdf; pictures?: Picture[]; joined?: Set<string>; doubts?: string[] }) {
  // Las palabras recompuestas brillan un momento al aparecer; las dudosas quedan marcadas.
  const glow = (part: string) =>
    joined?.size ? part.split(/(\p{L}+)/u).map((word, k) => (joined.has(word) ? <mark key={k}>{word}</mark> : word)) : part
  const show = (paragraph: string) =>
    doubts?.length
      ? paragraph.split(wholeWords(doubts)).map((part, k) => (k % 2 ? <mark key={k} className="doubt">{part}</mark> : <Fragment key={k}>{glow(part)}</Fragment>))
      : glow(paragraph)
  if (!text && !pictures?.length) return <p className="empty">{t('Esta página no tiene texto.', 'This page has no text.')}</p>
  return <div className="prose"><PageText text={text} pdf={pdf} pictures={pictures} show={show} /></div>
}

/**
 * El iPhone añade a los campos de texto un margen interior que no se puede quitar ni
 * leer. Se averigua probando si cabe en una línea lo que mide justo una línea.
 */
function hiddenInset(area: HTMLTextAreaElement) {
  const probe = area.cloneNode() as HTMLTextAreaElement
  probe.removeAttribute('id')
  probe.style.cssText = `position:absolute;visibility:hidden;box-sizing:content-box;padding:0;border:0;height:0;overflow:hidden;word-break:break-all;font:${getComputedStyle(area).font}`
  probe.value = 'mmmm'
  const context = document.createElement('canvas').getContext('2d')!
  context.font = getComputedStyle(area).font
  probe.style.width = `${Math.ceil(context.measureText('mmmm').width) + 2}px`
  area.after(probe)
  const wrapped = probe.scrollHeight > parseFloat(getComputedStyle(probe).lineHeight) * 1.5
  probe.remove()
  return wrapped ? 3 : 0
}

function Editor({ text, page, doubts, onChange, onLeave }: { text: string; page: number; doubts?: string[]; onChange(text: string): void; onLeave(): void }) {
  const [inset, setInset] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => setInset(hiddenInset(area.current!)), [])
  const changed = useRef(false)
  const leave = useRef(onLeave)
  useEffect(() => () => {
    if (changed.current) leave.current()
  }, [])
  // Se guarda aquí para que el cursor no salte mientras el texto va y vuelve del worker.
  const [value, setValue] = useState(text)
  useLayoutEffect(() => {
    const element = area.current!
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight + 2}px`
  }, [value])
  return (
    <div className="editor">
      {/* Un campo de texto no admite marcas: las pinta detrás una copia con las mismas medidas. */}
      <div className="editor-marks" aria-hidden="true" style={{ paddingInline: 12 + inset }}>
        {doubts?.length ? value.split(wholeWords(doubts)).map((part, k) => (k % 2 ? <mark key={k}>{part}</mark> : part)) : null}
      </div>
      <textarea
        ref={area}
        id="text"
        aria-label={t(`Texto de la página ${page}`, `Text of page ${page}`)}
        value={value}
        spellCheck={false}
        onChange={(e) => {
          changed.current = true
          setValue(e.target.value)
          onChange(e.target.value)
        }}
      />
    </div>
  )
}

function Waiting({ state, onReread }: { state: PageState; onReread(): void }) {
  if (state === 'error')
    return (
      <div className="waiting">
        <Face mood="sleep" />
        <p>{t('No se pudo leer esta página.', 'This page could not be read.')}</p>
        <Press look="soft" onClick={onReread}>{t('Intentarlo otra vez', 'Try again')}</Press>
      </div>
    )
  const busy = state !== 'pending'
  return (
    <div className="waiting">
      <Face mood={busy ? 'busy' : 'sleep'} />
      <p>{busy ? t('El texto aparecerá aquí en un momento.', 'The text will appear here in a moment.') : t('Esta página todavía no se ha leído.', 'This page has not been read yet.')}</p>
      {busy && <div className="skeleton" aria-hidden="true">{[94, 100, 97, 88, 99, 62].map((w, i) => <i key={i} style={{ width: `${w}%`, '--i': i } as React.CSSProperties} />)}</div>}
    </div>
  )
}

/** La foto de la página; null mientras se dibuja. */
function usePreview(session: BookSession, page: number): Preview | null {
  const [image, setImage] = useState<(Preview & { page: number }) | null>(null)
  useEffect(() => {
    let current = true
    let url: string | null = null
    const show = (preview: Preview) => current && setImage({ page, ...preview })
    // Espera un poco: al pasar páginas deprisa no se dibujan las intermedias.
    const timer = setTimeout(async () => {
      try {
        const blob = await renderPreview(session.pdf, page)
        const bitmap = await createImageBitmap(blob)
        const { width, height } = bitmap
        bitmap.close()
        if (!current) return
        url = URL.createObjectURL(blob)
        show({ url, width, height })
      } catch {
        show({ url: null, width: 0, height: 0 })
      }
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [session, page])
  return image?.page === page ? image : null
}

function Photo({ page, preview, boxes }: { page: number; preview: Preview | null; boxes: Box[] }) {
  const [zoom, setZoom] = useState(false)
  if (preview && !preview.url) return <p className="empty">{t('No se pudo mostrar la foto.', 'The photo could not be shown.')}</p>
  return (
    <button className={`photo ${zoom ? 'zoom' : ''}`} aria-label={zoom ? t('Alejar la foto', 'Zoom out') : t('Acercar la foto', 'Zoom in')} onClick={() => setZoom(!zoom)}>
      {preview?.url ? (
        <m.span className="photo-sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
          <img src={preview.url} alt={t(`Foto de la página ${page}`, `Photo of page ${page}`)} />
          <svg viewBox={`0 0 ${preview.width} ${preview.height}`} aria-hidden="true"><Marks boxes={boxes} preview={preview} /></svg>
        </m.span>
      ) : (
        <span className="photo-wait"><Face mood="busy" /></span>
      )}
    </button>
  )
}
