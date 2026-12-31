import type { Box } from './types'

/** Lado mayor de la imagen en la que se buscan las fotos: basta para ver sus bordes. */
export const PICTURE_SIDE = 1000

interface Area {
  left: number
  right: number
  top: number
  bottom: number
  cells: number[]
}

type Side = 'left' | 'right' | 'top' | 'bottom'

/**
 * Busca las fotos e ilustraciones de una página. Las letras forman manchas pequeñas y
 * separadas; una foto es una mancha grande en las dos direcciones. Las sombras del
 * papel también son grandes, pero van pegadas al borde o dejan casi todo el hueco vacío.
 */
export function findPictures(rgba: Uint8ClampedArray, width: number, height: number): Box[] {
  const cell = Math.max(1, Math.round(Math.max(width, height) / 500))
  const cols = Math.floor(width / cell)
  const rows = Math.floor(height / cell)
  const ink = new Uint8Array(cols * rows)
  const light = new Uint8Array(cols * rows)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let dark = 0
      let sum = 0
      for (let y = r * cell; y < (r + 1) * cell; y++)
        for (let x = c * cell; x < (c + 1) * cell; x++) {
          const i = (y * width + x) * 4
          const high = Math.max(rgba[i], rgba[i + 1], rgba[i + 2])
          const low = Math.min(rgba[i], rgba[i + 1], rgba[i + 2])
          // Oscuro, o de un color vivo que no puede ser papel.
          if ((high + low) / 2 < 120 || high - low > 90) dark++
          sum += low
        }
      if (dark * 2 >= cell * cell) ink[r * cols + c] = 1
      light[r * cols + c] = sum / (cell * cell)
    }

  let found: Area[] = []
  const seen = new Uint8Array(cols * rows)
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start] || seen[start]) continue
    seen[start] = 1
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
        for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) {
          const i = y * cols + x
          if (!ink[i] || seen[i]) continue
          seen[i] = 1
          cells.push(i)
        }
    }
    const w = right - left + 1
    const h = bottom - top + 1
    if (w < cols * 0.1 || h < rows * 0.06) continue
    found.push({ left, right, top, bottom, cells })
  }

  // Una foto con zonas blancas puede quedar en varios trozos que se pisan.
  for (let i = 0; i < found.length; i++)
    for (let j = found.length - 1; j > i; j--) {
      const [a, b] = [found[i], found[j]]
      if (a.left > b.right || b.left > a.right || a.top > b.bottom || b.top > a.bottom) continue
      found[i] = {
        left: Math.min(a.left, b.left),
        right: Math.max(a.right, b.right),
        top: Math.min(a.top, b.top),
        bottom: Math.max(a.bottom, b.bottom),
        cells: a.cells.concat(b.cells),
      }
      found.splice(j, 1)
      j = found.length
    }

  found = found.filter((area) => {
    const w = area.right - area.left + 1
    const h = area.bottom - area.top + 1
    if (area.cells.length > w * h * 0.45) return true
    // Un dibujo de líneas toca casi todas las partes de su hueco; una sombra, solo un lado.
    const parts = new Set(
      area.cells.map((i) => Math.floor(((Math.floor(i / cols) - area.top) * 10) / h) * 10 + Math.floor((((i % cols) - area.left) * 10) / w)),
    )
    const atEdge = area.left < 3 || area.top < 3 || area.right > cols - 4 || area.bottom > rows - 4
    return parts.size >= 45 && !atEdge
  })

  /** Parte de una fila o columna que cumple una condición. */
  const share = (area: Area, side: Side, at: number, test: (i: number) => boolean) => {
    const across = side === 'left' || side === 'right'
    const [from, to] = across ? [area.top, area.bottom] : [area.left, area.right]
    let count = 0
    for (let k = from; k <= to; k++) if (test(across ? k * cols + at : at * cols + k)) count++
    return count / (to - from + 1)
  }
  const paper = [...light].sort((a, b) => a - b)[Math.floor(light.length * 0.8)] * 0.88
  return found.map((area) => {
    const box = { ...area }
    const solid = area.cells.length > (area.right - area.left + 1) * (area.bottom - area.top + 1) * 0.45
    for (const side of ['left', 'top', 'right', 'bottom'] as const) {
      const out = side === 'left' || side === 'top' ? -1 : 1
      const end = out < 0 ? 0 : (side === 'right' ? cols : rows) - 1
      // Una raya o un título que la tocan no son parte de una foto maciza.
      if (solid) while (box.right - box.left > cols * 0.1 && box.bottom - box.top > rows * 0.06 && share(box, side, box[side], (i) => ink[i] === 1) < 0.25) box[side] -= out
      // El borde claro de una foto (un cielo) sigue siendo foto: se crece hasta llegar al papel.
      while (box[side] !== end && share(box, side, box[side] + out, (i) => light[i] < paper) > 0.5) box[side] += out
    }
    // Un pelo de margen, para no cortar nunca el borde.
    return {
      x0: Math.max(0, (box.left - 2) / cols),
      x1: Math.min(1, (box.right + 2) / cols),
      y0: Math.max(0, (box.top - 2) / rows),
      y1: Math.min(1, (box.bottom + 2) / rows),
    }
  })
}
