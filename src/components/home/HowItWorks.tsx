import { AnimatePresence, m } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { EASE_EDITORIAL, group, rise, VIEWPORT_ONCE } from '../../lib/motion'
import Face from '../ui/Face'
import Icon from '../ui/Icon'

const STEPS: { id: string; color: string; title: string; text: string; detail: string; art: ReactNode }[] = [
  {
    id: 'detect',
    color: 'sky',
    title: 'Mira cada página',
    text: 'Si ya tiene texto, lo copia al instante. Si es una foto, la lee.',
    detail: 'PDF.js extrae la capa de texto y comprueba que cubra lo que se ve. Las fotos pasan siempre a OCR.',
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
    title: 'Endereza la foto',
    text: 'Quita las sombras y estira las líneas que se curvan junto al lomo.',
    detail: 'Divide la foto por el brillo del papel y sigue la curva de cada línea para deshacerla, píxel a píxel.',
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
    title: 'Lee en equipo',
    text: 'Varios lectores trabajan a la vez y repasan lo que no se entiende.',
    detail: 'Tesseract corre en Web Workers. Cada trozo sin leer se recorta y se vuelve a leer por separado.',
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
    title: 'Deja solo el libro',
    text: 'Une palabras cortadas y quita encabezados y números de página.',
    detail: 'Compara todas las páginas para hallar lo que se repite y consulta el propio libro antes de unir una palabra.',
    art: (
      <div className="art-join">
        <span>li</span><b>-</b><span>bros</span>
      </div>
    ),
  },
]

export default function HowItWorks() {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="how" id="como">
      <m.h2 variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
        Cuatro pasos, <span>ninguno en la nube</span>
      </m.h2>
      <m.ul className="cards" variants={group} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
        {STEPS.map((step, i) => {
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
