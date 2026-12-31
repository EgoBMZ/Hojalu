import { describe, expect, it } from 'vitest'
import { buildVocabulary } from './clean'
import { findGaps, lineFrom, type ReadLine } from './coverage'
import { reviewOf, wordsToCheck } from './review'
import type { Doubt, PageRecord } from './types'

const box = { x0: 0.1, x1: 0.2, y0: 0.1, y1: 0.12 }
const doubts = (...words: string[]): Doubt[] => words.map((text) => ({ text, ...box }))
const vocabulary = buildVocabulary([
  [{ text: "a woman's heart is not a woman's comance, says Winterson", height: 0.02, ...box }],
  [{ text: 'the disastrous romance of a woman', height: 0.02, ...box }],
])
const check = (words: string[], text: string) => wordsToCheck(doubts(...words), text, vocabulary).map((d) => d.text)

describe('wordsToCheck', () => {
  it('confía en lo que el libro repite y duda de lo que solo sale una vez', () => {
    expect(check(['comance,', "woman's", 'woman’s'], "a woman's comance, a woman’s")).toEqual(['comance'])
  })
  it('olvida lo que ya no está en el texto: palabras unidas, encabezados o corregidas', () => {
    expect(check(['disas-', 'comance,'], 'the disastrous romance')).toEqual([])
  })
  it('no repite una palabra ni avisa por letras sueltas o signos', () => {
    expect(check(['gyself', '“gyself”', 'q', '—'], 'gyself q —')).toEqual(['gyself'])
  })
})

describe('reviewOf', () => {
  const record: PageRecord = { docId: 'x', page: 1, source: 'ocr', lines: [], confidence: 90, gaps: [], doubts: [], edited: null }
  it('no marca una página sin motivos ni una ya revisada', () => {
    expect(reviewOf(record)).toBeNull()
    expect(reviewOf({ ...record, gaps: [box], reviewed: true }, doubts('gyself'))).toBeNull()
  })
  it('distingue palabras sueltas, texto que sobra y foto poco clara', () => {
    expect(reviewOf({ ...record, gaps: [box] })?.gaps).toHaveLength(1)
    expect(reviewOf(record, doubts('comance'))?.cause).toBe('words')
    expect(reviewOf(record, doubts('Rh', 'kg', 'wy'))?.cause).toBe('stray')
    expect(reviewOf(record, doubts('wparating', 'cemains', 'pligued', 'amention', 'isthan'))?.cause).toBe('blurry')
  })
})

describe('findGaps', () => {
  // Diez renglones de ocho palabras con cinco letras cada una.
  const width = 1000
  const height = 1400
  const page = (extra?: (paint: (x: number, y: number, w: number, h: number) => void) => void) => {
    const data = new Uint8ClampedArray(width * height * 4).fill(255)
    const paint = (x: number, y: number, w: number, h: number) => {
      for (let v = y; v < y + h; v++) data.fill(0, (v * width + x) * 4, (v * width + x + w) * 4)
    }
    const letter = (x: number, y: number) => {
      paint(x, y, 3, 18)
      paint(x + 7, y, 3, 18)
      paint(x, y + 7, 10, 3)
    }
    for (let row = 0; row < 10; row++) for (let word = 0; word < 8; word++) for (let n = 0; n < 5; n++) letter(100 + word * 95 + n * 14, 200 + row * 50)
    extra?.(paint)
    return data
  }
  const lines = (skip?: [number, number], confidence = 90): ReadLine[] =>
    Array.from({ length: 10 }, (_, row) =>
      lineFrom(
        Array.from({ length: 8 }, (_, word) => ({
          text: 'HHHHH', confidence, x0: (100 + word * 95) / width, x1: (166 + word * 95) / width, y0: (200 + row * 50) / height, y1: (218 + row * 50) / height,
        })).filter((_, word) => !(skip?.[0] === row && skip[1] === word)),
        30 / height,
      ),
    )

  it('señala la palabra que falta, y solo esa', () => {
    const gaps = findGaps(page(), width, height, lines([4, 0]))
    expect(gaps).toHaveLength(1)
    expect(gaps[0].x0).toBeCloseTo(0.1, 1)
    expect(gaps[0].y0).toBeCloseTo(400 / height, 1)
  })
  it('no avisa si todo se leyó, aunque fuera con poca confianza', () => {
    expect(findGaps(page(), width, height, lines())).toEqual([])
    expect(findGaps(page(), width, height, lines(undefined, 30))).toEqual([])
  })
  it('no confunde con texto una sombra ni una raya decorativa', () => {
    const shaded = page((paint) => {
      paint(300, 760, 300, 5)
      for (let i = 0; i < 60; i++) paint(150 + i * 9, 850 + (i % 3), 9, 14)
    })
    expect(findGaps(shaded, width, height, lines())).toEqual([])
  })
})
