import { cleanBook, joinPages } from './clean'
import type { Line } from './types'

export interface CleanRequest {
  id: number
  raw: Map<number, Line[]>
  edited: Map<number, string>
  dropRunning: boolean
}

export interface CleanResult {
  id: number
  pages: Map<number, string>
  book: string
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<CleanRequest>) => void) | null
  postMessage(message: CleanResult): void
}

scope.onmessage = ({ data: { id, raw, edited, dropRunning } }) => {
  const { pages, vocabulary } = cleanBook(raw, dropRunning)
  const texts = [...raw.keys()]
    .sort((a, b) => a - b)
    .map((page) => ({ page, text: edited.get(page) ?? pages.get(page) ?? '' }))
  scope.postMessage({ id, pages, book: joinPages(texts, vocabulary) })
}
