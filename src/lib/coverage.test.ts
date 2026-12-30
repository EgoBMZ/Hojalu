import { describe, expect, it } from 'vitest'
import { dropRepeats, eraseLeadingDash, lineFrom, mergeReadings, patchLines, trimGarbage, uncoveredInk, unreadSegments, type ReadLine, type ReadWord } from './coverage'

const read = (text: string, y: number, confidence = 92, x0 = 0.1, x1 = 0.9): ReadLine => ({
  text, x0, x1, y0: y, y1: y + 0.02, height: 0.02, confidence, solid: confidence < 60 ? 2 : text.length, words: [],
})
const texts = (lines: ReadLine[]) => lines.map((l) => l.text)

describe('mergeReadings', () => {
  it('recupera el bloque que una lectura perdió, en su sitio', () => {
    const partial = [read('third line of text', 0.3), read('fourth line of text', 0.33)]
    const other = [read('The title', 0.1), read('second', 0.2), read('third line', 0.3)]
    expect(texts(mergeReadings([partial, other]))).toEqual(['The title', 'second', 'third line of text', 'fourth line of text'])
  })
  it('sustituye una línea ilegible y no duplica las buenas', () => {
    const a = [read('a good first line here', 0.1), read('er oH —_ e warm and', 0.2, 41)]
    const b = [read('a good first line', 0.101), read('warm and inviting.', 0.2, 93, 0.1, 0.4), read('—Essence', 0.198, 90, 0.7, 0.9)]
    expect(texts(mergeReadings([a, b]))).toEqual(['a good first line here', 'warm and inviting.', '—Essence'])
  })
})

it('uncoveredInk mide el texto sin leer e ignora bordes y fotos', () => {
  const size = 900
  const data = new Uint8ClampedArray(size * size * 4).fill(255)
  const paint = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) data.fill(0, (y * size + x0) * 4, (y * size + x0 + w) * 4)
  }
  for (let row = 0; row < 10; row++) for (let word = 0; word < 8; word++) paint(100 + word * 80, 100 + row * 40, 60, 15)
  for (let i = 0; i < size * size; i++) if (i % size % 5 > 2) data.fill(255, i * 4, i * 4 + 4) // trazos de letra
  paint(0, 0, 20, size) // borde del escáner
  paint(200, 840, 90, 20) // esquina oscura de la foto
  paint(300, 600, 300, 200) // foto
  const box = (from: number, to: number) => ({ x0: 0.1, x1: 0.85, y0: (100 + from * 40) / size, y1: (75 + to * 40) / size })
  expect(uncoveredInk(data, size, size, [box(0, 10)])).toBe(0)
  expect(uncoveredInk(data, size, size, [box(3, 10)])).toBeCloseTo(0.3, 1)
})

const word = (text: string, x0: number, x1: number, y: number, confidence = 92): ReadWord => ({
  text, x0, x1, y0: y, y1: y + 0.02, confidence,
})

describe('relectura de trozos', () => {
  const above = lineFrom([word('memories', 0.1, 0.5, 0.8), word('that are', 0.5, 0.9, 0.8)], 0.02)
  const below = lineFrom([word('Next', 0.1, 0.2, 0.9), word('paragraph', 0.6, 0.9, 0.9)], 0.02)
  it('arregla «CT J e warm and inviting. Essenc»', () => {
    const last = lineFrom([word('CT', 0.7, 0.72, 0.83, 20), word('J', 0.73, 0.74, 0.83, 10), word('warm', 0.1, 0.2, 0.84), word('and inviting.', 0.2, 0.4, 0.84), word('Essenc', 0.75, 0.88, 0.832, 40)], 0.02)
    const patched = patchLines([above, last, below], { x0: 0.69, x1: 0.9, y0: 0.825, y1: 0.855 }, [word('—Essence', 0.7, 0.9, 0.83)])
    expect(texts(patched)).toEqual(['memories that are', 'warm and inviting.', '—Essence', 'Next paragraph'])
  })
  it('no empeora una lectura buena y recorta la basura de los extremos', () => {
    expect(patchLines([above], { x0: 0.05, x1: 0.95, y0: 0.79, y1: 0.83 }, [word('mem', 0.1, 0.9, 0.8)])).toEqual([above])
    const dirty = lineFrom([word('er', 0.1, 0.12, 0.5, 20), word('—_', 0.13, 0.15, 0.5, 9), word('warm', 0.2, 0.3, 0.5)], 0.02)
    expect(texts(trimGarbage([dirty]))).toEqual(['warm'])
  })
  it('recorta solo lo no leído y borra las líneas vecinas', () => {
    const size = 900
    const data = new Uint8ClampedArray(size * size * 4).fill(255)
    const paint = (x0: number, y0: number, w: number, h: number) => {
      for (let y = y0; y < y0 + h; y++) data.fill(0, (y * size + x0) * 4, (y * size + x0 + w) * 4)
    }
    paint(100, 400, 200, 15)
    paint(600, 390, 100, 15)
    paint(500, 369, 300, 15)
    for (let i = 0; i < size * size; i++) if (i % size % 5 > 2) data.fill(255, i * 4, i * 4 + 4) // trazos de letra
    const [segment, ...rest] = unreadSegments(data, size, size, [
      { x0: 0.11, x1: 0.34, y0: 0.44, y1: 0.465 }, { x0: 0.55, x1: 0.9, y0: 0.41, y1: 0.426 },
    ])
    expect(rest).toHaveLength(0)
    // «Essenc»: la caja leída deja fuera el final de la palabra.
    const cut = [{ x0: 0.11, x1: 0.34, y0: 0.44, y1: 0.465 }, { x0: 0.55, x1: 0.9, y0: 0.41, y1: 0.426 }, { x0: 0.667, x1: 0.73, y0: 0.433, y1: 0.45 }]
    expect(unreadSegments(data, size, size, cut)).toHaveLength(0)
    expect(unreadSegments(data, size, size, cut, true)).toHaveLength(1)
    expect(segment.box.x0).toBeCloseTo(600 / 900, 2)
    expect(segment.pixels.slice(0, segment.width).every((v) => v === 255)).toBe(true)
  })
})

it('borra la raya inicial aunque toque la primera letra', () => {
  const width = 200
  const pixels = new Uint8Array(width * 100).fill(255)
  const paint = (x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0; y < y1; y++) pixels.fill(0, y * width + x0, y * width + x1)
  }
  paint(30, 80, 48, 54)
  paint(80, 100, 30, 70)
  expect(eraseLeadingDash(pixels, width, 100, 30)).toBe(true)
  expect(pixels[50 * width + 60]).toBe(255)
  expect(pixels[50 * width + 90]).toBe(0)
  expect(eraseLeadingDash(pixels, width, 100, 30)).toBe(false)
})

it('quita líneas leídas dos veces, pero no las que se parecen en otra parte', () => {
  const twice = [read('COMMUNION |', 0.01, 60), read('COMMUNION', 0.04), read('then we will', 0.3), read('then we will remain', 0.31), read('then we will', 0.6)]
  expect(texts(dropRepeats(twice))).toEqual(['COMMUNION', 'then we will remain', 'then we will'])
})
