/** Zona de la página; las coordenadas van de 0 a 1. */
export interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Una palabra leída con poca confianza y su sitio en la foto. */
export interface Doubt extends Box {
  text: string
}

/** Una foto del libro y el párrafo de su página ante el que va. */
export interface Picture extends Box {
  page: number
  name: string
  before: number
}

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
  /** Zonas de la foto con letras que no se pudieron leer. */
  gaps?: Box[]
  /** Palabras leídas con poca confianza. */
  doubts?: Doubt[]
  /** Fotos e ilustraciones de la página; falta si aún no se han buscado. */
  pictures?: Box[]
  /** El usuario la miró y la dio por buena. */
  reviewed?: boolean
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
