import { AnimatePresence, m } from 'framer-motion'
import { useEffect, useState } from 'react'
import { deleteDoc, getDoc, listDocs } from '../../lib/db'
import { SPRING_SOFT } from '../../lib/motion'
import { beingRead, listen, tell } from '../../lib/tabs'
import type { Language } from '../../lib/types'
import BottomSheet from '../ui/BottomSheet'
import Icon from '../ui/Icon'
import Press from '../ui/Press'

export type SavedDoc = Awaited<ReturnType<typeof listDocs>>[number]

interface Props {
  docs: SavedDoc[]
  busy: boolean
  onOpen(file: Blob, name: string, language: Language): void
  onProblem(message: string): void
}

export default function SavedBooks({ docs: initial, busy, onOpen, onProblem }: Props) {
  const [docs, setDocs] = useState(initial)
  const [reading, setReading] = useState<Set<string>>(new Set())

  // Otra pestaña puede estar leyendo: la lista avanza a la vez que ella.
  useEffect(() => {
    let mounted = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = async () => {
      timer = undefined
      const [all, busyIds] = await Promise.all([listDocs().catch(() => null), beingRead()])
      if (!mounted) return
      if (all) setDocs(all)
      setReading(busyIds)
      // Si esa pestaña se cierra de golpe no llega ningún aviso: se comprueba cada poco.
      if (busyIds.size) soon(2000)
    }
    const soon = (wait: number) => {
      clearTimeout(timer)
      timer = setTimeout(() => void refresh(), wait)
    }
    void refresh()
    const stop = listen(() => soon(150))
    return () => {
      mounted = false
      clearTimeout(timer)
      stop()
    }
  }, [])
  const [deleting, setDeleting] = useState<SavedDoc | null>(null)

  async function resume(doc: SavedDoc) {
    const file = (await getDoc(doc.id))?.file
    if (file) onOpen(file, doc.name, doc.language)
    else onProblem(`Vuelve a elegir «${doc.name}» para continuar. Su texto está guardado.`)
  }

  if (!docs.length) return null
  return (
    <section className="saved" aria-labelledby="saved-title">
      <h2 id="saved-title">Tus libros</h2>
      <p>Toca uno para seguir donde lo dejaste. Solo están en este navegador.</p>
      <ul>
        <AnimatePresence>
          {docs.map((doc) => {
            const share = doc.donePages / doc.numPages
            return (
              <m.li key={doc.id} layout exit={{ opacity: 0, scale: 0.9 }} transition={SPRING_SOFT}>
                <Press look="clear" className="saved-open" disabled={busy} onClick={() => resume(doc)}>
                  <svg className="ring" viewBox="0 0 44 44" aria-hidden="true">
                    <circle cx="22" cy="22" r="18" />
                    <m.circle cx="22" cy="22" r="18" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 0.9 }} />
                  </svg>
                  <span>
                    <strong>{doc.name.replace(/\.pdf$/i, '')}</strong>
                    <small>
                      {reading.has(doc.id) && <><span className="live" /> Leyendo: </>}
                      {share === 1 ? `${doc.numPages} páginas listas` : `${doc.donePages} de ${doc.numPages} páginas`}
                    </small>
                  </span>
                  <Icon name="next" />
                </Press>
                <Press look="round" aria-label={`Borrar ${doc.name}`} onClick={() => setDeleting(doc)}>
                  <Icon name="trash" size={20} />
                </Press>
              </m.li>
            )
          })}
        </AnimatePresence>
      </ul>
      <BottomSheet open={!!deleting} title="¿Borrar este libro?" onClose={() => setDeleting(null)}>
        <p>Se borrarán de este navegador la copia de «{deleting?.name}», su texto y tus correcciones. Tu archivo PDF original no se toca.</p>
        <div className="sheet-actions">
          <Press look="soft" onClick={() => setDeleting(null)}>Conservar</Press>
          <Press
            className="danger"
            onClick={async () => {
              const { id } = deleting!
              setDeleting(null)
              await deleteDoc(id)
              tell({ id, kind: 'deleted' })
              setDocs((all) => all.filter((d) => d.id !== id))
            }}
          >
            Borrar
          </Press>
        </div>
      </BottomSheet>
    </section>
  )
}
