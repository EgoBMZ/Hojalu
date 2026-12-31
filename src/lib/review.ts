import type { Vocabulary } from './clean'
import type { Box, Doubt, PageRecord } from './types'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Busca palabras enteras, sin que valgan como parte de otra. */
export const wholeWords = (words: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'u')

/**
 * De las palabras leídas con poca confianza, las que merece la pena mirar: siguen en
 * el texto final y no salen en ningún otro sitio del libro. El propio libro hace de
 * diccionario, así que sirve para cualquier idioma y para sus nombres propios.
 */
export function wordsToCheck(doubts: Doubt[], text: string, vocabulary: Vocabulary): Doubt[] {
  const found = new Map<string, Doubt>()
  for (const doubt of doubts)
    for (const part of doubt.text.split(/[—–]+|-(?=\p{L})/u)) {
      const word = part.match(/\p{L}(?:.*\p{L})?/u)?.[0]
      if (!word || word.length < 2 || found.has(word)) continue
      const pieces = word.toLowerCase().replace(/['’]s$/, '').split(/[^\p{L}]+/u)
      // Una vez es esta misma lectura; dos o más la confirman.
      const known = pieces.every((piece) => piece.length < 2 || (vocabulary.get(piece) ?? 0) > 1)
      if (!known && wholeWords([word]).test(text)) found.set(word, { ...doubt, text: word })
    }
  return [...found.values()]
}

/** Por qué conviene mirar una página. */
export interface Review {
  /** Zonas de la foto con letras que no están en el texto. */
  gaps: Box[]
  /** Palabras que se leyeron con dudas. */
  words: Doubt[]
  /** Qué pudo pasar con las palabras: sueltas, texto que sobra o una foto poco clara. */
  cause: 'words' | 'stray' | 'blurry'
}

/** Motivos para revisar una página, o null si no hay ninguno o ya se dio por buena. */
export function reviewOf(record: PageRecord | undefined, words: Doubt[] = [], pictures: Box[] = []): Review | null {
  const inside = (gap: Box, box: Box) => gap.x0 < box.x1 && gap.x1 > box.x0 && gap.y0 < box.y1 && gap.y1 > box.y0
  const gaps = (record?.gaps ?? []).filter((gap) => !pictures.some((box) => inside(gap, box)))
  if (!record || record.reviewed || (!gaps.length && !words.length)) return null
  // Una foto o una mancha se lee como un puñado de sílabas sueltas.
  const short = words.filter((word) => word.text.length <= 3).length
  const cause = words.length >= 3 && short >= words.length * 0.6 ? 'stray' : words.length >= 5 ? 'blurry' : 'words'
  return { gaps, words, cause }
}
