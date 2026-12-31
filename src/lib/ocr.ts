import Tesseract from 'tesseract.js'
import { dropRepeats, fullHeight, isRead, isSolid, lineFrom, mergeReadings, patchLines, rowHeight, trimGarbage, type ReadLine, type ReadWord } from './coverage'
import type { FilterRequest, SegmentImage } from './preprocess.worker'
import type { Box, Doubt, Language, Line } from './types'
import { vendorUrl } from './vendor'
import { t } from './i18n'

export interface OcrResult {
  lines: Line[]
  confidence: number
  /** Zonas de la foto con letras que siguen sin leerse tras todos los intentos. */
  gaps: Box[]
  /** Palabras que conviene contrastar con el resto del libro. */
  doubts: Doubt[]
}

/** Por encima de esta proporción se considera que a la página le falta texto. */
export const MISSING_LIMIT = 0.03

/**
 * Por debajo de esta confianza, una palabra se contrasta con el resto del libro. En el
 * libro de referencia, más arriba la mitad de los avisos ya eran palabras correctas.
 */
const DOUBT_LIMIT = 70

/** Anchura mínima (respecto a la página) de un trozo sin leer que importa: menos son motas o folios. */
const WORD_WIDTH = 0.05

/**
 * Lecturas de una página, de la más fiable a la de último recurso. Las siguientes
 * solo se usan si a la anterior le faltó texto: cada ajuste falla en sitios distintos.
 */
const READINGS = [
  { longSide: 2000, mode: Tesseract.PSM.AUTO },
  { longSide: 2000, mode: Tesseract.PSM.SINGLE_BLOCK },
  { longSide: 3000, mode: Tesseract.PSM.AUTO },
]

const toWords = (line: Tesseract.Line, width: number, height: number): ReadWord[] =>
  line.words
    .filter((word) => word.text.trim())
    .map(({ text, confidence, bbox }, i, all) => ({
      // Una «I» suelta se confunde con un corchete o una barra; al final de línea suele ser una mota.
      text: /^[[\]|]$/.test(text.trim()) && confidence > 60 && i < all.length - 1 ? 'I' : text.trim(),
      confidence,
      x0: bbox.x0 / width,
      x1: bbox.x1 / width,
      y0: bbox.y0 / height,
      y1: bbox.y1 / height,
    }))

/** Palabras que se dan por leídas: basta una confianza media si no son restos sueltos. */
const readWords = (lines: ReadLine[]) =>
  trimGarbage(lines).flatMap((line) => line.words.filter(isRead))

const solidWords = (lines: ReadLine[]) => lines.flatMap((line) => line.words.filter(isSolid))

/**
 * Páginas que se leen a la vez. Cada una ocupa más de 150 MB, y un móvil cierra la
 * pestaña si se pasa: ahí van dos como mucho, o una si tiene poca memoria.
 */
export function laneCount() {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900
  if (phone) return memory <= 3 ? 1 : 2
  if (memory <= 4) return 2
  return Math.min(4, Math.max(2, Math.floor((navigator.hardwareConcurrency || 4) / 2)))
}

/** Trabaja sobre la imagen de una página fuera del hilo principal. */
export class PageFilter {
  #worker = new Worker(new URL('./preprocess.worker.ts', import.meta.url), { type: 'module' })
  #jobs = 0

  ask<T>(request: FilterRequest) {
    const id = ++this.#jobs
    return new Promise<T>((resolve, reject) => {
      this.#worker.onmessage = ({ data }) => {
        if (data.id !== id) return
        if (data.error) reject(new Error(data.error))
        else resolve(data.value)
      }
      this.#worker.onerror = (event) => reject(new Error(event.message || t('Falló el preprocesado', 'Image processing failed')))
      this.#worker.postMessage({ ...request, id }, 'bitmap' in request ? [request.bitmap] : [])
    })
  }

  /** ¿Qué proporción del texto visible queda fuera de estas líneas? */
  async missing(bitmap: ImageBitmap, lines: Line[]) {
    await this.ask({ kind: 'load', bitmap, straighten: false })
    return this.ask<number>({ kind: 'uncovered', boxes: lines })
  }

  dispose() {
    this.#worker.terminate()
  }
}

/** Un worker de preprocesado y uno de Tesseract que atienden una página a la vez. */
export class OcrLane {
  #tesseract: Promise<Tesseract.Worker>
  #filter = new PageFilter()

  constructor(language: Language) {
    const path = vendorUrl('tesseract')
    this.#tesseract = Tesseract.createWorker(language, Tesseract.OEM.LSTM_ONLY, {
      workerPath: `${path}/worker.min.js`,
      corePath: path,
      langPath: path,
      workerBlobURL: false,
      // El archivo ya viene de este sitio y lo guarda la caché HTTP.
      cacheMethod: 'none',
      errorHandler: () => {},
    })
    this.#tesseract.catch(() => {})
  }

  async #read(worker: Tesseract.Worker, longSide: number, mode: Tesseract.PSM): Promise<ReadLine[]> {
    const image = await this.#filter.ask<Blob>({ kind: 'image', longSide })
    const { width, height } = await createImageBitmap(image).then((bitmap) => {
      const size = { width: bitmap.width, height: bitmap.height }
      bitmap.close()
      return size
    })
    await worker.setParameters({ tessedit_pageseg_mode: mode })
    const { data } = await worker.recognize(image, {}, { text: false, blocks: true })
    const lines: ReadLine[] = []
    for (const block of data.blocks ?? [])
      for (const paragraph of block.paragraphs)
        for (const line of paragraph.lines) {
          const text = line.text.trim()
          // Manchas, bordes y fotos producen líneas cortas con confianza muy baja.
          if (!text || line.confidence < (text.length < 6 ? 45 : 25)) continue
          const words = toWords(line, width, height)
          if (!words.length) continue
          lines.push(lineFrom(words, (line.rowAttributes?.rowHeight || line.bbox.y1 - line.bbox.y0) / height))
        }
    return lines
  }

  /** Relee por separado cada trozo de línea que quedó sin reconocer. */
  async #rereadSegments(worker: Tesseract.Worker, lines: ReadLine[]) {
    const segments = await this.#filter.ask<SegmentImage[]>({ kind: 'segments', boxes: solidWords(lines), clipped: true })
    if (!segments.length) return lines
    const heights = lines.map((line) => line.height).sort((a, b) => a - b)
    const usual = heights[heights.length >> 1] ?? 0.02
    for (const { box, image, width, height, dash } of segments) {
      // Una mancha puede unir dos líneas en un mismo recorte.
      const several = box.y1 - box.y0 > usual * 2
      await worker.setParameters({
        tessedit_pageseg_mode: several ? Tesseract.PSM.SINGLE_BLOCK : Tesseract.PSM.SINGLE_LINE,
      })
      const { data } = await worker.recognize(image, {}, { text: false, blocks: true })
      const rows = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines))
      const read = rows.map((row) => toWords(row, width, height)
        // De coordenadas del recorte a coordenadas de la página.
        .map((word) => ({
          ...word,
          x0: box.x0 + word.x0 * (box.x1 - box.x0),
          x1: box.x0 + word.x1 * (box.x1 - box.x0),
          y0: box.y0 + word.y0 * (box.y1 - box.y0),
          y1: box.y0 + word.y1 * (box.y1 - box.y0),
        })))
      const first = read[0]?.[0]
      if (dash && first) read[0][0] = { ...first, text: `—${first.text.replace(/^[-–—_~]+/, '')}` }
      if (read.length < 2) lines = patchLines(lines, box, read.flat())
      else
        for (const words of read)
          if (words.length)
            lines = patchLines(lines, { ...box, y0: lineFrom(words, 0).y0, y1: lineFrom(words, 0).y1 }, words)
    }
    return lines
  }

  async recognize(bitmap: ImageBitmap): Promise<OcrResult> {
    const worker = await this.#tesseract
    await this.#filter.ask({ kind: 'load', bitmap, straighten: true })
    const readings: ReadLine[][] = []
    let lines: ReadLine[] = []
    for (const { longSide, mode } of READINGS) {
      readings.push(await this.#read(worker, longSide, mode))
      lines = await this.#rereadSegments(worker, mergeReadings(readings))
      const missing = await this.#filter.ask<number>({ kind: 'uncovered', boxes: readWords(lines) })
      const left = await this.#filter.ask<SegmentImage[]>({ kind: 'segments', boxes: readWords(lines), clipped: false })
      const unread = left.filter(({ box }) => box.x1 - box.x0 > WORD_WIDTH).length
      if (missing <= MISSING_LIMIT && !unread) break
    }
    lines = trimGarbage(lines)
    const missed = await this.#filter.ask<Box[]>({ kind: 'gaps', lines })
    lines = dropRepeats(lines)
    const row = rowHeight(lines)
    const doubtful = lines
      .flatMap((line) => line.words)
      .filter((word) => word.confidence < DOUBT_LIMIT && /\p{L}.*\p{L}/u.test(word.text))
    // La lectura se hace sobre la página enderezada, pero se enseñan sobre la foto original.
    const places = await this.#filter.ask<Box[]>({ kind: 'locate', boxes: [...missed, ...doubtful.map((word) => fullHeight(word, row))] })
    const gaps = places.slice(0, missed.length)
    const doubts = doubtful.map((word, i) => ({ text: word.text, ...places[missed.length + i] }))
    const letters = lines.reduce((sum, line) => sum + line.text.length, 0)
    return {
      lines: lines.map(({ text, x0, x1, y0, y1, height }) => ({ text, x0, x1, y0, y1, height })),
      confidence: letters ? lines.reduce((sum, line) => sum + line.confidence * line.text.length, 0) / letters : 0,
      gaps,
      doubts,
    }
  }

  pictures = (bitmap: ImageBitmap) => this.#filter.ask<Box[]>({ kind: 'pictures', bitmap })

  dispose() {
    this.#filter.dispose()
    this.#tesseract.then((worker) => worker.terminate()).catch(() => {})
  }
}
