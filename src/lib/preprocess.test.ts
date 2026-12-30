import { expect, it } from 'vitest'
import { flattenIllumination } from './preprocess'

it('aplana la sombra del lomo sin perder la tinta ni inventar manchas', () => {
  const width = 600
  const height = 400
  const data = new Uint8ClampedArray(width * height * 4)
  const isInk = (x: number, y: number) => y % 20 < 4 && x % 7 < 4
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const light = 90 + 150 * Math.min(1, x / 250) // sombra fuerte a la izquierda
      data.fill(light * (isInk(x, y) ? 0.3 : 1), (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  flattenIllumination(data, width, height)
  for (let y = 0; y < height; y += 3)
    for (let x = 0; x < width; x += 3) {
      const value = data[(y * width + x) * 4]
      if (isInk(x, y)) expect(value).toBeLessThan(90)
      else expect(value).toBeGreaterThan(200)
    }
})
