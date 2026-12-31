import { useEffect, useState } from 'react'
import { canShareFiles, download, makeFile, plainText, type ExportFormat, type PictureFiles } from '../../lib/export'
import { loadPictures } from '../../lib/pictureFiles'
import type { Pdf } from '../../lib/pdf'
import type { Picture } from '../../lib/types'
import BottomSheet from '../ui/BottomSheet'
import Icon from '../ui/Icon'
import Press from '../ui/Press'
import { t } from '../../lib/i18n'

interface Props {
  open: boolean
  book: string
  name: string
  pdf: Pdf
  pictures: Map<number, Picture[]>
  pending: number
  /** Hay páginas leídas de una foto. */
  scanned: boolean
  /** Cuántas páginas quedan con dudas. */
  doubtful: number
  onClose(): void
  onDone(message: string): void
}

const formats = (): [ExportFormat, string, string][] => [
  ['docx', 'Word', t('Para editarlo o imprimirlo', 'To edit or print')],
  ['txt', t('Texto', 'Text'), t('Se abre en cualquier parte', 'Opens anywhere')],
  ['md', 'Markdown', t('Conserva los títulos', 'Keeps the headings')],
]

export default function ExportSheet({ open, book, name, pdf, pictures, pending, scanned, doubtful, onClose, onDone }: Props) {
  const [format, setFormat] = useState<ExportFormat>('docx')
  const share = canShareFiles()
  // Se preparan al abrir: compartir exige que el archivo esté listo en el momento de tocar.
  const [files, setFiles] = useState<{ from: Map<number, Picture[]>; ready: PictureFiles } | null>(null)
  const ready = files?.from === pictures ? files.ready : null
  useEffect(() => {
    if (!open || ready) return
    let current = true
    void loadPictures(pdf, [...pictures.values()].flat()).then((loaded) => current && setFiles({ from: pictures, ready: loaded }))
    return () => {
      current = false
    }
  }, [open, ready, pdf, pictures])

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText(book))
      onClose()
      onDone(t('Copiado, sin salir de tu navegador', 'Copied, without leaving your browser'))
    } catch {
      onDone(t('El navegador no dejó copiar. Prueba a guardar el archivo.', 'The browser blocked copying. Try saving the file.'))
    }
  }

  async function send() {
    const file = makeFile(book, name, format, ready!)
    try {
      await navigator.share(navigator.canShare({ files: [file] }) ? { files: [file] } : { text: plainText(book) })
      onClose()
    } catch (error) {
      if ((error as Error).name !== 'AbortError') onDone(t('No se pudo compartir. Prueba a guardar el archivo.', 'Sharing failed. Try saving the file.'))
    }
  }

  return (
    <BottomSheet open={open} title={t('Llévate el texto', 'Take the text with you')} onClose={onClose}>
      {pending > 0 && <p className="sheet-note">{t(`Faltan ${pending} páginas por leer. Se exportará lo que ya está listo.`, `${pending} pages are still unread. What is ready will be exported.`)}</p>}
      {pictures.size > 0 && format === 'txt' && <p className="sheet-hint">{t('Un archivo de texto no puede llevar fotos: en su lugar irá una nota.', 'A text file cannot hold pictures: a note will take their place.')}</p>}
      <div className="formats" role="radiogroup" aria-label={t('Formato', 'Format')}>
        {formats().map(([id, label, hint]) => (
          <button key={id} role="radio" aria-checked={format === id} className={`format ${id}`} onClick={() => setFormat(id)}>
            <b>.{id}</b>
            <span>{label}<small>{hint}</small></span>
            <Icon name="check" />
          </button>
        ))}
      </div>
      {scanned && (
        <p className="sheet-hint">
          {t('Leer fotos nunca es exacto al 100 %, así que puede quedar algún error.', 'Reading photos is never 100% exact, so a few mistakes may remain.')}
          {doubtful === 1 && t(' Hay 1 página con dudas que puedes mirar antes.', ' There is 1 page you may want to check first.')}
          {doubtful > 1 && t(` Hay ${doubtful} páginas con dudas que puedes mirar antes.`, ` There are ${doubtful} pages you may want to check first.`)}
        </p>
      )}
      <div className="sheet-actions">
        {share && <Press className="full" disabled={!ready} onClick={send}><Icon name="share" /> {t('Compartir', 'Share')}</Press>}
        <Press
          look={share ? 'soft' : 'ink'}
          disabled={!ready}
          onClick={() => {
            download(makeFile(book, name, format, ready!))
            onClose()
            onDone(t(`Guardado como ${name}.${format}`, `Saved as ${name}.${format}`))
          }}
        >
          <Icon name="save" /> {t('Guardar', 'Save')}
        </Press>
        <Press look="soft" onClick={copy}><Icon name="copy" /> {t('Copiar', 'Copy')}</Press>
      </div>
    </BottomSheet>
  )
}
