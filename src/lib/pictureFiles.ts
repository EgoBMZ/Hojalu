import type { PictureFiles } from './export'
import { renderPicture, type Pdf } from './pdf'
import type { Picture } from './types'

/** Recorta las fotos que van en el archivo exportado, con el tamaño que tienen en el libro. */
export async function loadPictures(pdf: Pdf, pictures: Picture[]): Promise<PictureFiles> {
  const files: PictureFiles = new Map()
  for (const picture of pictures)
    try {
      const { blob } = await renderPicture(pdf, picture.page, picture)
      const { width, height } = (await pdf.getPage(picture.page)).getViewport({ scale: 1 })
      files.set(picture.name, {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        width: (picture.x1 - picture.x0) * width,
        height: (picture.y1 - picture.y0) * height,
      })
    } catch {
      // Sin esa foto, el resto del libro se exporta igual.
    }
  return files
}
