import { useState } from 'react'
import { toPlainText } from '../../lib/clean'
import { canShareFiles, download, makeFile, type ExportFormat } from '../../lib/export'
import BottomSheet from '../ui/BottomSheet'
import Icon from '../ui/Icon'
import Press from '../ui/Press'

interface Props {
  open: boolean
  book: string
  name: string
  pending: number
  onClose(): void
  onDone(message: string): void
}

const FORMATS: [ExportFormat, string, string][] = [
  ['docx', 'Word', 'Para editarlo o imprimirlo'],
  ['txt', 'Texto', 'Se abre en cualquier parte'],
  ['md', 'Markdown', 'Conserva los títulos'],
]

export default function ExportSheet({ open, book, name, pending, onClose, onDone }: Props) {
  const [format, setFormat] = useState<ExportFormat>('docx')
  const share = canShareFiles()

  async function copy() {
    try {
      await navigator.clipboard.writeText(toPlainText(book))
      onClose()
      onDone('Copiado, sin salir de tu navegador')
    } catch {
      onDone('El navegador no dejó copiar. Prueba a guardar el archivo.')
    }
  }

  async function send() {
    const file = makeFile(book, name, format)
    try {
      await navigator.share(navigator.canShare({ files: [file] }) ? { files: [file] } : { text: toPlainText(book) })
      onClose()
    } catch (error) {
      if ((error as Error).name !== 'AbortError') onDone('No se pudo compartir. Prueba a guardar el archivo.')
    }
  }

  return (
    <BottomSheet open={open} title="Llévate el texto" onClose={onClose}>
      {pending > 0 && <p className="sheet-note">Faltan {pending} páginas por leer. Se exportará lo que ya está listo.</p>}
      <div className="formats" role="radiogroup" aria-label="Formato">
        {FORMATS.map(([id, label, hint]) => (
          <button key={id} role="radio" aria-checked={format === id} className={`format ${id}`} onClick={() => setFormat(id)}>
            <b>.{id}</b>
            <span>{label}<small>{hint}</small></span>
            <Icon name="check" />
          </button>
        ))}
      </div>
      <div className="sheet-actions">
        {share && <Press className="full" onClick={send}><Icon name="share" /> Compartir</Press>}
        <Press
          look={share ? 'soft' : 'ink'}
          onClick={() => {
            download(makeFile(book, name, format))
            onClose()
            onDone(`Guardado como ${name}.${format}`)
          }}
        >
          <Icon name="save" /> Guardar
        </Press>
        <Press look="soft" onClick={copy}><Icon name="copy" /> Copiar</Press>
      </div>
    </BottomSheet>
  )
}
