import { AnimatePresence, m } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { EASE_EDITORIAL, group, rise, VIEWPORT_ONCE } from '../../lib/motion'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import { t } from '../../lib/i18n'

const steps = (): { id: string; color: string; title: string; text: string; detail: string; art: ReactNode }[] => [
  {
    id: 'detect',
    color: 'sky',
    title: t('Mira cada página', 'Looks at every page'),
    text: t('Si ya tiene texto, lo copia al instante. Si es una foto, la lee.', 'If it already has text, it copies it instantly. If it is a photo, it reads it.'),
    detail: t('PDF.js extrae la capa de texto y comprueba que cubra lo que se ve. Las fotos pasan siempre a OCR.', 'PDF.js extracts the text layer and checks that it covers what you see. Photos always go through OCR.'),
    art: (
      <div className="art-sheets">
        <span className="s-photo" />
        <span className="s-text"><i /><i /><i /><i /></span>
        <Face />
      </div>
    ),
  },
  {
    id: 'flatten',
    color: 'lime',
    title: t('Endereza la foto', 'Straightens the photo'),
    text: t('Quita las sombras y estira las líneas que se curvan junto al lomo.', 'It removes shadows and flattens the lines that curve near the spine.'),
    detail: t('Divide la foto por el brillo del papel y sigue la curva de cada línea para deshacerla, píxel a píxel.', 'It divides the photo by the brightness of the paper and follows each line’s curve to undo it, pixel by pixel.'),
    art: (
      <svg className="art-curves" viewBox="0 0 200 150">
        {[25, 50, 75, 100, 125].map((y, i) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <path style={{ '--i': i } as React.CSSProperties} d="M20 0C80-4 120-2 180 24" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
    ),
  },
  {
    id: 'read',
    color: 'lilac',
    title: t('Lee en equipo', 'Reads as a team'),
    text: t('Varios lectores trabajan a la vez y repasan lo que no se entiende.', 'Several readers work at once and go back over anything unclear.'),
    detail: t('Tesseract corre en Web Workers. Cada trozo sin leer se recorta y se vuelve a leer por separado.', 'Tesseract runs in Web Workers. Each unread fragment is cropped and read again on its own.'),
    art: (
      <div className="art-team">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} style={{ '--i': i } as React.CSSProperties}><Face /></span>
        ))}
      </div>
    ),
  },
  {
    id: 'clean',
    color: 'coral',
    title: t('Deja solo el libro', 'Leaves just the book'),
    text: t('Une palabras cortadas y quita encabezados y números de página.', 'It joins split words and removes headers and page numbers.'),
    detail: t('Compara todas las páginas para hallar lo que se repite y consulta el propio libro antes de unir una palabra.', 'It compares all pages to find what repeats, and checks the book itself before joining a word.'),
    art: (
      <div className="art-join">
        <span>li</span><b>-</b><span>{t('bros', 'brary')}</span>
      </div>
    ),
  },
]

export default function HowItWorks() {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="how" id="como">
      <m.h2 variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
        {t('Cuatro pasos,', 'Four steps,')} <span>{t('ninguno en la nube', 'none in the cloud')}</span>
      </m.h2>
      <m.ul className="cards" variants={group} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
        {steps().map((step, i) => {
          const shown = open === step.id
          return (
            <m.li key={step.id} className={`card ${step.color}`} variants={rise}>
              <button aria-expanded={shown} onClick={() => setOpen(shown ? null : step.id)}>
                <span className="card-top">
                  <span className="pill">0{i + 1}/</span>
                  <span className="dot"><Icon name={shown ? 'close' : 'arrow'} /></span>
                </span>
                <strong>{step.title}</strong>
                <span className="card-text">{step.text}</span>
                <span className="art">
                  {step.art}
                  <AnimatePresence>
                    {shown && (
                      <m.span
                        className="detail"
                        initial={{ clipPath: 'circle(0% at 88% 0%)' }}
                        animate={{ clipPath: 'circle(150% at 88% 0%)' }}
                        exit={{ clipPath: 'circle(0% at 88% 0%)' }}
                        transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
                      >
                        {step.detail}
                      </m.span>
                    )}
                  </AnimatePresence>
                </span>
              </button>
            </m.li>
          )
        })}
      </m.ul>
    </section>
  )
}
