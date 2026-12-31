import { AnimatePresence, m, useMotionValueEvent, useScroll, type Variants } from 'framer-motion'
import { useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { SPRING_TACTILE } from '../../lib/motion'

const variants: Variants = {
  away: { opacity: 0, y: 40, scale: 0.5 },
  here: { opacity: 1, y: 0, scale: 1, transition: SPRING_TACTILE },
  // Toma impulso y sale volando; si solo se ha subido a mano, se encoge y ya está.
  leave: (flying: boolean) =>
    flying
      ? { y: [0, 10, -innerHeight], scale: [1, 0.9, 1.05], opacity: [1, 1, 1], transition: { duration: 0.8, times: [0, 0.2, 1], ease: ['easeOut', [0.5, 0, 0.75, 0.6]] } }
      : { opacity: 0, y: 24, scale: 0.6, transition: { duration: 0.2 } },
}

const farDown = (y: number) => y > innerHeight * 1.2

/** Un librito que aletea en la esquina y vuela hasta el principio de la página. */
export default function BackToTop({ raised = false }: { raised?: boolean }) {
  const { scrollY } = useScroll()
  const [far, setFar] = useState(() => farDown(scrollY.get()))
  const [flying, setFlying] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => {
    setFar(farDown(y))
    if (!farDown(y)) setFlying(false)
  })
  // Si se interrumpe la subida a medio camino, el libro vuelve a su sitio.
  useEffect(() => {
    if (!flying) return
    const timer = setTimeout(() => setFlying(false), 2000)
    return () => clearTimeout(timer)
  }, [flying])

  return (
    <AnimatePresence custom={flying}>
      {far && !flying && (
        <m.button
          type="button"
          className={`to-top ${raised ? 'raised' : ''}`}
          aria-label={t('Volver arriba', 'Back to top')}
          title={t('Volver arriba', 'Back to top')}
          custom={flying}
          variants={variants}
          initial="away"
          animate="here"
          exit="leave"
          whileTap={{ scale: 0.88 }}
          onClick={(e) => {
            // Al salir, React ya no actualiza el botón: la clase se pone aquí.
            e.currentTarget.classList.add('leaving')
            setFlying(true)
            scrollTo({ top: 0 })
          }}
        >
          <span className="tt-shadow" />
          <span className="tt-stage" aria-hidden="true">
            <span className="tt-book">
              <span className="tt-wing left"><i /></span>
              <span className="tt-wing right"><i /></span>
              <span className="tt-page" />
            </span>
          </span>
          <svg className="tt-up" viewBox="0 0 24 12" aria-hidden="true"><path d="M5 9.5 12 3l7 6.5" /></svg>
        </m.button>
      )}
    </AnimatePresence>
  )
}
