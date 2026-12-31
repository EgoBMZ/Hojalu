import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { cleanBook, joinPages } from './clean'
import { plainText, toDocx, toMarkdown } from './export'
import { findPictures } from './pictures'
import type { Line } from './types'

const W = 700
const H = 1000
function page(draw: (paint: (x: number, y: number, w: number, h: number, tone: number) => void) => void) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255)
  draw((x, y, w, h, tone) => {
    for (let v = y; v < y + h; v++) data.fill(tone, (v * W + x) * 4, (v * W + x + w) * 4)
  })
  // Renglones de letras sueltas en la mitad de abajo.
  for (let row = 0; row < 12; row++)
    for (let n = 0; n < 60; n++) for (let v = 0; v < 10; v++) data.fill(20, ((600 + row * 25 + v) * W + 80 + n * 9) * 4, ((600 + row * 25 + v) * W + 85 + n * 9) * 4)
  return data
}

describe('findPictures', () => {
  it('encuentra la foto entera, incluida su parte clara', () => {
    const [box, ...others] = findPictures(page((paint) => {
      paint(200, 100, 300, 100, 190) // cielo
      paint(200, 200, 300, 200, 60)
    }), W, H)
    expect(others).toEqual([])
    expect(box.x0 * W).toBeLessThanOrEqual(200)
    expect(box.x1 * W).toBeGreaterThanOrEqual(500)
    expect(box.y0 * H).toBeLessThanOrEqual(100)
    expect(box.y1 * H).toBeGreaterThanOrEqual(400)
    expect((box.x1 - box.x0) * W).toBeLessThan(320)
  })
  it('no confunde con fotos el texto ni las sombras del papel', () => {
    expect(findPictures(page(() => {}), W, H)).toEqual([])
    expect(findPictures(page((paint) => {
      paint(0, 0, 700, 12, 30)
      paint(0, 0, 12, 1000, 30)
      paint(80, 590, 540, 2, 0) // raya
    }), W, H)).toEqual([])
  })
})

const line = (text: string, y: number): Line => ({ text, x0: 0.1, x1: 0.9, y0: y, y1: y + 0.02, height: 0.02 })

it('coloca la foto en su sitio y quita las sílabas leídas dentro de ella', () => {
  const box = { x0: 0.1, x1: 0.9, y0: 0.3, y1: 0.6 }
  const raw = new Map([
    [1, [line('The first paragraph ends here.', 0.1), line('EX We es 5 wy', 0.4), line('The second paragraph starts here.', 0.7)]],
    [2, [line('Another page without pictures.', 0.1)]],
  ])
  const { pages, pictures } = cleanBook(raw, true, new Map([[1, [box]]]))
  expect(pages.get(1)).not.toContain('wy')
  expect(pictures.get(1)).toMatchObject([{ page: 1, name: 'foto-1-1.jpg', before: 1 }])
})

describe('fotos en el libro', () => {
  const picture = { page: 1, name: 'foto-1-1.jpg', x0: 0, x1: 1, y0: 0, y1: 1, before: 1 }
  it('no parten un párrafo que sigue en la página siguiente', () => {
    expect(joinPages([{ page: 1, text: 'one sentence that', pictures: [picture] }, { page: 2, text: 'goes on.\n\nEnd.' }]))
      .toBe('one sentence that goes on.\n\n![1](foto-1-1.jpg)\n\nEnd.')
  })
  it('van en el Word y el Markdown, y como nota en el texto', () => {
    const book = 'Uno.\n\n![1](foto-1-1.jpg)\n\nDos.'
    const files = new Map([['foto-1-1.jpg', { bytes: new Uint8Array([255, 216, 255]), width: 900, height: 300 }]])
    const zip = unzipSync(toDocx(book, files))
    expect(zip['word/media/foto-1-1.jpg']).toEqual(new Uint8Array([255, 216, 255]))
    // Se reduce a lo ancho de la hoja sin deformarse.
    expect(strFromU8(zip['word/document.xml'])).toContain(`cx="${450 * 12700}" cy="${150 * 12700}"`)
    expect(toMarkdown(book, files)).toMatch(/!\[.+ 1\]\[foto-1-1\.jpg\][^]+\n\n\[foto-1-1\.jpg\]: data:image\/jpeg;base64,\/9j\/$/)
    expect(plainText(book)).toMatch(/^Uno\.\n\n\[.+ 1\]\n\nDos\.$/)
  })
})
