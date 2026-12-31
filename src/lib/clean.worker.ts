import { cleanBook, joinPages } from './clean'
import { wordsToCheck } from './review'
import type { Box, Doubt, Line, Picture } from './types'

export interface CleanRequest {
  id: number
  raw: Map<number, Line[]>
  edited: Map<number, string>
  /** Palabras leídas con poca confianza en cada página. */
  doubts: Map<number, Doubt[]>
  /** Zonas de cada página que parecen fotos. */
  boxes: Map<number, Box[]>
  dropRunning: boolean
}

export interface CleanResult {
  id: number
  pages: Map<number, string>
  book: string
  /** De las dudosas, las que el resto del libro no confirma. */
  words: Map<number, Doubt[]>
  pictures: Map<number, Picture[]>
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<CleanRequest>) => void) | null
  postMessage(message: CleanResult): void
}

scope.onmessage = ({ data: { id, raw, edited, doubts, boxes, dropRunning } }) => {
  const { pages, vocabulary, pictures } = cleanBook(raw, dropRunning, boxes)
  const texts = [...raw.keys()]
    .sort((a, b) => a - b)
    .map((page) => ({ page, text: edited.get(page) ?? pages.get(page) ?? '', pictures: pictures.get(page) }))
  const words = new Map(texts.map(({ page, text }) => [page, wordsToCheck(doubts.get(page) ?? [], text, vocabulary)]))
  scope.postMessage({ id, pages, book: joinPages(texts, vocabulary), words, pictures })
}
