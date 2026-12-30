// تصدير Word لأشكال التفريغ (كاروسيل، بوستات، مقال): عنوان، وبعده السطور
// كفقرات عربية من اليمين للشمال، والسطور اللي هي عنوان فرعي بتطلع عريضة.
// نفس JSZip اللي المشروع بيستخدمه أصلًا، من غير أي مكتبة جديدة.

import type { DerivedOutput } from './derive'

const esc = (value: string) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const para = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
  `<w:p><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ''}<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`

// سطر عنوان فرعي: شريحة/بوست مرقّم، أو عنوان مقال، أو سطر قصير بلا نقطة.
const isHeading = (line: string) => {
  const text = line.trim()
  if (!text) return false
  if (/^(#|\d+\s*[).-]|شريحة|بوست|عنوان)/.test(text)) return true
  return text.length <= 48 && !/[.،؛:!]$/.test(text)
}

export async function buildShapeDocx(output: DerivedOutput, shapeLabel: string, meta: { brand?: string } = {}) {
  const { default: JSZip } = await import('jszip')
  const lines = String(output.body || '').split('\n').map(line => line.trim())
  const body = [
    para(output.title || shapeLabel, { bold: true, size: 32 }),
    meta.brand ? para(meta.brand, { size: 20 }) : '',
    para(''),
    ...lines.map(line => (line === '---' ? para('') : para(line, { bold: isHeading(line) }))),
    output.cta ? para('') : '',
    output.cta ? para(output.cta, { bold: true }) : '',
  ].join('')
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/document.xml', document)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export async function downloadShapeDocx(output: DerivedOutput, shapeLabel: string, meta: { brand?: string } = {}) {
  const blob = await buildShapeDocx(output, shapeLabel, meta)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${shapeLabel} — ${(output.title || 'بدون عنوان').slice(0, 60)}.docx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
