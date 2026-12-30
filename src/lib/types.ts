/** Una línea de texto. Las coordenadas van de 0 a 1 respecto al tamaño de la página. */
export interface Line {
  text: string
  x0: number
  x1: number
  y0: number
  y1: number
  /** Altura de la fila tipográfica (0 a 1 respecto al alto de la página). */
  height: number
}

export type PageSource = 'native' | 'ocr'

/** Lo que se guarda de cada página: líneas crudas, para poder volver a limpiarlas. */
export interface PageRecord {
  docId: string
  page: number
  source: PageSource
  lines: Line[]
  /** Confianza media del OCR, de 0 a 100. */
  confidence: number | null
  /** Proporción (0 a 1) del texto de la foto que quedó sin leer. */
  missing?: number
  /** Trozos de línea que no se pudieron leer. */
  unread?: number
  /** Versión del lector que produjo estas líneas (READER_VERSION). */
  reader?: number
  /** Corrección manual; si existe, sustituye al texto limpio. */
  edited: string | null
}

export type Language = 'eng' | 'spa' | 'eng+spa'

export interface DocRecord {
  id: string
  name: string
  numPages: number
  language: Language
  updatedAt: number
  /** Copia del PDF para poder reanudar. Falta si no cupo en el almacenamiento. */
  file?: Blob
}
