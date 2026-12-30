import { strFromU8, unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { toDocx } from './export'

it('crea un .docx con títulos, párrafos y caracteres especiales', () => {
  const files = unzipSync(toDocx('## Uno & dos\n\nTexto <con> “comillas”\u0002\n\nFin'))
  const xml = strFromU8(files['word/document.xml'])
  expect(xml.match(/<w:p>/g)).toHaveLength(3)
  expect(xml).toContain('Heading1')
  expect(xml).toContain('Uno &amp; dos')
  expect(xml).toContain('Texto &lt;con&gt; “comillas”</w:t>')
})
