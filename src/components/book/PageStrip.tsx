import { useEffect, useRef, useState } from 'react'
import type { PageState } from '../../lib/session'
import { t } from '../../lib/i18n'

const ITEM = 72 // ancho de cada página más su separación, igual que en book.css
const labels = (): Record<PageState, string> => ({
  pending: t('sin leer', 'not read'),
  queued: t('en cola', 'queued'),
  working: t('leyendo', 'reading'),
  native: t('texto copiado', 'text copied'),
  ocr: t('leída', 'read'),
  error: t('no se pudo leer', 'could not be read'),
})

interface Props {
  /** Páginas que conviene revisar. */
  doubtful: number[]
  states: PageState[]
  selected: number
  onSelect(page: number): void
}

/** Tira de páginas. Solo existen en el DOM las que se ven, aunque el libro tenga cientos. */
export default function PageStrip({ doubtful, states, selected, onSelect }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState([0, 14])
  const touched = useRef(0)
  // Las últimas páginas terminadas: solo ellas se animan, no las que reaparecen al desplazar.
  const [track, setTrack] = useState<{ states: PageState[]; fresh: number[] }>({ states, fresh: [] })
  if (track.states !== states) {
    const done = states.flatMap((state, i) => (track.states[i] !== state && (state === 'ocr' || state === 'native') ? [i] : []))
    setTrack({ states, fresh: [...done, ...track.fresh].slice(0, 4) })
  }

  const measure = () => {
    const element = strip.current
    if (!element) return
    const first = Math.max(0, Math.floor(element.scrollLeft / ITEM) - 4)
    const last = Math.min(states.length, Math.ceil((element.scrollLeft + element.clientWidth) / ITEM) + 4)
    setRange((old) => (old[0] === first && old[1] === last ? old : [first, last]))
  }

  const center = (page: number, behavior: ScrollBehavior) => {
    const element = strip.current
    element?.scrollTo({ left: (page - 1) * ITEM - (element.clientWidth - ITEM) / 2, behavior })
  }

  useEffect(() => {
    center(selected, 'smooth')
  }, [selected])

  // Sigue a la página que se está leyendo, salvo que el usuario esté explorando la tira.
  const working = states.indexOf('working') + 1
  useEffect(() => {
    if (working && Date.now() - touched.current > 6000) center(working, 'smooth')
  }, [working])

  useEffect(() => {
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(strip.current!)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, [])

  const touch = () => {
    touched.current = Date.now()
  }

  return (
    <div className="strip" ref={strip} onScroll={measure} onPointerDown={touch} onWheel={touch} role="group" aria-label={t('Páginas del libro', 'Pages of the book')}>
      <div style={{ width: states.length * ITEM }}>
        {states.slice(range[0], range[1]).map((state, k) => {
          const i = range[0] + k
          const page = i + 1
          const review = doubtful.includes(page)
          const fresh = track.fresh.includes(i)
          return (
            <button
              key={page}
              className={`leaf ${state} ${review ? 'review' : ''} ${fresh ? 'fresh' : ''}`}
              style={{ transform: `translateX(${i * ITEM}px)` }}
              aria-current={selected === page}
              aria-label={`${t('Página', 'Page')} ${page}, ${labels()[state]}${review ? t(', con dudas', ', worth checking') : ''}`}
              onClick={() => {
                touch()
                onSelect(page)
              }}
            >
              <span className="leaf-body">
                <i /><i /><i />
                {state === 'working' && <span className="leaf-beam" />}
                {(state === 'ocr' || state === 'native') && !review && (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M6 12.5l4 4L18 8" /></svg>
                )}
                {(review || state === 'error') && <em>{review ? '?' : '!'}</em>}
              </span>
              <b>{page}</b>
            </button>
          )
        })}
      </div>
    </div>
  )
}
