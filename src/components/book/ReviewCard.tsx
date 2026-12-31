import { m } from 'framer-motion'
import { useState } from 'react'
import { t } from '../../lib/i18n'
import { SPRING_SOFT } from '../../lib/motion'
import type { Review } from '../../lib/review'
import type { Box } from '../../lib/types'
import Icon from '../ui/Icon'
import Press from '../ui/Press'

/** La foto de la página y su tamaño; sin `url` si no se pudo dibujar. */
export interface Preview {
  url: string | null
  width: number
  height: number
}

const SHOWN = 4

function wordsReason({ cause, words }: Review): [string, string] {
  if (cause === 'stray')
    return [t('Puede sobrar texto', 'There may be extra text'), t('Hay letras sueltas sin sentido. Suele pasar cuando la página tiene una imagen o una mancha.', 'There are loose letters that make no sense. It often happens when the page has a picture or a stain.')]
  if (cause === 'blurry')
    return [t(`${words.length} palabras dudosas`, `${words.length} doubtful words`), t('Son bastantes, así que la foto puede estar borrosa, torcida o con sombra en esa parte.', 'That is quite a few, so the photo may be blurry, tilted or in shadow there.')]
  if (words.length === 1)
    return [t('Una palabra dudosa', 'One doubtful word'), t('No se leyó con claridad y no aparece en ninguna otra parte del libro.', 'It was not clear to read and appears nowhere else in the book.')]
  return [t(`${words.length} palabras dudosas`, `${words.length} doubtful words`), t('No se leyeron con claridad y no aparecen en ninguna otra parte del libro.', 'They were not clear to read and appear nowhere else in the book.')]
}

/** Resalta zonas sobre la foto, como con un rotulador. */
export function Marks({ boxes, preview: { width, height } }: { boxes: Box[]; preview: Preview }) {
  return (
    <g className="marks">
      {boxes.map((box, i) => (
        <rect key={i} x={box.x0 * width - 4} y={box.y0 * height - 4} width={(box.x1 - box.x0) * width + 8} height={(box.y1 - box.y0) * height + 8} rx={6} />
      ))}
    </g>
  )
}

/** El trozo de la foto donde está la duda, con un poco de lo que la rodea. */
function Crop({ box, preview, around }: { box: Box; preview: Preview | null; around: number }) {
  if (!preview?.url) return <svg aria-hidden="true" />
  const { url, width, height } = preview
  const tall = (box.y1 - box.y0) * height * 1.9
  const wide = (box.x1 - box.x0) * width + around * width
  const left = Math.max(0, Math.min(width - wide, ((box.x0 + box.x1) * width - wide) / 2))
  const top = ((box.y0 + box.y1) * height - tall) / 2
  return (
    <svg viewBox={`${left} ${top} ${wide} ${tall}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <image href={url} width={width} height={height} />
      <Marks boxes={[box]} preview={preview} />
    </svg>
  )
}

interface Props {
  review: Review
  preview: Preview | null
  editing: boolean
  onApprove(): void
  onEdit(): void
}

/** Explica por qué conviene mirar la página, con la prueba al lado. */
export default function ReviewCard({ review, preview, editing, onApprove, onEdit }: Props) {
  const [all, setAll] = useState(false)
  const { gaps, words } = review
  const [title, detail] = wordsReason(review)
  const shown = all ? words : words.slice(0, SHOWN)
  return (
    <m.aside className="review-card" aria-label={t('Por qué conviene revisarla', 'Why it is worth checking')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={SPRING_SOFT}>
      {gaps.length > 0 && (
        <div className="reason">
          <div>
            <h3>{t('Puede faltar texto', 'Some text may be missing')}</h3>
            <p>{t('En la foto hay letras que no se pudieron leer. Mira si lo marcado está en el texto.', 'The photo has letters that could not be read. See if the highlighted part is in the text.')}</p>
          </div>
          <ul className="evidence wide">
            {gaps.slice(0, SHOWN).map((box, i) => <li key={i}><Crop box={box} preview={preview} around={0.24} /></li>)}
          </ul>
        </div>
      )}
      {words.length > 0 && (
        <div className="reason">
          <div>
            <h3>{title}</h3>
            <p>{detail}</p>
          </div>
          <ul className="evidence">
            {shown.map((word) => (
              <li key={word.text}>
                <Crop box={word} preview={preview} around={0.06} />
                <span><small>{t('Se leyó', 'Read as')}</small>{word.text}</span>
              </li>
            ))}
          </ul>
          {words.length > shown.length && (
            <button className="link" onClick={() => setAll(true)}>
              {words.length - SHOWN === 1 ? t('Ver la otra', 'Show the other one') : t(`Ver las otras ${words.length - SHOWN}`, `Show the other ${words.length - SHOWN}`)}
            </button>
          )}
        </div>
      )}
      {!editing && (
        <div className="review-actions">
          <Press onClick={onApprove}><Icon name="check" size={20} /> {t('Está bien', 'Looks right')}</Press>
          <Press look="soft" onClick={onEdit}><Icon name="pencil" size={20} /> {t('Corregir', 'Edit')}</Press>
        </div>
      )}
    </m.aside>
  )
}
