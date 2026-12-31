import { strToU8, zipSync } from 'fflate'
import { PICTURE, toPlainText } from './clean'
import { t } from './i18n'

export type ExportFormat = 'txt' | 'md' | 'docx'

const TYPES: Record<ExportFormat, string> = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

const escape = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // XML no admite caracteres de control.
    .replace(/[^\P{Cc}\t\n]/gu, '')

const pictureLabel = (page: string) => t(`Foto de la página ${page}`, `Picture on page ${page}`)

/** El libro sin formato, con una nota donde iba cada foto. */
export const plainText = (book: string) => toPlainText(book, (page) => `[${pictureLabel(page)}]`)

export interface PictureFile {
  bytes: Uint8Array
  /** Tamaño en puntos que tiene en el libro. */
  width: number
  height: number
}

export type PictureFiles = Map<string, PictureFile>

/** Ancho útil de la hoja de Word, en puntos. */
const TEXT_WIDTH = 450
const TEXT_HEIGHT = 620

function drawing({ width, height }: PictureFile, id: number) {
  const scale = Math.min(1, TEXT_WIDTH / width, TEXT_HEIGHT / height)
  const size = `cx="${Math.round(width * scale * 12700)}" cy="${Math.round(height * scale * 12700)}"`
  const a = 'http://schemas.openxmlformats.org/drawingml/2006'
  return `<w:p><w:r><w:drawing><wp:inline xmlns:wp="${a}/wordprocessingDrawing"><wp:extent ${size}/><wp:docPr id="${id}" name="Foto ${id}"/><a:graphic xmlns:a="${a}/main"><a:graphicData uri="${a}/picture"><pic:pic xmlns:pic="${a}/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="Foto ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="foto${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}

/** Un .docx mínimo: párrafos, títulos y fotos, sin más dependencias que el compresor. */
export function toDocx(markdown: string, pictures: PictureFiles = new Map()) {
  const used: [string, PictureFile][] = []
  const body = markdown
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => {
      const name = p.trim().match(PICTURE)?.[2]
      const picture = name && pictures.get(name)
      if (picture) return drawing(picture, used.push([name, picture]))
      const heading = p.startsWith('#')
      const lines = plainText(p).split('\n').map((line) => `<w:t xml:space="preserve">${escape(line)}</w:t>`)
      return `<w:p>${heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : ''}<w:r>${lines.join('<w:br/>')}</w:r></w:p>`
    })
    .join('')
  const xml = (content: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`)
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const types = 'application/vnd.openxmlformats-officedocument.wordprocessingml'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  return zipSync({
    '[Content_Types].xml': xml(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${types}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${types}.styles+xml"/></Types>`,
    ),
    '_rels/.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    'word/_rels/document.xml.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/styles" Target="styles.xml"/>${used.map(([name], i) => `<Relationship Id="foto${i + 1}" Type="${rel}/image" Target="media/${name}"/>`).join('')}</Relationships>`,
    ),
    'word/styles.xml': xml(
      `<w:styles ${w}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="23"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="480" w:after="200"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style></w:styles>`,
    ),
    ...Object.fromEntries(used.map(([name, { bytes }]) => [`word/media/${name}`, bytes])),
    'word/document.xml': xml(`<w:document ${w}><w:body>${body}<w:sectPr/></w:body></w:document>`),
  })
}

/** Markdown en un solo archivo: las fotos van al final, para que el texto se siga leyendo bien. */
export function toMarkdown(book: string, pictures: PictureFiles) {
  const data = [...pictures].filter(([name]) => book.includes(`](${name})`)).map(([name, { bytes }]) => {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return `[${name}]: data:image/jpeg;base64,${btoa(binary)}`
  })
  return [book.replace(new RegExp(PICTURE, 'gm'), (_, page: string, name: string) => `![${pictureLabel(page)}][${name}]`), ...data].join('\n\n')
}

export function makeFile(book: string, name: string, format: ExportFormat, pictures: PictureFiles) {
  const content = format === 'docx' ? toDocx(book, pictures).slice() : format === 'md' ? toMarkdown(book, pictures) : plainText(book)
  return new File([content], `${name}.${format}`, { type: TYPES[format] })
}

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** ¿Puede este navegador pasar un archivo a otra app (Notas, WhatsApp, Drive…)? */
export function canShareFiles() {
  try {
    return !!navigator.canShare?.({ files: [new File(['a'], 'a.txt', { type: 'text/plain' })] })
  } catch {
    return false
  }
}
