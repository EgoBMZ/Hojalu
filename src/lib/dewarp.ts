import type { Box } from './types'

/**
 * Endereza las líneas de una página fotografiada. Junto al lomo el papel se curva y
 * las líneas se doblan hasta la altura de la siguiente, lo que confunde al OCR.
 *
 * Parte del centro de la página y avanza hacia los lados por franjas verticales: en
 * cada paso busca cuánto suben o bajan las líneas comparando la tinta de una franja
 * con la siguiente. Eso da, para cada fila recta, la curva que sigue en la foto.
 */
export function traceCurves(gray: Uint8Array, width: number, height: number) {
  // Se trabaja en pequeño: basta para seguir las líneas y es mucho más rápido.
  const scale = Math.max(1, Math.max(width, height) / 1000)
  const w = Math.floor(width / scale)
  const h = Math.floor(height / scale)
  const strip = 16
  const strips = Math.floor(w / strip)
  const profiles: Float32Array[] = []
  for (let s = 0; s < strips; s++) {
    const raw = new Float32Array(h)
    for (let y = 0; y < h; y++) {
      let sum = 0
      // Franjas solapadas al doble de ancho, para que siempre contengan varias letras.
      for (let x = Math.max(0, (s - 0.5) * strip); x < Math.min(w, (s + 1.5) * strip); x += 2)
        sum += 255 - gray[Math.floor(y * scale) * width + Math.floor(x * scale)]
      raw[y] = sum / (strip * 255)
    }
    const smooth = new Float32Array(h)
    for (let y = 0; y < h; y++) {
      let sum = 0
      for (let k = -2; k <= 2; k++) sum += (raw[y + k] ?? 0) * (3 - Math.abs(k))
      smooth[y] = sum / 9
    }
    profiles.push(smooth)
  }

  const step = 12
  const nodes = Math.floor(h / step) + 1
  const half = 42 // ventana de unas tres líneas
  const reach = 9
  const at = (p: Float32Array, y: number) => {
    const i = Math.floor(y)
    if (i < 0 || i + 1 >= h) return 0
    return p[i] + (p[i + 1] - p[i]) * (y - i)
  }
  const middle = strips >> 1
  const curves = Array.from({ length: strips }, () => new Float32Array(nodes))
  for (let n = 0; n < nodes; n++) curves[middle][n] = n * step

  for (const direction of [-1, 1]) {
    let slopes = new Float32Array(nodes)
    for (let s = middle + direction; s >= 0 && s < strips; s += direction) {
      const from = profiles[s - direction]
      const to = profiles[s]
      const base = curves[s - direction]
      const found = new Float32Array(nodes)
      const weight = new Float32Array(nodes)
      for (let n = 0; n < nodes; n++) {
        const scores: number[] = []
        let energy = 0
        for (let d = -reach; d <= reach; d++) {
          let ab = 0
          let aa = 0
          let bb = 0
          for (let k = -half; k <= half; k += 2) {
            const g = 1 - Math.abs(k) / (half + 1)
            const a = at(from, base[n] + k)
            const b = at(to, base[n] + k + d)
            ab += g * a * b
            aa += g * a * a
            bb += g * b * b
          }
          energy = Math.max(energy, Math.min(aa, bb))
          // La pendiente cambia poco a poco: se penaliza alejarse de la anterior.
          scores.push(ab / (Math.sqrt(aa * bb) + 1e-6) - 0.004 * (d - slopes[n]) ** 2)
        }
        let best = 0
        scores.forEach((score, i) => {
          if (score > scores[best]) best = i
        })
        let offset = 0
        if (best > 0 && best < scores.length - 1) {
          const [l, c, r] = [scores[best - 1], scores[best], scores[best + 1]]
          const curve = l - 2 * c + r
          if (curve < 0) offset = (l - r) / (2 * curve)
        }
        found[n] = best - reach + Math.max(-0.5, Math.min(0.5, offset))
        weight[n] = energy > 0.05 ? Math.max(0, scores[best]) * Math.min(1, energy) : 0
      }
      // Suaviza entre filas vecinas y rellena las zonas sin texto con lo que hay cerca.
      const next = new Float32Array(nodes)
      for (let n = 0; n < nodes; n++) {
        let sum = slopes[n] * 0.02
        let total = 0.02
        for (let k = -6; k <= 6; k++) {
          const m = n + k
          if (m < 0 || m >= nodes) continue
          const g = weight[m] * Math.exp(-(k * k) / 8)
          sum += found[m] * g
          total += g
        }
        next[n] = sum / total
      }
      slopes = next
      for (let n = 0; n < nodes; n++) curves[s][n] = base[n] + next[n]
      // Dos filas nunca se cruzan.
      for (let n = 1; n < nodes; n++) curves[s][n] = Math.max(curves[s][n], curves[s][n - 1] + step * 0.4)
    }
  }

  /** Fila de la foto (en píxeles) que corresponde a la fila recta `y` en la columna `x`. */
  return (x: number, y: number) => {
    const fs = Math.max(0, Math.min(strips - 1, x / scale / strip - 0.5))
    const fn = Math.max(0, Math.min(nodes - 1, y / scale / step))
    const s = Math.min(strips - 2, Math.floor(fs))
    const n = Math.min(nodes - 2, Math.floor(fn))
    const ws = fs - s
    const wn = fn - n
    const left = curves[s][n] * (1 - wn) + curves[s][n + 1] * wn
    const right = curves[s + 1][n] * (1 - wn) + curves[s + 1][n + 1] * wn
    return (left * (1 - ws) + right * ws + Math.max(0, y / scale - (nodes - 1) * step)) * scale
  }
}

/** Dada una columna y una fila de la página recta, la fila que le corresponde en la foto. */
export type RowInPhoto = (x: number, y: number) => number

/** Sitio que ocupa en la foto original una zona de la página enderezada. */
export function boxInPhoto(box: Box, row: RowInPhoto, width: number, height: number): Box {
  const at = (x: number, y: number) => row(x * width, y * height) / height
  return {
    ...box,
    y0: Math.max(0, Math.min(at(box.x0, box.y0), at(box.x1, box.y0))),
    y1: Math.min(1, Math.max(at(box.x0, box.y1), at(box.x1, box.y1))),
  }
}

/** Endereza una imagen ya aplanada en grises (RGBA con r = g = b) y devuelve la curva que tenía. */
export function dewarp(rgba: Uint8ClampedArray, width: number, height: number): RowInPhoto {
  if (width < 200 || height < 200) return (_, y) => y
  const gray = new Uint8Array(width * height)
  for (let i = 0; i < gray.length; i++) gray[i] = rgba[i * 4]
  const source = traceCurves(gray, width, height)
  const block = 8
  for (let x0 = 0; x0 < width; x0 += block)
    for (let y0 = 0; y0 < height; y0 += block) {
      // La curva es suave: se calcula en las esquinas de cada bloque y se interpola.
      const a = source(x0, y0)
      const b = source(x0 + block, y0)
      const c = source(x0, y0 + block)
      const d = source(x0 + block, y0 + block)
      for (let y = y0; y < Math.min(height, y0 + block); y++)
        for (let x = x0; x < Math.min(width, x0 + block); x++) {
          const u = (x - x0) / block
          const v = (y - y0) / block
          const sy = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
          const top = Math.floor(sy)
          let value = 255
          if (top >= 0 && top + 1 < height) {
            const p = gray[top * width + x]
            value = p + (gray[(top + 1) * width + x] - p) * (sy - top)
          }
          const i = (y * width + x) * 4
          rgba[i] = rgba[i + 1] = rgba[i + 2] = value
        }
    }
  return source
}
