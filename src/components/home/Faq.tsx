import { AnimatePresence, m } from 'framer-motion'
import { useState } from 'react'
import { EASE_EDITORIAL, rise, SPRING_TACTILE, VIEWPORT_ONCE } from '../../lib/motion'
import { t } from '../../lib/i18n'
import Icon from '../ui/Icon'

const questions = () => [
  [t('¿A dónde va mi PDF?', 'Where does my PDF go?'), t('A ninguna parte. Se abre, se lee y se guarda en este navegador. No hay cuenta ni servidor que lo reciba, y puedes borrarlo cuando quieras.', 'Nowhere. It is opened, read and saved in this browser. There is no account and no server to receive it, and you can delete it at any time.')],
  [t('¿Qué archivos puedo usar?', 'Which files can I use?'), t('Libros en PDF, sobre todo los hechos con fotos, como los de CamScanner. Si el PDF ya trae texto, lo copia al instante. Las imágenes sueltas y los PDF con contraseña todavía no.', 'PDF books, especially those made of photos, like the ones from CamScanner. If the PDF already has text, it is copied instantly. Single images and password-protected PDFs are not supported yet.')],
  [t('¿En qué idiomas lee?', 'Which languages can it read?'), t('Español e inglés, o los dos en el mismo libro. Es independiente del idioma de esta web.', 'English and Spanish, or both in the same book. This is separate from the language of this website.')],
  [t('¿Cuánto tarda?', 'How long does it take?'), t('Un libro de 276 páginas tardó unos 5 minutos en un portátil. Un móvil lee menos páginas a la vez, así que cuenta con bastante más y tenlo cargando.', 'A 276-page scanned book took about 5 minutes on a laptop. A phone reads fewer pages at once, so expect it to take much longer and keep it charging.')],
  [t('¿Funciona sin internet?', 'Does it work offline?'), t('Sí, después de descargar el lector una vez. Instalada como app se descarga sola la primera vez que la abres.', 'Yes, once you have downloaded the reader. If you install the app, it downloads by itself the first time you open it.')],
  [t('¿Dónde están mis libros y cómo los borro?', 'Where are my books and how do I delete them?'), t('Los verás al principio de la portada, en «Tus libros». Toca la papelera para borrar uno, o ábrelo y elige «Borrar este libro» en los ajustes.', 'They are at the top of the home page, under “Your books”. Tap the bin to delete one, or open it and choose “Delete this book” in the settings.')],
  [t('¿Puedo cerrar la pestaña?', 'Can I close the tab?'), t('Sí. Cada página se guarda al terminar y podrás continuar donde lo dejaste. Mientras lee, deja la pestaña abierta y la pantalla encendida.', 'Yes. Each page is saved when it is done, so you can pick up where you left off. While it is reading, keep the tab open and the screen on.')],
  [t('¿Y si una palabra sale mal?', 'What if a word is wrong?'), t('Puede pasar: leer una foto nunca es exacto al 100 %. Las páginas con dudas quedan marcadas, y en cada una verás el motivo junto al trozo de la foto. Si está bien, lo confirmas; si no, lo corriges ahí mismo.', 'It can happen: reading a photo is never 100% exact. Pages worth checking are flagged, and each one shows you why, next to that part of the photo. If it is right, confirm it; if not, fix it right there.')],
]

export default function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section className="faq" id="preguntas">
      <h2>{t('Antes de empezar', 'Before you start')}</h2>
      <ul>
        {questions().map(([question, answer], i) => (
          <m.li key={i} layout="position" transition={SPRING_TACTILE} variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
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
