import { useEffect, useState, type ReactNode } from 'react'
import { HEADING_PREFIX, PICTURE } from '../../lib/clean'
import { download } from '../../lib/export'
import { t } from '../../lib/i18n'
import { renderPicture, type Pdf } from '../../lib/pdf'
import type { Picture } from '../../lib/types'
import Icon from '../ui/Icon'

/** Una foto del libro, recortada de su página y sin ampliar. */
export function BookPicture({ pdf, picture }: { pdf: Pdf; picture: Picture }) {
  const [image, setImage] = useState<{ url: string; file: File } | null>(null)
  const { page, name, x0, x1, y0, y1 } = picture
  useEffect(() => {
    let current = true
    let url = ''
    renderPicture(pdf, page, { x0, x1, y0, y1 }).then(
      ({ blob }) => {
        if (!current) return
        url = URL.createObjectURL(blob)
        setImage({ url, file: new File([blob], name, { type: 'image/jpeg' }) })
      },
      () => {},
    )
    return () => {
      current = false
      URL.revokeObjectURL(url)
    }
  }, [pdf, page, name, x0, x1, y0, y1])
  return (
    <figure className="book-picture">
      {image ? <img src={image.url} alt={t(`Foto de la página ${page}`, `Picture on page ${page}`)} /> : <div className="picture-wait" />}
      <button className="link" disabled={!image} onClick={() => image && download(image.file)}><Icon name="save" size={20} /> {t('Guardar foto', 'Save picture')}</button>
    </figure>
  )
}

interface Props {
  text: string
  pdf: Pdf
  /** Fotos de una sola página, que se colocan entre sus párrafos. */
  pictures?: Picture[]
  /** Fotos del libro entero, cuyo sitio ya viene marcado en el texto. */
  marked?: Picture[]
  show?(paragraph: string): ReactNode
}

/** Párrafos, títulos y fotos, en el orden del libro. */
export default function PageText({ text, pdf, pictures = [], marked, show = (paragraph) => paragraph }: Props) {
  const paragraphs = text ? text.split('\n\n') : []
  const at = (i: number) =>
    pictures.filter((p) => Math.min(p.before, paragraphs.length) === i).map((p) => <BookPicture key={p.name} pdf={pdf} picture={p} />)
  return (
    <>
      {paragraphs.map((paragraph, i) => {
        const name = marked && paragraph.match(PICTURE)?.[2]
        const picture = name && marked.find((p) => p.name === name)
        return [
          ...at(i),
          picture ? <BookPicture key={i} pdf={pdf} picture={picture} />
            : paragraph.startsWith(HEADING_PREFIX) ? <h3 key={i}>{show(paragraph.slice(HEADING_PREFIX.length))}</h3>
            : <p key={i}>{show(paragraph)}</p>,
        ]
      })}
      {at(paragraphs.length)}
    </>
  )
}
