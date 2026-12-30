import { AnimatePresence, m } from 'framer-motion'
import { useState } from 'react'
import { EASE_EDITORIAL, rise, SPRING_TACTILE, VIEWPORT_ONCE } from '../../lib/motion'
import Icon from '../ui/Icon'

const QUESTIONS = [
  ['¿A dónde va mi PDF?', 'A ninguna parte. Se abre, se lee y se guarda en este navegador. No hay cuenta ni servidor que lo reciba, y puedes borrarlo cuando quieras.'],
  ['¿Qué archivos puedo usar?', 'Libros en PDF, normales o escaneados. Las imágenes sueltas y los PDF con contraseña todavía no.'],
  ['¿Cuánto tarda?', 'Un libro de 276 páginas tardó unos 5 minutos en un portátil. Un móvil lee menos páginas a la vez, así que cuenta con bastante más y tenlo cargando.'],
  ['¿Funciona sin internet?', 'Sí, después de descargar el lector una vez. Instalada como app se descarga sola la primera vez que la abres.'],
  ['¿Dónde están mis libros y cómo los borro?', 'Los verás al principio de la portada, en «Tus libros». Toca la papelera para borrar uno, o ábrelo y elige «Borrar este libro» en los ajustes.'],
  ['¿Puedo cerrar la pestaña?', 'Sí. Cada página se guarda al terminar y podrás continuar donde lo dejaste. Mientras lee, deja la pestaña abierta y la pantalla encendida.'],
  ['¿Y si una palabra sale mal?', 'Las páginas dudosas quedan marcadas. Compara el texto con la foto y corrígelo ahí mismo.'],
] as const

export default function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section className="faq" id="preguntas">
      <h2>Antes de empezar</h2>
      <ul>
        {QUESTIONS.map(([question, answer], i) => (
          <m.li key={question} layout="position" transition={SPRING_TACTILE} variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
            <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <span>{question}</span>
              <m.span className="dot" animate={{ rotate: open === i ? 45 : 0 }} transition={SPRING_TACTILE}>
                <Icon name="plus" />
              </m.span>
            </button>
            <AnimatePresence mode="popLayout" initial={false}>
              {open === i && (
                <m.p
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_EDITORIAL, delay: 0.05 } }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                >
                  {answer}
                </m.p>
              )}
            </AnimatePresence>
          </m.li>
        ))}
      </ul>
    </section>
  )
}
