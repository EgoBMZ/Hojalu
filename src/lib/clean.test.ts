import { describe, expect, it } from 'vitest'
import { cleanBook, explainCleaning, fixConfusions, hasUsableText, joinLines, joinPages, reconstruct, restoreDropCap, stripWatermark, toPlainText } from './clean'
import type { Line } from './types'

/** Construye una página: 45 líneas posibles, texto en el margen salvo que se indique. */
const line = (text: string, row: number, extra: Partial<Line> = {}): Line => ({
  text, x0: 0.1, x1: 0.9, y0: 0.05 + row * 0.02, y1: 0.065 + row * 0.02, height: 0.015, ...extra,
})

describe('marca de agua', () => {
  it('la elimina aunque el OCR falle en algunas letras', () => {
    expect(stripWatermark('Scanned by CamScanner')).toBe('')
    expect(stripWatermark('Scanncd bv CamScanncr')).toBe('')
    expect(stripWatermark('love Scanned with CamScanner')).toBe('love')
    expect(stripWatermark('She scanned the room by candlelight')).toBe('She scanned the room by candlelight')
  })
  it('no cuenta como texto útil', () => {
    expect(hasUsableText(Array(5).fill(line('Scanned by CamScanner', 0)))).toBe(false)
    expect(hasUsableText([line('Women talk about love. From girlhood on, we learn that conversations about it matter.', 0)])).toBe(true)
    expect(hasUsableText([line('\uE001\uE002 a□□ '.repeat(60), 0)])).toBe(false)
  })
})

describe('palabras cortadas', () => {
  it('las recompone', () => expect(joinLines('in our rela-', 'tionships with')).toBe('in our relationships with'))
  it('respeta guiones ortográficos', () => {
    expect(joinLines('the path to self-', 'love is')).toBe('the path to self-love is')
    expect(joinLines('many African-', 'American women')).toBe('many African-American women')
    expect(joinLines('a mid-', 'life', new Map([['mid-life', 3]]))).toBe('a mid-life')
    expect(joinLines('the COMMU-', 'NION')).toBe('the COMMUNION')
  })
})

describe('párrafos', () => {
  it('une líneas y separa por sangría', () => {
    const text = reconstruct([
      line('First paragraph starts here and', 0), line('continues on this line until', 1), line('it ends.', 2, { x1: 0.3 }),
      line('Second one is indented and', 3, { x0: 0.14 }), line('keeps going for a', 4), line('while longer', 5), line('until done.', 6),
    ])
    expect(text).toBe('First paragraph starts here and continues on this line until it ends.\n\nSecond one is indented and keeps going for a while longer until done.')
  })
  it('no confunde una página torcida con sangrías', () => {
    const rows = Array.from({ length: 30 }, (_, i) => line('some words', i, { x0: 0.1 + i * 0.004, x1: 0.9 + i * 0.004 }))
    expect(reconstruct(rows)).not.toContain('\n')
  })
})

describe('libro', () => {
  const body = ['alpha one goes', 'beta two follows', 'gamma three then', 'delta four ends', 'and more words here', 'closing the page']
  const pages = new Map(
    [101, 102, 103, 104].map((n) => [n, [
      line(n % 2 ? `GAINING POWER, LOSING L0VE` : 'COMMUNION', 0, { x0: 0.3, x1: 0.6 }),
      ...body.map((text, i) => line(`${text} ${n}x`, i + 3)),
      line(String(n), 44, { x0: 0.48, x1: 0.52 }),
      line('Scanned by CamScanner', 45),
    ]]),
  )
  it('quita encabezados que se repiten y folios', () => {
    pages.set(105, pages.get(101)!)
    const text = joinPages([...cleanBook(pages).pages].map(([page, text]) => ({ page, text })))
    expect(text).not.toMatch(/COMMUNION|GAINING|CamScanner|\b101\b/)
    expect(text).toContain('alpha one goes 101x beta two')
  })
  it('conserva el título de apertura del capítulo', () => {
    pages.set(106, [line('COMMUNION', 9, { height: 0.03 }), ...body.map((text, i) => line(text, i + 14))])
    expect(cleanBook(pages).pages.get(106)).toContain('## COMMUNION\n\nalpha')
  })
  it('une el texto partido entre dos páginas', () => {
    expect(joinPages([{ page: 1, text: 'Uno.\n\nour rela-' }, { page: 2, text: 'tionships. End.' }, { page: 3, text: 'New one.' }]))
      .toBe('Uno.\n\nour relationships. End.\n\nNew one.')
    expect(joinPages([{ page: 1, text: 'without end' }, { page: 9, text: 'Other' }])).toBe('without end\n\nOther')
  })
  it('exporta texto sin marcas de Markdown', () => expect(toPlainText('## Title\n\nBody')).toBe('Title\n\nBody'))
  it('limpia 300 páginas con rapidez', () => {
    const many = new Map(Array.from({ length: 300 }, (_, p) => [p, Array.from({ length: 36 }, (_, i) =>
      line(`${(p * 7919 + i * 104729).toString(36)} short words ${(p * i).toString(36)}`, i, { x1: i % 9 ? 0.9 : 0.5 }))]))
    const start = performance.now()
    cleanBook(many)
    expect(performance.now() - start).toBeLessThan(1500)
  })
})

describe('confusiones del OCR', () => {
  it('corrige la I y las comillas sin tocar números ni comillas españolas', () => {
    expect(fixConfusions('«A book, 1 like it. | know 1 will”')).toBe('“A book, I like it. I know I will”')
    expect(fixConfusions('Chapter 1 begins in 1 of 3 «casas» here')).toBe('Chapter 1 begins in 1 of 3 «casas» here')
  })
  it('separa ligaduras y rechaza capas de texto que las perdieron', () => {
    expect(cleanBook(new Map([[1, [line('one’s \uFB01nding it', 5)]]])).pages.get(1)).toBe('one’s finding it')
    expect(hasUsableText([line('one’s \u0002nding it, and practical means for opening oneself to the love found', 0)])).toBe(false)
  })
})

describe('restos vistos en fotos reales', () => {
  it('quita motas y folios con basura', () => {
    const rows = [line('cannot be just deny |', 10), line('themselves and more', 11), line('7 4 ry', 44), line('dl', 45)]
    expect(cleanBook(new Map([[1, rows]])).pages.get(1)).toBe('cannot be just deny themselves and more')
  })
  it('recompone una palabra cuyo guion se leyó como punto', () => {
    const vocabulary = new Map([['relationships', 9], ['love', 50], ['that', 90]])
    expect(joinLines('the midst of rela.', 'tionships charged', vocabulary)).toBe('the midst of relationships charged')
    expect(joinLines('under patri', 'archal rule', new Map([['patriarchal', 40], ['patri', 1]]))).toBe('under patriarchal rule')
    expect(joinLines('openly choose part', 'ners from', new Map([['partners', 80], ['part', 50]]))).toBe('openly choose partners from')
    expect(joinLines('see the', 'rapist who', new Map([['therapist', 5], ['the', 900], ['rapist', 1]]))).toBe('see the rapist who')
    expect(joinLines('I love.', 'that is', vocabulary)).toBe('I love. that is')
  })
})

it('repone la letra capital de un capítulo', () => {
  const words = new Map([['women', 90], ['every', 20], ['very', 9], ['searching', 5], ['my', 80], ['the', 200], ['our', 60], ['your', 5]])
  expect(restoreDropCap('OMEN are not', words)).toBe('WOMEN are not')
  expect(restoreDropCap('VERY day I talk', words)).toBe('EVERY day I talk')
  expect(restoreDropCap('S EARCHING for love', words)).toBe('SEARCHING for love')
  expect(restoreDropCap('y search for love', words)).toBe('My search for love')
  expect(restoreDropCap('M, mother never', words)).toBe('My mother never')
  expect(restoreDropCap('WoMEN who', words)).toBe('WOMEN who')
  expect(restoreDropCap('OUR lives', words)).toBe('OUR lives')
  expect(restoreDropCap('The usual text', words)).toBe('The usual text')
})

it('explica qué quitó y qué unió la limpieza', () => {
  const lines = [line('COMMUNION', 0), line('the midst of rela-', 3), line('tionships that last', 4), line('102', 44)]
  const { raw, joined } = explainCleaning(lines, 'the midst of relationships that last')
  expect(raw.map((r) => [r.removed, r.cut])).toEqual([[true, false], [false, true], [false, false], [true, false]])
  expect([...joined]).toEqual(['relationships'])
})
