import { AnimatePresence, m, useDragControls } from 'framer-motion'
import { useEffect, useRef, type ReactNode } from 'react'
import { SPRING_SHEET } from '../../lib/motion'
import Icon from './Icon'
import Press from './Press'
import { t } from '../../lib/i18n'

interface Props {
  open: boolean
  title: string
  onClose(): void
  children: ReactNode
}

/** Panel que sube desde abajo y se cierra tirando de él. En pantallas anchas queda centrado. */
export default function BottomSheet(props: Props) {
  return <AnimatePresence>{props.open && <Sheet {...props} />}</AnimatePresence>
}

function Sheet({ title, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const drag = useDragControls()

  useEffect(() => {
    // <dialog> modal: el navegador se ocupa del foco y de aislar lo que queda detrás.
    const element = dialog.current!
    element.showModal()
    // El foco va al panel y no al primer botón, que aún está fuera de la pantalla.
    body.current?.focus({ preventScroll: true })
    const root = document.documentElement
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = ''
      element.close()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <m.div className="sheet-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <m.div
        ref={body}
        tabIndex={-1}
        className="sheet-body"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SPRING_SHEET}
        drag="y"
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 1 }}
        onDragEnd={(_, { offset, velocity }) => {
          if (offset.y > 110 || velocity.y > 500) onClose()
        }}
      >
        <div className="sheet-head" onPointerDown={(e) => drag.start(e)}>
          <h2>{title}</h2>
          <Press look="round" aria-label={t('Cerrar', 'Close')} onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>
            <Icon name="close" />
          </Press>
        </div>
        <div className="sheet-content">{children}</div>
      </m.div>
    </dialog>
  )
}
