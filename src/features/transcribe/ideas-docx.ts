// كل أفكار شكل واحد في ملف Word واحد: لكل فكرة عنوانها وزاويتها، وتحتها
// القطعة اللي اتولدت منها لو موجودة — بنفس شكل جدول مشاهد الريل اللي في
// content/script-docx، عشان الملف يتسلّم لحد يشتغل عليه على طول.
//
// نفس JSZip اللي المشروع بيستخدمه أصلًا، ومفيش مكتبة جديدة.

import { parseScript } from '../content/script-docx'
import type { Idea } from './derive'

const esc = (value: string) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const para = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
  `<w:p><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ''}<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`

const cell = (text: string, opts: { bold?: boolean; width?: number } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${opts.width ?? 2000}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>${para(text, { bold: opts.bold, size: 20 })}</w:tc>`

const row = (cells: string[], header = false) =>
  `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((text, i) => cell(text, { bold: header, width: i === 0 ? 1700 : i === 1 ? 3200 : 2600 })).join('')}</w:tr>`

const shotsTable = (shots: { range: string; speech: string; screen: string; shot: string }[]) =>
  '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:bidiVisual/></w:tblPr>'
  + row(['الثواني (من–لـ)', 'الكلام بصوت العلامة ولهجتها', 'اللي على الشاشة', 'اللقطة/الحركة'], true)
  + shots.map(shot => row([shot.range, shot.speech, shot.screen, shot.shot])).join('')
  + '</w:tbl>'

const isHeading = (line: string) => {
  const text = line.trim()
  if (!text) return false
  if (/^(#|\d+\s*[).-]|شريحة|بوست|عنوان)/.test(text)) return true
  return text.length <= 48 && !/[.،؛:!]$/.test(text)
}

export type IdeaExport = { idea: Idea; body?: string; cta?: string }

export async function buildIdeasDocx(label: string, items: IdeaExport[], meta: { brand?: string } = {}) {
  const { default: JSZip } = await import('jszip')
  const blocks: string[] = [para(`أفكار ${label}`, { bold: true, size: 32 })]
  if (meta.brand) blocks.push(para(meta.brand, { size: 20 }))
  blocks.push(para(`${items.length} فكرة`, { size: 18 }), para(''))

  items.forEach((item, index) => {
    blocks.push(para(`${index + 1}. ${item.idea.title || 'بدون عنوان'}`, { bold: true, size: 26 }))
    if (item.idea.angle) blocks.push(para(`الزاوية: ${item.idea.angle}`))
    const body = String(item.body || '').trim()
    if (body) {
      const script = parseScript(body)
      if (script.shots.length) {
        if (script.duration) blocks.push(para(`المدة: ${script.duration}`, { size: 20 }))
        blocks.push(shotsTable(script.shots))
        script.tail.forEach(line => blocks.push(para(line)))
      } else {
        body.split('\n').map(line => line.trim()).forEach(line => {
          if (line === '---') blocks.push(para(''))
          else if (line) blocks.push(para(line, { bold: isHeading(line) }))
        })
      }
    }
    if (item.cta) blocks.push(para(item.cta, { bold: true }))
    blocks.push(para(''))
  })

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocks.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/document.xml', document)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export async function downloadIdeasDocx(label: string, items: IdeaExport[], meta: { brand?: string } = {}) {
  const blob = await buildIdeasDocx(label, items, meta)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `أفكار ${label} — ${items.length} فكرة.docx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
