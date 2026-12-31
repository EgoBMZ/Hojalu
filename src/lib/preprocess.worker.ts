import { findGaps, uncoveredInk, unreadSegments, type ReadLine } from './coverage'
import { boxInPhoto, dewarp, type RowInPhoto } from './dewarp'
import { findPictures, PICTURE_SIDE } from './pictures'
import { flattenIllumination } from './preprocess'
import type { Box } from './types'

export type FilterRequest =
  | { kind: 'load'; bitmap: ImageBitmap; straighten: boolean }
  | { kind: 'pictures'; bitmap: ImageBitmap }
  | { kind: 'image'; longSide: number }
  | { kind: 'uncovered'; boxes: Box[] }
  | { kind: 'segments'; boxes: Box[]; clipped: boolean }
  | { kind: 'gaps'; lines: ReadLine[] }
  | { kind: 'locate'; boxes: Box[] }

export interface SegmentImage {
  box: Box
  image: Blob
  width: number
  height: number
  dash: boolean
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<FilterRequest & { id: number }>) => void) | null
  postMessage(message: unknown): void
}

/** La página en curso, ya aplanada; se reutiliza para cada lectura. */
let current: ImageData | null = null
/** Curva que tenía la página antes de enderezarla. */
let curve: RowInPhoto = (_, y) => y

async function handle(request: FilterRequest) {
  if (request.kind === 'load') {
    const { width, height } = request.bitmap
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    context.drawImage(request.bitmap, 0, 0)
    request.bitmap.close()
    current = context.getImageData(0, 0, width, height)
    flattenIllumination(current.data, width, height)
    curve = request.straighten ? dewarp(current.data, width, height) : (_, y) => y
    return null
  }
  if (request.kind === 'pictures') {
    const { bitmap } = request
    const scale = Math.min(1, PICTURE_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    return findPictures(context.getImageData(0, 0, width, height).data, width, height)
  }
  if (!current) throw new Error('No hay ninguna página cargada')
  const { width, height } = current
  if (request.kind === 'uncovered') return uncoveredInk(current.data, width, height, request.boxes)
  if (request.kind === 'gaps') return findGaps(current.data, width, height, request.lines)
  if (request.kind === 'locate') return request.boxes.map((box) => boxInPhoto(box, curve, width, height))
  if (request.kind === 'segments')
    return Promise.all(
      unreadSegments(current.data, width, height, request.boxes, request.clipped).map(async (segment): Promise<SegmentImage> => {
        const canvas = new OffscreenCanvas(segment.width, segment.height)
        const context = canvas.getContext('2d')!
        const image = context.createImageData(segment.width, segment.height)
        segment.pixels.forEach((value, i) => image.data.set([value, value, value, 255], i * 4))
        context.putImageData(image, 0, 0)
        const { box, width: w, height: h, dash } = segment
        return { box, image: await canvas.convertToBlob({ type: 'image/png' }), width: w, height: h, dash }
      }),
    )

  const full = new OffscreenCanvas(width, height)
  full.getContext('2d')!.putImageData(current, 0, 0)
  const scale = Math.min(1, request.longSide / Math.max(width, height))
  if (scale === 1) return full.convertToBlob({ type: 'image/png' })
  const small = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale))
  const context = small.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(full, 0, 0, small.width, small.height)
  return small.convertToBlob({ type: 'image/png' })
}

scope.onmessage = async ({ data }) => {
  try {
    scope.postMessage({ id: data.id, value: await handle(data) })
  } catch (error) {
    scope.postMessage({ id: data.id, error: String(error) })
  }
}
