// La variante «legacy» incluye lo que les falta a los navegadores de móviles menos recientes.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Box, Line } from './types'
import { vendorUrl } from './vendor'
import { t } from './i18n'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type Pdf = PDFDocumentProxy

/** Lado mayor de la imagen para OCR: ~300 ppp en una página de libro. */
const OCR_LONG_SIDE = 3000

export async function openPdf(file: Blob): Promise<Pdf> {
  const base = vendorUrl('pdfjs/')
  return pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: `${base}cmaps/`,
    standardFontDataUrl: `${base}standard_fonts/`,
    wasmUrl: `${base}wasm/`,
    iccUrl: `${base}iccs/`,
  }).promise
}

export const closePdf = (pdf: Pdf) => pdf.loadingTask.destroy()

/** Lee la capa de texto y agrupa sus fragmentos en líneas con posición. */
export async function readNativeLines(pdf: Pdf, pageNumber: number): Promise<Line[]> {
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const lines: Line[] = []
  let current: { text: string; x0: number; x1: number; baseline: number; size: number } | null = null
  const flush = () => {
    if (current?.text.trim())
      lines.push({
        text: current.text.trim(),
        x0: current.x0 / viewport.width,
        x1: current.x1 / viewport.width,
        y0: (current.baseline - current.size * 0.8) / viewport.height,
        y1: (current.baseline + current.size * 0.2) / viewport.height,
        height: current.size / viewport.height,
      })
    current = null
  }
  for (const item of items) {
    if (!('str' in item)) continue
    if (item.str.trim()) {
      const matrix = pdfjs.Util.transform(viewport.transform, item.transform)
      const size = Math.hypot(matrix[2], matrix[3]) || item.height || 1
      const x = matrix[4]
      const baseline = matrix[5]
      if (
        current &&
        (Math.abs(baseline - current.baseline) > Math.max(size, current.size) * 0.5 || x < current.x0 - size)
      )
        flush()
      if (!current) current = { text: item.str, x0: x, x1: x + item.width, baseline, size }
      else {
        const spaced = /\s$/.test(current.text) || /^\s/.test(item.str)
        const gap = x - current.x1 > size * 0.15
        current.text += (gap && !spaced ? ' ' : '') + item.str
        current.x1 = Math.max(current.x1, x + item.width)
        current.size = Math.max(current.size, size)
      }
    } else if (current && item.str && !/\s$/.test(current.text)) current.text += ' '
    if (item.hasEOL) flush()
  }
  flush()
  page.cleanup()
  return lines
}

/**
 * ¿La página es una foto o un escaneo, es decir, una imagen que la ocupa casi entera?
 * Si lo es, `longSide` es el lado mayor de la página a la resolución real de la foto.
 */
export async function inspectScan(pdf: Pdf, pageNumber: number) {
  const page = await pdf.getPage(pageNumber)
  const { width, height } = page.getViewport({ scale: 1 })
  const { fnArray, argsArray } = await page.getOperatorList({ intent: 'print' })
  const { OPS, Util } = pdfjs
  const images = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject])
  let matrix = [1, 0, 0, 1, 0, 0]
  const stack: number[][] = []
  let area = 0
  let density = 0
  fnArray.forEach((fn, i) => {
    const args = argsArray[i]
    if (fn === OPS.save) stack.push(matrix)
    else if (fn === OPS.restore) matrix = stack.pop() ?? matrix
    else if (fn === OPS.transform) matrix = Util.transform(matrix, args)
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(matrix)
      if (args?.[0]) matrix = Util.transform(matrix, args[0])
    } else if (fn === OPS.paintFormXObjectEnd) matrix = stack.pop() ?? matrix
    // Una imagen ocupa el cuadrado unidad; algunos escáneres la parten en tiras, que se suman.
    else if (images.has(fn)) {
      area += Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2])
      const pixels = Number(args?.[1] ?? args?.[0]?.width)
      if (pixels) density = Math.max(density, pixels / Math.hypot(matrix[0], matrix[1]))
    }
  })
  page.cleanup()
  return { scan: area > width * height * 0.5, longSide: density * Math.max(width, height) }
}

async function render(pdf: Pdf, pageNumber: number, longSide: number) {
  const page = await pdf.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: longSide / Math.max(base.width, base.height) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  // Con 'print' PDF.js no espera a requestAnimationFrame, que el navegador congela
  // en pestañas en segundo plano: el proceso sigue aunque el usuario cambie de pestaña.
  await page.render({ canvas, viewport, intent: 'print' }).promise
  page.cleanup()
  return canvas
}

/** Libera la memoria del canvas sin esperar al recolector de basura. */
function release(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 0
}

/**
 * Dibuja la página con el lado mayor pedido. PDF.js amplía las fotos pequeñas sin
 * suavizar y deja las letras a escalones; por eso se dibujan a su resolución real y
 * se amplían después.
 */
async function renderSmooth(pdf: Pdf, pageNumber: number, longSide: number) {
  const { scan, longSide: real } = await inspectScan(pdf, pageNumber)
  const canvas = await render(pdf, pageNumber, scan && real > 300 ? Math.min(longSide, Math.round(real)) : longSide)
  const scale = longSide / Math.max(canvas.width, canvas.height)
  const bitmap = await createImageBitmap(canvas, {
    resizeWidth: Math.round(canvas.width * scale),
    resizeHeight: Math.round(canvas.height * scale),
    resizeQuality: 'high',
  })
  release(canvas)
  return bitmap
}

export const renderForOcr = (pdf: Pdf, pageNumber: number, longSide = OCR_LONG_SIDE) =>
  renderSmooth(pdf, pageNumber, longSide)

export async function renderPreview(pdf: Pdf, pageNumber: number) {
  const bitmap = await renderSmooth(pdf, pageNumber, 1500)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  release(canvas)
  if (!blob) throw new Error(t('No se pudo dibujar la página', 'The page could not be drawn'))
  return blob
}

/** Recorta una foto de la página con la resolución que trae el libro, sin ampliarla. */
export async function renderPicture(pdf: Pdf, pageNumber: number, box: Box) {
  const { scan, longSide } = await inspectScan(pdf, pageNumber)
  const canvas = await render(pdf, pageNumber, scan && longSide > 300 ? Math.min(OCR_LONG_SIDE, Math.round(longSide)) : 2000)
  const x = Math.floor(box.x0 * canvas.width)
  const y = Math.floor(box.y0 * canvas.height)
  const width = Math.ceil(box.x1 * canvas.width) - x
  const height = Math.ceil(box.y1 * canvas.height) - y
  const cut = document.createElement('canvas')
  cut.width = width
  cut.height = height
  cut.getContext('2d')!.drawImage(canvas, x, y, width, height, 0, 0, width, height)
  release(canvas)
  const blob = await new Promise<Blob | null>((resolve) => cut.toBlob(resolve, 'image/jpeg', 0.93))
  release(cut)
  if (!blob) throw new Error(t('No se pudo recortar la foto', 'The picture could not be extracted'))
  return { blob, width, height }
}
