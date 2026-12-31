import type { Box, Line } from './types'

interface InkBlob {
  cells: number[]
  left: number
  right: number
  top: number
  bottom: number
  /** Tamaño y forma de letras; las motas y rayas pequeñas no lo cumplen. */
  isText: boolean
}

/** Reduce la página a una cuadrícula de tinta y agrupa la que se toca. */
function findBlobs(rgba: Uint8ClampedArray, width: number, height: number) {
  const cell = Math.max(2, Math.round(Math.max(width, height) / 300))
  const cols = Math.ceil(width / cell)
  const rows = Math.ceil(height / cell)
  const ink = new Uint8Array(cols * rows)
  const density = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let dark = 0
      let total = 0
      for (let y = r * cell; y < Math.min(height, (r + 1) * cell); y++)
        for (let x = c * cell; x < Math.min(width, (c + 1) * cell); x++) {
          total++
          if (rgba[(y * width + x) * 4] < 140) dark++
        }
      ink[r * cols + c] = dark > total * 0.1 ? 1 : 0
      density[r * cols + c] = dark / total
    }

  const blobs: InkBlob[] = []
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start]) continue
    ink[start] = 0
    const cells = [start]
    let left = cols
    let right = 0
    let top = rows
    let bottom = 0
    for (let n = 0; n < cells.length; n++) {
      const r = Math.floor(cells[n] / cols)
      const c = cells[n] % cols
      left = Math.min(left, c)
      right = Math.max(right, c)
      top = Math.min(top, r)
      bottom = Math.max(bottom, r)
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++)
        for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++)
          if (ink[y * cols + x]) {
            ink[y * cols + x] = 0
            cells.push(y * cols + x)
          }
    }
    // Se descartan fotos, líneas largas y restos pegados al borde del papel.
    const w = right - left + 1
    const h = bottom - top + 1
    const atEdge = left <= 1 || top <= 1 || right >= cols - 2 || bottom >= rows - 2
    if (h > 24 || h > w * 6 || w > h * 80 || atEdge) continue
    // Las letras dejan huecos blancos; una esquina oscura de la foto es casi maciza.
    const solid = cells.reduce((sum, i) => sum + density[i], 0) / cells.length > 0.75
    if (solid && cells.length > 40) continue
    blobs.push({ cells, left, right, top, bottom, isText: cells.length >= 6 && h >= 2 && !solid })
  }
  return { cell, cols, rows, blobs }
}

function coveredCells(boxes: Box[], width: number, height: number, cell: number, cols: number, rows: number) {
  const covered = new Uint8Array(cols * rows)
  for (const box of boxes) {
    const right = Math.min(cols - 1, Math.ceil((box.x1 * width) / cell))
    const bottom = Math.min(rows - 1, Math.ceil((box.y1 * height) / cell))
    for (let r = Math.max(0, Math.floor((box.y0 * height) / cell) - 1); r <= bottom; r++)
      covered.fill(1, r * cols + Math.max(0, Math.floor((box.x0 * width) / cell) - 1), r * cols + right + 1)
  }
  return covered
}

/** Proporción (0 a 1) de la tinta con aspecto de texto que queda fuera de las cajas. */
export function uncoveredInk(rgba: Uint8ClampedArray, width: number, height: number, boxes: Box[]) {
  const { cell, cols, rows, blobs } = findBlobs(rgba, width, height)
  const covered = coveredCells(boxes, width, height, cell, cols, rows)
  let text = 0
  let missing = 0
  for (const blob of blobs) {
    if (!blob.isText) continue
    text += blob.cells.length
    for (const i of blob.cells) if (!covered[i]) missing++
  }
  return text ? missing / text : 0
}

export interface Segment {
  box: Box
  /** Recorte en grises (un byte por píxel) solo con la tinta de este trozo. */
  pixels: Uint8Array
  width: number
  height: number
  /** Empezaba por una raya larga (—), que se borró del recorte. */
  dash: boolean
}

/**
 * Una raya larga al principio («—Essence») hace que Tesseract no encuentre la línea.
 * Se reconoce por su forma, fina y ancha, y se borra. Devuelve si la había.
 */
export function eraseLeadingDash(pixels: Uint8Array, width: number, height: number, pad: number) {
  const letter = height - pad * 2
  let start = -1
  let end = -1
  for (let x = 0; x < width; x++) {
    let top = -1
    let bottom = -1
    for (let y = 0; y < height; y++)
      if (pixels[y * width + x] < 140) {
        if (top < 0) top = y
        bottom = y
      }
    if (top < 0) {
      if (start < 0) continue
      break
    }
    if (bottom - top + 1 > letter * 0.25) break
    if (start < 0) start = x
    end = x
  }
  if (start < 0 || end - start < letter * 0.5) return false
  for (let y = 0; y < height; y++) pixels.fill(255, y * width, y * width + end + 1)
  return true
}

/**
 * Localiza los trozos de línea que no se leyeron bien y los recorta por separado.
 * La tinta de las líneas vecinas se borra: en una página curvada se meten unas en otras.
 */
export function unreadSegments(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  boxes: Box[],
  /** También los trozos con una letra o una raya perdida en un extremo («Essenc»). */
  clipped = false,
  limit = 30,
) {
  const { cell, cols, rows, blobs } = findBlobs(rgba, width, height)
  const covered = coveredCells(boxes, width, height, cell, cols, rows)
  const group = blobs.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
  // Dos manchas vecinas son del mismo trozo si las separa un espacio normal entre palabras.
  for (let i = 0; i < blobs.length; i++)
    for (let j = i + 1; j < blobs.length; j++) {
      const a = blobs[i]
      const b = blobs[j]
      if (b.top > a.bottom) break // vienen ordenadas de arriba abajo
      const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + 1
      const gap = Math.max(a.left, b.left) - Math.min(a.right, b.right)
      if (gap <= 7 && overlap >= Math.min(a.bottom - a.top, b.bottom - b.top) * 0.4) group[root(j)] = root(i)
    }
  const owner = new Int32Array(cols * rows).fill(-1)
  const groups = new Map<number, InkBlob[]>()
  blobs.forEach((blob, i) => {
    const id = root(i)
    for (const c of blob.cells) owner[c] = id
    groups.set(id, [...(groups.get(id) ?? []), blob])
  })

  // Conserva el borde difuminado de las letras propias, no los restos de otras líneas.
  const near = (c: number, r: number, id: number) => {
    const own = owner[r * cols + c]
    if (own !== -1) return own === id
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++)
      for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) if (owner[y * cols + x] === id) return true
    return false
  }

  const segments: Segment[] = []
  for (const [id, members] of groups) {
    const words = members.filter((blob) => blob.isText)
    // Basta una mancha del tamaño de media palabra sin leer para repetir el trozo.
    const unread = words.some((blob) => {
      const n = blob.cells.filter((c) => !covered[c]).length
      if (n >= 8 && n > blob.cells.length * 0.5) return true
      if (!clipped || n < 3) return false
      const read = blob.cells.filter((c) => covered[c]).map((c) => c % cols)
      return Math.min(...read) - blob.left >= 2 || blob.right - Math.max(...read) >= 2
    })
    if (!unread) continue
    const left = Math.min(...members.map((m) => m.left))
    const right = Math.max(...members.map((m) => m.right))
    const top = Math.min(...members.map((m) => m.top))
    const bottom = Math.max(...members.map((m) => m.bottom))
    if (bottom - top > 40) continue
    const pad = cell * 3
    const w = (right - left + 1) * cell + pad * 2
    const h = (bottom - top + 1) * cell + pad * 2
    const pixels = new Uint8Array(w * h).fill(255)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const px = left * cell - pad + x
        const py = top * cell - pad + y
        if (px < 0 || py < 0 || px >= width || py >= height) continue
        if (near(Math.floor(px / cell), Math.floor(py / cell), id)) pixels[y * w + x] = rgba[(py * width + px) * 4]
      }
    const dash = eraseLeadingDash(pixels, w, h, pad)
    segments.push({
      box: {
        x0: (left * cell) / width,
        x1: Math.min(1, ((right + 1) * cell) / width),
        y0: (top * cell) / height,
        y1: Math.min(1, ((bottom + 1) * cell) / height),
      },
      pixels,
      width: w,
      height: h,
      dash,
    })
    if (segments.length === limit) break
  }
  return segments
}

/** Zonas con letras que no están en ninguna de las líneas leídas. */
export function findGaps(rgba: Uint8ClampedArray, width: number, height: number, lines: ReadLine[]): Box[] {
  const row = rowHeight(lines)
  const words = lines.flatMap((line) => line.words)
  const read = words.map((word) => fullHeight(word, row))
  const gaps = unreadSegments(rgba, width, height, words.filter(isRead)).map((segment) => lostLetters(segment, row, height, read))
  return realGaps(gaps.filter((gap) => gap !== null), lines, row)
}

/** Altura de una fila de texto de la página, en la que caben todas sus letras. */
export const rowHeight = (lines: Line[]) => {
  const heights = lines.map((line) => line.height).sort((a, b) => a - b)
  // Con cuatro líneas sueltas (una portada) no hay una altura habitual que medir.
  return lines.length > 5 ? heights[heights.length >> 1] : 0.022
}

/**
 * El OCR a veces da cajas de palabra mucho más finas que las letras. Se estiran hasta
 * la altura de la fila para no tomar por perdido lo que sí se leyó.
 */
export const fullHeight = (box: Box, row: number): Box => {
  const middle = (box.y0 + box.y1) / 2
  return { x0: box.x0 - 0.004, x1: box.x1 + 0.004, y0: Math.min(box.y0, middle - row / 2), y1: Math.max(box.y1, middle + row / 2) }
}

/**
 * Letras de un trozo que no están dentro de ninguna caja leída, o null si no parece
 * texto. Las sombras del papel, las rayas y las fotos no se parten en piezas del
 * tamaño de una letra, y así se distinguen de una línea que de verdad falta.
 */
export function lostLetters({ box, pixels, width, height }: Segment, row: number, pageHeight: number, read: Box[]): Box | null {
  const pad = (height - (box.y1 - box.y0) * pageHeight) / 2
  const scaleX = (box.x1 - box.x0) / (width - pad * 2)
  const scaleY = (box.y1 - box.y0) / (height - pad * 2)
  const line = row * pageHeight
  const seen = new Uint8Array(width * height)
  const lost: Box[] = []
  let ink = 0
  let letterInk = 0
  for (let start = 0; start < pixels.length; start++) {
    if (seen[start] || pixels[start] >= 140) continue
    seen[start] = 1
    const cells = [start]
    let left = width
    let right = 0
    let top = height
    let bottom = 0
    for (let n = 0; n < cells.length; n++) {
      const x = cells[n] % width
      const y = Math.floor(cells[n] / width)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) {
          const i = v * width + u
          if (seen[i] || pixels[i] >= 140) continue
          seen[i] = 1
          cells.push(i)
        }
    }
    ink += cells.length
    const w = right - left + 1
    const h = bottom - top + 1
    if (h < line * 0.2 || h > line * 1.3 || w < line * 0.06 || w > line * 2.5 || cells.length > w * h * 0.85) continue
    letterInk += cells.length
    const x = box.x0 + ((left + right) / 2 - pad) * scaleX
    const y = box.y0 + ((top + bottom) / 2 - pad) * scaleY
    if (read.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) continue
    lost.push({ x0: x - (w / 2) * scaleX, x1: x + (w / 2) * scaleX, y0: y - (h / 2) * scaleY, y1: y + (h / 2) * scaleY })
  }
  if (letterInk < ink * 0.5) return null
  // Tres letras seguidas ya son texto; las que quedan sueltas son bordes de palabras leídas.
  lost.sort((a, b) => a.x0 - b.x0)
  let run: Box[] = []
  let best: Box[] = []
  for (const letter of lost) {
    if (run.length && letter.x0 - Math.max(...run.map((b) => b.x1)) > line * 0.8 * scaleX) run = []
    run.push(letter)
    if (run.length > best.length) best = run
  }
  if (best.length < 3) return null
  return {
    x0: Math.min(...best.map((b) => b.x0)),
    x1: Math.max(...best.map((b) => b.x1)),
    y0: Math.min(...best.map((b) => b.y0)),
    y1: Math.max(...best.map((b) => b.y1)),
  }
}

/** De los trozos perdidos, los que de verdad pueden ser texto del libro. */
export function realGaps(gaps: Box[], lines: ReadLine[], row: number): Box[] {
  // Dentro de una foto solo se leen restos: lo que falta de verdad está junto a líneas bien leídas.
  const sure = lines.filter((line) => line.solid >= 8)
  const middle = (box: Box) => (box.y0 + box.y1) / 2
  const sorted = (values: number[]) => values.sort((a, b) => a - b)
  const left = sorted(sure.map((line) => line.x0))
  const right = sorted(sure.map((line) => line.x1))
  // Fuera de la columna asoman sombras y la página vecina.
  const column = sure.length > 5 ? { x0: left[Math.floor(left.length * 0.1)] - 0.01, x1: right[Math.floor(right.length * 0.9)] + 0.01 } : { x0: 0, x1: 1 }
  const within = gaps.filter((gap) => {
    const x = (gap.x0 + gap.x1) / 2
    return x > column.x0 && x < column.x1 && (!sure.length || sure.some((line) => Math.abs(middle(line) - middle(gap)) < row * 2.5))
  })
  // Una pieza más alta que una fila es un dibujo o una foto, y lo que la rodea también.
  return within.some((gap) => gap.y1 - gap.y0 > row * 1.7) ? [] : within
}

export interface ReadWord extends Box {
  text: string
  confidence: number
}

/** Una línea leída por el OCR, con sus palabras. */
export interface ReadLine extends Line {
  confidence: number
  /** Letras en palabras reconocidas con seguridad. */
  solid: number
  words: ReadWord[]
}

/** Se da por leída: basta una confianza media. */
export const isRead = (word: ReadWord) => word.confidence >= 40

export const isSolid = (word: ReadWord) => word.confidence >= 60 && /[\p{L}\p{N}]/u.test(word.text)

/** Monta una línea a partir de sus palabras. */
export function lineFrom(words: ReadWord[], height: number): ReadLine {
  const letters = words.reduce((sum, word) => sum + word.text.length, 0)
  return {
    text: words.map((word) => word.text).join(' '),
    x0: Math.min(...words.map((w) => w.x0)),
    x1: Math.max(...words.map((w) => w.x1)),
    y0: Math.min(...words.map((w) => w.y0)),
    y1: Math.max(...words.map((w) => w.y1)),
    height,
    confidence: letters ? words.reduce((sum, w) => sum + w.confidence * w.text.length, 0) / letters : 0,
    solid: words.filter(isSolid).reduce((sum, word) => sum + word.text.length, 0),
    words,
  }
}

const solidOf = (lines: ReadLine[]) => lines.reduce((sum, line) => sum + line.solid, 0)

function sameRow(a: Line, b: Line) {
  const distance = Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2)
  const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  return distance < Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.6 && overlap > Math.min(a.x1 - a.x0, b.x1 - b.x0) * 0.2
}

/** Coloca una línea antes de la que tiene debajo o a su derecha. */
function insertInOrder(lines: ReadLine[], line: ReadLine) {
  const middle = (line.y0 + line.y1) / 2
  const next = lines.findIndex((other) =>
    other.x0 >= line.x1 - 0.005
      ? middle > other.y0 - other.height * 0.3 && middle < other.y1 + other.height * 0.3
      : (other.y0 + other.y1) / 2 > middle && Math.min(other.x1, line.x1) > Math.max(other.x0, line.x0),
  )
  lines.splice(next < 0 ? lines.length : next, 0, line)
}

const inside = (word: Box, box: Box) => {
  const x = (word.x0 + word.x1) / 2
  const y = (word.y0 + word.y1) / 2
  return x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1
}

/** Cambia lo que se había leído dentro de `box` por su relectura, si esta es mejor. */
export function patchLines(lines: ReadLine[], box: Box, reread: ReadWord[]): ReadLine[] {
  if (!reread.length) return lines
  const fresh = lineFrom(reread, 0)
  const replaced = lines.flatMap((line) => line.words.filter((word) => inside(word, box)))
  const before = replaced.filter(isSolid).reduce((sum, word) => sum + word.text.length, 0)
  if (fresh.confidence < 60 || fresh.solid < 2 || fresh.solid <= before) return lines
  const heights = lines.map((line) => line.height).sort((a, b) => a - b)
  const usual = heights[heights.length >> 1] ?? box.y1 - box.y0
  const result: ReadLine[] = []
  for (const line of lines) {
    const kept = line.words.filter((word) => !replaced.includes(word))
    if (kept.length === line.words.length) result.push(line)
    else if (kept.some(isSolid)) result.push(lineFrom(kept, line.height))
  }
  // El recorte mide la caja, no la fila tipográfica: se usa la altura habitual salvo en títulos.
  const tall = box.y1 - box.y0 > usual * 2 ? box.y1 - box.y0 : usual
  insertInOrder(result, { ...fresh, ...box, height: tall })
  return result
}

/** Quita una línea leída dos veces: la que ocupa el mismo sitio con menos texto. */
export function dropRepeats(lines: ReadLine[]): ReadLine[] {
  const letters = (line: ReadLine) => line.text.toLowerCase().replace(/[^\p{L}]/gu, '')
  return lines.filter((line, i) => {
    const mine = letters(line)
    return !lines.some((other, j) => {
      if (i === j) return false
      const overlap = Math.min(line.x1, other.x1) - Math.max(line.x0, other.x0)
      const near = Math.abs(line.y0 + line.y1 - other.y0 - other.y1) / 2 < 2.2 * Math.max(line.height, other.height)
      const theirs = letters(other)
      if (!near || overlap < (line.x1 - line.x0) * 0.4 || mine.length < 6 || !theirs.includes(mine)) return false
      return theirs.length > mine.length || line.confidence < other.confidence || (line.confidence === other.confidence && i > j)
    })
  })
}

/** Quita los restos ilegibles («CT J e», «er oH») pegados a los extremos de una línea. */
export function trimGarbage(lines: ReadLine[]): ReadLine[] {
  return lines.flatMap((line) => {
    const junk = (word: ReadWord) =>
      word.confidence < 50 && (word.text.length <= 2 || !/\p{L}{3}/u.test(word.text)) && !/^[\d.…]+$/.test(word.text)
    let from = 0
    let to = line.words.length
    while (from < to && junk(line.words[from])) from++
    while (to > from && junk(line.words[to - 1])) to--
    if (from === 0 && to === line.words.length) return [line]
    return to > from ? [lineFrom(line.words.slice(from, to), line.height)] : []
  })
}

/**
 * Combina varias lecturas de una página: parte de la más completa, añade las líneas
 * que solo vieron las demás y cambia las que otra lectura reconoció claramente mejor.
 */
export function mergeReadings(readings: ReadLine[][]): ReadLine[] {
  const [best, ...others] = [...readings].sort((a, b) => solidOf(b) - solidOf(a))
  let result = [...(best ?? [])]
  for (const reading of others)
    for (const line of reading) {
      if (line.confidence < 60 || line.solid < 2) continue
      const rivals = result.filter((other) => sameRow(line, other))
      if (rivals.length) {
        const solid = solidOf(rivals)
        const confidence = Math.min(...rivals.map((r) => r.confidence))
        const better =
          (line.solid > solid * 1.08 && line.confidence > confidence - 3) ||
          (line.solid >= solid * 0.97 && line.confidence > confidence + 4)
        if (!better) continue
        const at = result.indexOf(rivals[0])
        result = result.filter((other) => !rivals.includes(other))
        result.splice(at, 0, line)
      } else {
        insertInOrder(result, line)
      }
    }
  return result
}
