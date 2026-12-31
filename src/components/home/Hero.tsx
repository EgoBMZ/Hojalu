import { m, useMotionValue, useSpring } from 'framer-motion'
import { EASE_EDITORIAL, group, SPRING_SOFT } from '../../lib/motion'
import Icon from '../ui/Icon'
import Face from '../ui/Face'
import Paper from '../ui/Paper'
import Press from '../ui/Press'
import { t } from '../../lib/i18n'

interface Props {
  onPick(): void
  opening: string | null
  problem: string | null
  dragging: boolean
}

const lineUp = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_EDITORIAL } },
}
const pop = {
  hidden: { opacity: 0, scale: 0.86 },
  shown: { opacity: 1, scale: 1, transition: SPRING_SOFT },
}

export default function Hero({ onPick, opening, problem, dragging }: Props) {
  const tiltX = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 })
  const tiltY = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 })

  return (
    <section
      className="hero"
      id="inicio"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return
        tiltY.set((e.clientX / innerWidth - 0.5) * 6)
        tiltX.set((0.5 - e.clientY / innerHeight) * 6)
      }}
    >
      <m.div className="hero-text" variants={group} initial="hidden" animate="shown">
        <m.p className="pill" variants={lineUp}>
          <span className="live" /> {t('Todo ocurre en tu navegador', 'Everything happens in your browser')}
        </m.p>
        <h1>
          <m.span variants={lineUp}>{t('Convierte', 'Turn your')}</m.span>
          <m.span variants={lineUp}>
            {t('tus libros', 'PDF books')} <span className="chip-eye" aria-hidden="true"><i /></span>
          </m.span>
          <m.span variants={lineUp}>{t('de PDF', 'into clean')}</m.span>
          <m.span variants={lineUp}>
            {t('a ', '')}<mark>{t('texto', 'text')}</mark>
          </m.span>
        </h1>
        <m.p className="lead" variants={lineUp}>
          {t('¿Tu PDF son fotos de las páginas y no puedes copiar nada? Hojalu las lee y te da el texto para corregirlo o pasarlo a Word.', 'Is your PDF just photos of the pages, with nothing you can copy? Hojalu reads them and gives you text to edit or export to Word.')}
        </m.p>
        <m.div className="cta" variants={lineUp}>
          <Press look="marker" className="big" disabled={!!opening} onClick={onPick}>
            <span>{opening ? t('Abriendo tu libro…', 'Opening your book…') : t('Elegir un PDF', 'Choose a PDF')}</span>
            <span className={`dot ${opening ? 'spin' : ''}`}><Icon name={opening ? 'scan' : 'arrow'} /></span>
          </Press>
          <span className="drag-hint">{t('o arrástralo a cualquier parte de la página', 'or drag it anywhere on the page')}</span>
        </m.div>
        {problem && (
          <m.p className="problem" role="alert" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }}>
            {problem}
          </m.p>
        )}
      </m.div>

      <m.div className="mosaic" variants={group} initial="hidden" animate="shown" aria-hidden="true">
        <m.div className="tile t-paper" variants={pop}>
          <m.div style={{ rotateX: tiltX, rotateY: tiltY, transformPerspective: 900 }}>
            <m.div animate={dragging ? { rotate: 3, scale: 1.06 } : { rotate: 0, scale: 1 }} transition={SPRING_SOFT}>
              <Paper />
            </m.div>
          </m.div>
        </m.div>
        <m.div className="tile t-eye" variants={pop}><span className="eye"><i /></span></m.div>
        <m.div className="tile t-facts" variants={pop}>
          <span>{t('0 subidas', '0 uploads')}</span>
          <span>{t('Sin cuenta', 'No account')}</span>
          <span>{t('Gratis', 'Free')}</span>
        </m.div>
        <m.div className="tile t-sun" variants={pop}>
          <svg className="rays" viewBox="-50 -50 100 100">
            {Array.from({ length: 12 }, (_, i) => (
              <rect key={i} x="-6" y="-46" width="12" height="46" rx="6" transform={`rotate(${i * 30})`} />
            ))}
          </svg>
          <Face />
        </m.div>
        <m.div className="tile t-word" variants={pop}>
          <span className="cut">rela<b>-</b></span>
          <span className="cut">{t('ciones', 'tions')}</span>
        </m.div>
      </m.div>
    </section>
  )
}
