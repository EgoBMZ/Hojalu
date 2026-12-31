import type { Box, Line, Picture } from './types'

const LETTER = /\p{L}/u
const LOWER_START = /^["'“‘«(]?\p{Ll}/u
const SENTENCE_END = /[.!?:…]["'”’»)\]]*\d*$/
const HYPHEN_END = /(\p{L}+)[-¬\u00AD\u2010]$/u

export const HEADING_PREFIX = '## '

// ---------------------------------------------------------------- utilidades

const median = (values: number[]) => quantile(values, 0.5)

function quantile(values: number[], q: number) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor((sorted.length - 1) * q)]
}

const lettersOnly = (text: string) => text.toLowerCase().replace(/[^\p{L}]/gu, '')

function levenshtein(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length]
}

function similar(a: string, b: string, tolerance = 0.2) {
  if (a === b) return true
  const max = Math.max(a.length, b.length)
  if (Math.abs(a.length - b.length) > max * tolerance) return false
  return levenshtein(a, b) <= max * tolerance
}

// ------------------------------------------------------- 1. marcas de agua

const WATERMARK = /(?:escaneado|digitalizado|scanned|created)\s*(?:by|with|using|con|por)\s*cam\s*scan+er/gi
const WATERMARK_KEYS = ['scannedbycamscanner', 'scannedwithcamscanner', 'escaneadoconcamscanner', 'camscanner']

/** Separa las ligaduras tipográficas: «ﬁnding» → «finding». */
const splitLigatures = (text: string) => text.replace(/[\uFB00-\uFB06]/g, (c) => c.normalize('NFKC'))

/** Quita la marca de agua, incluso si el OCR la leyó con algunas letras mal. */
export function stripWatermark(text: string) {
  const rest = text.replace(WATERMARK, '').trim()
  const key = lettersOnly(rest)
  if (key.length >= 8 && WATERMARK_KEYS.some((mark) => similar(key, mark, 0.25))) return ''
  return rest
}

export function stripWatermarks(lines: Line[]) {
  return lines.map((line) => ({ ...line, text: stripWatermark(splitLigatures(line.text)) })).filter((line) => line.text)
}

/** Regla de la detección híbrida: ¿hay suficiente texto real para no hacer OCR? */
export function hasUsableText(lines: Line[], minChars = 50) {
  const text = stripWatermarks(lines).map((line) => line.text).join('')
  const alnum = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0
  // Una capa con la codificación rota contiene sobre todo símbolos sin sentido.
  const visible = text.replace(/\s/g, '').length
  // Caracteres de control o privados: ligaduras y letras que el PDF no sabe traducir.
  const broken = text.match(/[\p{Cc}\p{Co}\uFFFD]/gu)?.length ?? 0
  return alnum > minChars && alnum / visible > 0.6 && broken < visible * 0.003
}

// ------------------------------------------------ 2. encabezados y folios

/** Número de página suelto, tolerando confusiones típicas del OCR (l, O, |). */
function isFolio(text: string) {
  const core = text.replace(/[\s.,·•\-–—_~*'"[\]()|]/g, '')
  // «7 4 ry»: el folio con una mota leída como letras.
  if (/^\W*\d(?:\s?\d){0,2}\s+\W*\p{L}{1,2}\W*$/u.test(text)) return true
  if (/^[\dlIOo]{1,4}$/.test(core) && /\d/.test(core)) return true
  return /^(?=[ivxl])(xl|l?x{0,3})(ix|iv|v?i{0,3})$/.test(core)
}

/** Casi todo mayúsculas: el OCR baja alguna letra («LOVE» → «LoVE»). */
function isUpper(text: string) {
  const letters = text.match(/\p{L}/gu) ?? []
  return letters.filter((c) => c === c.toUpperCase()).length >= Math.max(3, letters.length * 0.85)
}

interface Candidate {
  page: number
  index: number
  key: string
  upper: boolean
  y: number
  edge: 'top' | 'bottom'
}

/** Devuelve, por página, los índices de las líneas que son encabezado o folio. */
export function findRunningLines(pages: Map<number, Line[]>) {
  const remove = new Map<number, Set<number>>()
  const mark = (page: number, index: number) => {
    if (!remove.has(page)) remove.set(page, new Set())
    remove.get(page)!.add(index)
  }
  const clusters: Candidate[][] = []
  // Los títulos que abren capítulo se repiten después, en pequeño, como encabezado.
  const titles = [...pages.values()].flatMap((lines) => {
    const body = median(lines.map((l) => l.height))
    return lines.filter((l) => l.height > body * 1.3).map((l) => lettersOnly(l.text)).filter((key) => key.length >= 8)
  })

  for (const [page, lines] of pages) {
    if (!lines.length) continue
    const byY = lines.map((_, i) => i).sort((a, b) => lines[a].y0 - lines[b].y0)
    const bodyHeight = median(lines.map((l) => l.height))
    const bodyWidth = quantile(lines.map((l) => l.x1 - l.x0), 0.75)
    const edges = new Map<number, 'top' | 'bottom'>()
    byY.slice(-2).forEach((i) => edges.set(i, 'bottom'))
    byY.slice(0, 2).forEach((i) => edges.set(i, 'top'))

    for (const [index, edge] of edges) {
      const line = lines[index]
      const y = (line.y0 + line.y1) / 2
      if (edge === 'top' ? y > 0.25 : y < 0.75) continue
      // Un número o título grande es la apertura de un capítulo, no un encabezado.
      if (line.height > bodyHeight * 1.6) continue
      if (isFolio(line.text)) {
        mark(page, index)
        continue
      }
      const key = lettersOnly(line.text)
      if (key.length < 3 || key.length > 60) continue
      const upper = isUpper(line.text)
      if (edge === 'top' && upper && titles.some((title) => similar(title, key, 0.25) || title.startsWith(key) || title.endsWith(key))) {
        mark(page, index)
        continue
      }
      const withNumber = /^\W*\d{1,4}\b|\b\d{1,4}\W*$/.test(line.text)
      if (line.x1 - line.x0 > bodyWidth * 0.85 && !withNumber && !upper) continue
      // «COMMUNION 101»: mayúsculas junto a un folio, reconocible sin comparar páginas.
      if (withNumber && upper && key.length >= 4) {
        mark(page, index)
        continue
      }
      const candidate = { page, index, key, upper, y, edge }
      const cluster = clusters.find((c) => c[0].edge === edge && similar(c[0].key, key, 0.25))
      if (cluster) cluster.push(candidate)
      else clusters.push([candidate])
    }
  }

  for (const cluster of clusters) {
    // En rangos cortos un encabezado sale pocas veces: si va en mayúsculas bastan dos.
    const needed = cluster.every((c) => c.upper) ? 2 : 3
    if (new Set(cluster.map((c) => c.page)).size < needed) continue
    const y = median(cluster.map((c) => c.y))
    // Las fotos no están encuadradas igual: en mayúsculas se admite más margen.
    for (const c of cluster) if (Math.abs(c.y - y) < (c.upper ? 0.12 : 0.06)) mark(c.page, c.index)
  }
  return remove
}

// ------------------------------------------------- 3. palabras cortadas

export type Vocabulary = Map<string, number>

/** Cuenta las palabras del libro para decidir si un guion final es ortográfico. */
export function buildVocabulary(pages: Iterable<Line[]>): Vocabulary {
  const vocabulary: Vocabulary = new Map()
  for (const lines of pages)
    lines.forEach((line, i) => {
      // Las mitades de una palabra cortada no son palabras del libro.
      let text = line.text.toLowerCase().replace(/\p{L}+[-¬\u00AD\u2010]$/u, '')
      if (i > 0 && HYPHEN_END.test(lines[i - 1].text)) text = text.replace(/^\p{L}+/u, '')
      for (const word of text.match(/\p{L}+(?:-\p{L}+)*/gu) ?? [])
        vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1)
    })
  return vocabulary
}

/** Une dos líneas: recompone «rela-/tionships», pero respeta «self-/love». */
export function joinLines(a: string, b: string, vocabulary: Vocabulary = new Map()) {
  const tail = b.match(/^\p{L}+/u)?.[0]
  // «rela.» + «tionships», «patri» + «archal»: el guion se leyó como punto o no se leyó.
  // Solo se unen si el libro usa la palabra entera más que sus mitades.
  const broken = a.match(/(\p{L}{2,})[.,:;]?$/u)?.[1]
  if (broken && tail && tail.length > 1 && LOWER_START.test(b)) {
    const count = (word: string) => vocabulary.get(word.toLowerCase()) ?? 0
    const whole = count(broken + tail)
    const halves = count(tail) <= 3 && (count(broken) <= 3 || count(broken) < whole)
    if (whole > 0 && halves && count(tail) <= Math.max(whole, 2)) return a.replace(/[.,:;]$/, '') + b
  }
  const head = a.match(HYPHEN_END)?.[1]
  if (!head || !tail) return /[—–]$/.test(a) ? a + b : `${a} ${b}`
  const stem = a.slice(0, -1)
  const joined = vocabulary.get((head + tail).toLowerCase()) ?? 0
  const hyphenated = vocabulary.get(`${head}-${tail}`.toLowerCase()) ?? 0
  const compound = hyphenated > joined || (!joined && /^(self|ex|non|well|avant)$/i.test(head))
  const keep = compound || /^\p{Lu}/u.test(tail) !== /^\p{Lu}+$/u.test(head)
  return keep && !(joined > hyphenated) ? `${stem}-${b}` : stem + b
}

// --------------------------------------------------------- 4. párrafos

/** Una mota al final de la línea se lee como «|» suelta. */
const stripSpecks = (text: string) => text.replace(/\s+[|_~\\]+$/u, '').replace(/(\p{L}-)\s+\S$/u, '$1').trim()

/** Restos de una o dos letras en una línea propia al pie o en la cabecera («dl»). */
const isScrap = (line: Line) =>
  line.text.replace(/[^\p{L}\p{N}]/gu, '').length <= 2 && !/\d/.test(line.text) && (line.y0 > 0.8 || line.y1 < 0.1)

function isNoise(text: string) {
  const visible = text.replace(/\s/g, '')
  const alnum = visible.match(/[\p{L}\p{N}]/gu)?.length ?? 0
  return alnum === 0 ? !/^[*•·\-–—.…]+$/.test(visible) : alnum / visible.length < 0.4
}

export function reconstruct(lines: Line[], vocabulary?: Vocabulary) {
  const rows = lines
    .map((line) => ({ ...line, text: stripSpecks(line.text) }))
    .filter((line) => line.text && !isNoise(line.text) && !isScrap(line))
  if (!rows.length) return ''
  const bodyHeight = median(rows.map((l) => l.height))
  const pitch = median(rows.slice(1).map((l, i) => l.y0 - rows[i].y0).filter((d) => d > 0)) || bodyHeight * 1.5
  const bodyWidth = quantile(rows.map((l) => l.x1 - l.x0), 0.75)
  const isHeading = (l: Line) =>
    l.height > bodyHeight * 1.4 && l.text.length <= 80 && lettersOnly(l.text).length >= 3

  // Los márgenes se miden con las líneas vecinas, no con toda la página: así una
  // página torcida o curvada no parece llena de sangrías.
  const margins = rows.map((_, i) => {
    const near = rows.slice(Math.max(0, i - 4), i + 5)
    return { left: quantile(near.map((l) => l.x0), 0.3), right: quantile(near.map((l) => l.x1), 0.7) }
  })
  // Los alto y ancho están normalizados por separado; 1.4 aproxima una página vertical.
  const em = bodyHeight * 1.4

  const paragraphs: { text: string; heading: boolean }[] = []
  rows.forEach((line, i) => {
    const text = line.text.trim().replace(/\s+/g, ' ')
    const heading = isHeading(line)
    const prev = rows[i - 1]
    const last = paragraphs[paragraphs.length - 1]
    if (!prev || !last || heading !== last.heading) {
      paragraphs.push({ text, heading })
      return
    }
    const gap = line.y0 - prev.y0
    const cutWord = HYPHEN_END.test(prev.text.trim())
    const indented = line.x0 - margins[i].left > em * 0.8
    const sameIndent = Math.abs(line.x0 - prev.x0) < em * 0.5
    const ended = SENTENCE_END.test(prev.text.trim())
    const endedShort = ended && margins[i - 1].right - prev.x1 > bodyWidth * 0.15
    const breaks = heading
      ? gap > line.height * 3
      : !cutWord &&
        (gap > pitch * 1.6 ||
          (indented && (!sameIndent || ended)) ||
          (endedShort && !LOWER_START.test(text)))
    if (breaks) paragraphs.push({ text, heading })
    else last.text = joinLines(last.text, text, vocabulary)
  })
  return paragraphs.map((p) => (p.heading ? HEADING_PREFIX : '') + p.text).join('\n\n')
}

// ------------------------------------------ 5. confusiones típicas del OCR

const AFTER_I =
  "am|was|have|had|do|did|do not|like|love|know|knew|think|thought|will|would|can|could|should|must|may|might|want|wanted|need|feel|felt|believe|learned|see|saw|say|said|write|wrote|read|remember|grew|went|came|began|found|never|always|also|often|still|just|understand|understood"
const ONE_AS_I = new RegExp(`(^|[\\s“"'‘(—])1(?= (?:${AFTER_I})\\b)`, 'gmu')

export function fixConfusions(text: string) {
  return text
    .split('\n')
    .map((paragraph) => {
      const fixed = paragraph.replace(/(^|[\s“"'‘(—])\|(?=[\s'’])/gu, '$1I').replace(ONE_AS_I, '$1I')
      // «Texto” : comilla inglesa de apertura mal leída.
      return fixed.includes('»') || !fixed.includes('”') ? fixed : fixed.replace(/«/g, '“')
    })
    .join('\n')
}

// ------------------------------------------------------ 6. letra capital

/**
 * La capital decorada del capítulo suele leerse mal o perderse: «S EARCHING»,
 * «OMEN are», «M, mother». Se repone si así resulta una palabra del libro.
 */
export function restoreDropCap(paragraph: string, vocabulary: Vocabulary) {
  const count = (word: string) => vocabulary.get(word.toLowerCase()) ?? 0
  const split = paragraph.match(/^(\p{Lu})[\s.,’']+(\p{L}+)/u)
  if (split && count(split[1] + split[2]) > count(split[2]) && split[1] !== 'I' && split[1] !== 'A')
    return split[1] + split[2] + paragraph.slice(split[0].length)
  if (/^M[,.’'] ?(?=\p{Ll}{2})/u.test(paragraph)) return paragraph.replace(/^M[,.’'] ?/, 'My ')
  const match = paragraph.match(/^[^\p{L}]*(\p{L}+)/u)
  if (!match) return paragraph
  // «WoMEN»: versalitas leídas a medias.
  if (/^\p{Lu}\p{Ll}\p{Lu}{2,}$/u.test(match[1])) return match[1].toUpperCase() + paragraph.slice(match[0].length)
  const [lead, word] = match
  if (word.length < 2 && word !== 'y') return paragraph
  // Tras la capital, el libro sigue en versalitas: solo se tocan esas palabras.
  if (word !== 'y' && word !== word.toUpperCase()) return paragraph
  let best = ''
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
    if (count(letter + word) > count(best || word)) best = letter + word
  if (best.endsWith('y')) best = best[0] + 'y'
  return best ? best + paragraph.slice(lead.length) : paragraph
}

// ------------------------------------------------------- libro completo

export function cleanBook(raw: Map<number, Line[]>, removeRunning = true, boxes = new Map<number, Box[]>()) {
  const pages = new Map([...raw].map(([page, lines]) => [page, stripWatermarks(lines)]))
  const running = removeRunning ? findRunningLines(pages) : new Map<number, Set<number>>()
  const vocabulary = buildVocabulary(pages.values())
  const result = new Map<number, string>()
  const found = new Map<number, Picture[]>()
  for (const [page, all] of pages) {
    const { lines, pictures } = splitPictures(all.filter((_, i) => !running.get(page)?.has(i)), boxes.get(page) ?? [], vocabulary)
    const text = fixConfusions(reconstruct(lines, vocabulary))
    if (pictures.length)
      found.set(page, pictures.map((box, i) => {
        const middle = (box.y0 + box.y1) / 2
        const above = reconstruct(lines.filter((line) => (line.y0 + line.y1) / 2 < middle), vocabulary)
        return { ...box, page, name: `foto-${page}-${i + 1}.jpg`, before: above ? above.split('\n\n').length : 0 }
      }))
    const paragraphs = text.split('\n\n')
    result.set(
      page,
      paragraphs
        .map((p, i) => (paragraphs[i - 1]?.startsWith(HEADING_PREFIX) ? restoreDropCap(p, vocabulary) : p))
        .join('\n\n'),
    )
  }
  return { pages: result, vocabulary, pictures: found }
}

const inPicture = (line: Line, picture: Box) => {
  const x = (line.x0 + line.x1) / 2
  const y = (line.y0 + line.y1) / 2
  return x > picture.x0 && x < picture.x1 && y > picture.y0 && y < picture.y1
}

/**
 * Separa las fotos del texto: quita las sílabas sueltas que el OCR cree ver en ellas,
 * pero conserva un título impreso encima. Un recuadro con varias líneas de texto no es una foto.
 */
export function splitPictures(lines: Line[], boxes: Box[], vocabulary: Vocabulary) {
  const readable = (line: Line) => (line.text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).some((word) => (vocabulary.get(word) ?? 0) > 1)
  const pictures = boxes.filter((box) => lines.filter((line) => inPicture(line, box) && readable(line) && line.text.length > 25).length < 3)
  return { pictures, lines: lines.filter((line) => readable(line) || !pictures.some((box) => inPicture(line, box))) }
}

/** Marca del lugar de una foto dentro del texto del libro: `![6](foto-6-1.jpg)`. */
export const PICTURE = /^!\[(\d+)\]\((foto-\d+-\d+\.jpg)\)$/m
const pictureToken = ({ page, name }: Picture) => `![${page}](${name})`

/** Encadena las páginas y une el párrafo o la palabra que quedó partida entre dos. */
export function joinPages(pages: { page: number; text: string; pictures?: Picture[] }[], vocabulary?: Vocabulary) {
  let out = ''
  let previous = -1
  // Fotos a la espera: van detrás del párrafo que sigue en la página siguiente.
  let waiting: string[] = []
  for (const { page, text, pictures = [] } of pages) {
    const paragraphs = text.trim() ? text.trim().split('\n\n') : []
    const at = (i: number) => pictures.filter((p) => Math.min(p.before, paragraphs.length) === i).map(pictureToken)
    const leading = at(0)
    if (!paragraphs.length) {
      waiting.push(...leading)
      if (leading.length && previous === page - 1) previous = page
      continue
    }
    const next = paragraphs[0]
    const rest = paragraphs.slice(1).flatMap((paragraph, i) => [...at(i + 1), paragraph])
    const tail = out.slice(out.lastIndexOf('\n') + 1)
    const consecutive = page === previous + 1
    const continues =
      consecutive &&
      LETTER.test(tail) &&
      !tail.startsWith('#') &&
      !next.startsWith('#') &&
      (LOWER_START.test(next) || !SENTENCE_END.test(tail))
    if (continues && out) out = [out.slice(0, out.length - tail.length) + joinLines(tail, next, vocabulary), ...waiting, ...leading, ...rest].join('\n\n')
    else out = [...(out ? [out] : []), ...waiting, ...leading, next, ...rest].join('\n\n')
    waiting = at(paragraphs.length)
    previous = page
  }
  return [...(out ? [out] : []), ...waiting].join('\n\n')
}

/** `pictureNote` es lo que se escribe donde iba cada foto. */
export const toPlainText = (markdown: string, pictureNote = (page: string) => `[${page}]`) =>
  markdown.replace(/^#{1,6} /gm, '').replace(new RegExp(PICTURE, 'gm'), (_, page: string) => pictureNote(page))

export interface RawLine {
  text: string
  /** Encabezado, folio, marca de agua o mota: no pasó al texto limpio. */
  removed: boolean
  /** Termina en una palabra cortada que se unió con la línea siguiente. */
  cut: boolean
}

const compact = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Explica qué hizo la limpieza: qué líneas quitó y qué palabras recompuso. */
export function explainCleaning(lines: Line[], clean: string) {
  const kept = compact(clean)
  const joined = new Set<string>()
  const raw = lines.map((line, i): RawLine => {
    const head = line.text.match(/(\p{L}+)[-¬\u00AD\u2010.,:;]?$/u)?.[1]
    const tail = lines[i + 1]?.text.match(/^\p{L}+/u)?.[0]
    const whole = head && tail ? head + tail : ''
    const cut = whole.length > 3 && new RegExp(`(?<!\\p{L})${whole}(?!\\p{L})`, 'u').test(clean)
    if (cut) joined.add(whole)
    const key = compact(line.text)
    return { text: line.text, removed: !key || !kept.includes(key), cut }
  })
  return { raw, joined }
}
