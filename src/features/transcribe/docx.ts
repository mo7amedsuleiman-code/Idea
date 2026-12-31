// تصدير Word لأشكال التفريغ: كاروسيل، بوستات، مقال، وريل.
// الكاروسيل بيطلع بصوره: صورة كل شريحة جوّه الملف نفسه (مش لينك)، فوق عنوان
// الشريحة ونصها، بعرض الصفحة ومن غير ما تتشوه. الشريحة اللي ملهاش صورة بتطلع
// نص عادي من غير مربع فاضي ولا فراغ.
//
// نفس JSZip اللي المشروع بيستخدمه أصلًا، من غير أي مكتبة جديدة.

import { parseArticle, parseCarousel, parsePosts, type DerivedOutput } from './derive'

const esc = (value: string) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const para = (text: string, opts: { bold?: boolean; size?: number } = {}) => {
  const runs = `<w:r><w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ''}<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`
  return `<w:p><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr>${runs}</w:p>`
}

// عرض المتن في الصفحة: 11906 توين ناقص هوامش 1134 من الناحيتين = 9638 توين،
// والتوين 635 EMU.
const CONTENT_EMU = 9638 * 635
const IMAGE_MAX_PX = 1000

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('الصورة مش مقروءة'))
  img.src = src
})

/** الصورة بتحويلها JPEG بمقاس مناسب للمستند: مش الأصل الكامل، ومقروءة للطباعة. */
async function packImage(dataUrl: string): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, IMAGE_MAX_PX / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('الكانفس مش متاح')
  ctx.drawImage(img, 0, 0, w, h)
  const out = canvas.toDataURL('image/jpeg', 0.72)
  const binary = atob(out.slice(out.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return { bytes, w, h }
}

const drawing = (relId: string, id: number, cx: number, cy: number) => `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:drawing>`
  + `<wp:inline distT="0" distB="120" distL="0" distR="0">`
  + `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="صورة ${id}"/>`
  + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>`
  + `<pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr>`
  + `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
  + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`
  + `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
  + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`

export type DocxMeta = { brand?: string; /** صورة لكل شريحة: مفتاحها رقم الشريحة من صفر. */ images?: Record<number, string> }

export async function buildShapeDocx(output: DerivedOutput, shapeLabel: string, meta: DocxMeta = {}) {
  const { default: JSZip } = await import('jszip')
  const images = meta.images || {}

  // ترتيب الوسائط زي ترتيب الشرائح، وكل صورة ليها علاقة خاصة بيها.
  const media: { name: string; relId: string; bytes: Uint8Array; cx: number; cy: number }[] = []
  const wanted = Object.keys(images).map(Number).filter(n => Number.isFinite(n) && images[n]).sort((a, b) => a - b)
  for (const slide of wanted) {
    try {
      const packed = await packImage(images[slide])
      const index = media.length + 1
      const cx = CONTENT_EMU
      const cy = Math.round(CONTENT_EMU * (packed.h / packed.w))
      media.push({ name: `media/slide${index}.jpeg`, relId: `rIdImg${index}`, bytes: packed.bytes, cx, cy })
    } catch { /* صورة مش مقروءة: الشريحة بتطلع من غير صورة، ومفيش مربع فاضي */ }
  }
  const drawingFor = (slide: number) => {
    const at = wanted.indexOf(slide)
    const item = at >= 0 ? media[at] : undefined
    return item ? drawing(item.relId, at + 1, item.cx, item.cy) : ''
  }

  let body = ''
  if (output.shape === 'carousel') {
    const { slides, caption } = parseCarousel(output.body)
    body = [
      para(output.title || shapeLabel, { bold: true, size: 32 }),
      meta.brand ? para(meta.brand, { size: 20 }) : '',
      para(''),
      ...slides.flatMap(slide => [
        drawingFor(slide.index - 1),
        slide.heading ? para(`${slide.index}. ${slide.heading}`, { bold: true, size: 28 }) : '',
        slide.body ? para(slide.body) : '',
        para(''),
      ]),
      ...caption.map(line => para(line, { bold: line.startsWith('#') })),
      output.cta ? para(output.cta, { bold: true }) : '',
    ].join('')
  } else if (output.shape === 'posts') {
    const posts = parsePosts(output.body)
    body = [
      para(output.title || shapeLabel, { bold: true, size: 32 }),
      meta.brand ? para(meta.brand, { size: 20 }) : '',
      para(''),
      drawingFor(0),
      ...posts.flatMap((post, index) => [
        para(`بوست ${index + 1}`, { bold: true, size: 26 }),
        post.hook ? para(post.hook, { bold: true }) : '',
        post.body ? para(post.body) : '',
        post.cta ? para(post.cta, { bold: true }) : '',
        para(''),
      ]),
      output.cta ? para(output.cta, { bold: true }) : '',
    ].join('')
  } else {
    // مقال (والريل): عنوان، وعناوين فرعية، وفقرات. صورة المقال فوق المتن.
    const article = output.shape === 'article' ? parseArticle(output) : null
    const lines = String(output.body || '').split('\n').map(line => line.trim())
    body = [
      para(article?.title || output.title || shapeLabel, { bold: true, size: 32 }),
      meta.brand ? para(meta.brand, { size: 20 }) : '',
      para(''),
      drawingFor(0),
      ...(article
        ? article.blocks.map(block => block.heading ? para(block.heading, { bold: true, size: 28 }) : para(block.text))
        : lines.map(line => (line === '---' ? para('') : para(line, { bold: line.length <= 48 && !/[.،؛:!]$/.test(line) })))),
      output.cta ? para('') : '',
      output.cta ? para(output.cta, { bold: true }) : '',
    ].join('')
  }

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${media
    .map(item => `<Relationship Id="${item.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${item.name}"/>`)
    .join('')}</Relationships>`

  const zip = new JSZip()
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/document.xml', document)
  if (media.length) {
    zip.file('word/_rels/document.xml.rels', rels)
    media.forEach(item => zip.file(`word/${item.name}`, item.bytes))
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export async function downloadShapeDocx(output: DerivedOutput, shapeLabel: string, meta: DocxMeta = {}) {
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
