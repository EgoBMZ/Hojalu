/**
 * Aplana la iluminación de una foto de página: estima el color del papel por bloques
 * y divide cada píxel por ese fondo. La sombra del lomo pasa a blanco y la tinta
 * conserva sus grises, que el modelo LSTM aprovecha mejor que un blanco/negro puro.
 */
export function flattenIllumination(rgba: Uint8ClampedArray, width: number, height: number) {
  const gray = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4)
    gray[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8

  // Bloques mayores que una letra, para que siempre contengan algo de papel.
  const size = Math.max(16, Math.round(Math.max(width, height) / 60))
  const cols = Math.ceil(width / size)
  const rows = Math.ceil(height / size)
  let paper = new Float32Array(cols * rows)
  const histogram = new Uint32Array(256)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      histogram.fill(0)
      let count = 0
      for (let y = r * size; y < Math.min(height, (r + 1) * size); y += 2)
        for (let x = c * size; x < Math.min(width, (c + 1) * size); x += 2) {
          histogram[gray[y * width + x]]++
          count++
        }
      let level = 255
      for (let above = histogram[255]; above < count * 0.15 && level > 0; ) above += histogram[--level]
      paper[r * cols + c] = level
    }

  // Mediana 3×3: descarta bloques sueltos dominados por tinta.
  paper = paper.map((_, i) => {
    const r = Math.floor(i / cols)
    const c = i % cols
    const near: number[] = []
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++)
      for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) near.push(paper[y * cols + x])
    return near.sort((a, b) => a - b)[near.length >> 1]
  })

  // Lo que es mucho más oscuro que el papel es borde del escáner: se pinta de blanco.
  const typical = [...paper].sort((a, b) => a - b)[Math.floor(paper.length * 0.6)]
  const border = Math.min(70, typical * 0.3)

  for (let y = 0; y < height; y++) {
    const fy = Math.min(rows - 1, Math.max(0, (y + 0.5) / size - 0.5))
    const r0 = Math.floor(fy)
    const r1 = Math.min(rows - 1, r0 + 1)
    const wy = fy - r0
    for (let x = 0; x < width; x++) {
      const fx = Math.min(cols - 1, Math.max(0, (x + 0.5) / size - 0.5))
      const c0 = Math.floor(fx)
      const c1 = Math.min(cols - 1, c0 + 1)
      const wx = fx - c0
      const top = paper[r0 * cols + c0] * (1 - wx) + paper[r0 * cols + c1] * wx
      const bottom = paper[r1 * cols + c0] * (1 - wx) + paper[r1 * cols + c1] * wx
      const background = top * (1 - wy) + bottom * wy
      const i = y * width + x
      let value = 255
      if (background > border) {
        // Contraste suave: endurecerlo más deforma las letras finas y empeora el OCR.
        value = Math.min(255, (gray[i] / background / 0.95) * 255)
      }
      const p = i * 4
      rgba[p] = rgba[p + 1] = rgba[p + 2] = value
      rgba[p + 3] = 255
    }
  }
}
