import { strToU8, zipSync } from 'fflate'
import { toPlainText } from './clean'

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

/** Un .docx mínimo: párrafos y títulos, sin más dependencias que el compresor. */
export function toDocx(markdown: string) {
  const body = markdown
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => {
      const heading = p.startsWith('#')
      const lines = toPlainText(p).split('\n').map((line) => `<w:t xml:space="preserve">${escape(line)}</w:t>`)
      return `<w:p>${heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : ''}<w:r>${lines.join('<w:br/>')}</w:r></w:p>`
    })
    .join('')
  const xml = (content: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`)
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
  const types = 'application/vnd.openxmlformats-officedocument.wordprocessingml'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  return zipSync({
    '[Content_Types].xml': xml(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${types}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${types}.styles+xml"/></Types>`,
    ),
    '_rels/.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    'word/_rels/document.xml.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ),
    'word/styles.xml': xml(
      `<w:styles ${w}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="23"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="480" w:after="200"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style></w:styles>`,
    ),
    'word/document.xml': xml(`<w:document ${w}><w:body>${body}<w:sectPr/></w:body></w:document>`),
  })
}

export function makeFile(book: string, name: string, format: ExportFormat) {
  const content = format === 'docx' ? toDocx(book).slice() : format === 'md' ? book : toPlainText(book)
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
