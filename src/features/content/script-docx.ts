// سكريبت الريل كملف Word: نفس النص اللي على الشاشة، بس بجدول مشاهد حقيقي
// (صف لكل لقطة) يقدر يتفتح في Word أو يتحوّل PDF ويتوزّع على فريق التصوير.
//
// بنستخدم JSZip اللي موجود أصلًا في المشروع (بيقرا الـdocx في استيراد
// المستندات) — فمفيش مكتبة جديدة ولا مسار مستندات تاني.

type Shot = { range: string; speech: string; screen: string; shot: string }

const esc = (value: string) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const para = (text: string, opts: { bold?: boolean; size?: number } = {}) => {
  const runs = `<w:r><w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ''}<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`
  return `<w:p><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr>${runs}</w:p>`
}

const cell = (text: string, opts: { bold?: boolean; width?: number } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${opts.width ?? 2000}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>${para(text, { bold: opts.bold, size: 20 })}</w:tc>`

const row = (cells: string[], opts: { header?: boolean } = {}) =>
  `<w:tr>${opts.header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((text, i) => cell(text, { bold: opts.header, width: i === 0 ? 1700 : i === 1 ? 3200 : 2600 })).join('')}</w:tr>`

const table = (shots: Shot[]) => `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:bidiVisual/></w:tblPr>`
  + row(['الثواني (من–لـ)', 'الكلام بصوت العلامة ولهجتها', 'اللي على الشاشة', 'اللقطة/الحركة'], { header: true })
  + shots.map(shot => row([shot.range, shot.speech, shot.screen, shot.shot])).join('')
  + '</w:tbl>'

// بنقرا النص اللي رجع من المحرك: أول سطر عنوان، اللي بعده المدة، وأي سطر
// بيبدأ بـ| هو صف في جدول المشاهد. الباقي فقرات (Caption والهاشتاجات).
/** ثواني من مدى زي «0:00–0:12» أو «00:00 – 01:05» أو «1:02:03–1:02:30». */
export const rangeSeconds = (range: string): { start: number; end: number } | null => {
  const norm = String(range || '')
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[–—−]/g, '-')
  const times = [...norm.matchAll(/(\d{1,2}):(\d{2})(?::(\d{2}))?/g)]
    .map(m => (m[3] ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2])))
  let start: number
  let end: number
  if (times.length >= 2) {
    start = Math.min(times[0], times[1])
    end = Math.max(times[0], times[1])
  } else {
    // المحرك بيكتب المدى بالثواني كتير: «00-10» أو «45 - 60». ده مدى ثواني،
    // مش دقايق: ٠٠-١٠ يعني من الثانية ٠ للثانية ١٠.
    const pair = /(\d{1,4})\s*-\s*(\d{1,4})/.exec(norm)
    if (!pair) return null
    start = Math.min(Number(pair[1]), Number(pair[2]))
    end = Math.max(Number(pair[1]), Number(pair[2]))
  }
  return end > start ? { start, end } : null
}

/** المدة المحسوبة من صفوف الجدول: آخر نهاية ناقص أول بداية. صفر = المدى مش مقروء. */
export const shotsTotalSeconds = (shots: { range: string }[]): number => {
  const spans = shots.map(shot => rangeSeconds(shot.range)).filter((span): span is { start: number; end: number } => !!span)
  if (!spans.length) return 0
  const start = Math.min(...spans.map(span => span.start))
  const end = Math.max(...spans.map(span => span.end))
  return end > start ? end - start : 0
}

export const clockOf = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function parseScript(text: string): { title: string; duration: string; shots: Shot[]; tail: string[]; totalSeconds: number } {
  const lines = String(text || '').split('\n').map(line => line.trim())
  const table: string[][] = []
  const plain: string[] = []
  for (const line of lines) {
    if (!line) continue
    if (line.startsWith('|')) {
      const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(part => part.trim())
      if (cells.every(part => /^:?-{2,}:?$/.test(part))) continue
      table.push(cells)
    } else plain.push(line)
  }
  // سطر المدة: «٣١ ثانية»، أو «المدة: ٣١ ثانية» — الاتنين يتقروا. ولو النص
  // بيبدأ بالمدة (زي ما بيحصل لما العنوان يبقى فوق بره النص، في الاستوديو)،
  // بتتقري مدة مش عنوان.
  const durationLike = (line: string) => {
    const stripped = String(line || '').replace(/^المدة(?:\s*الكلية)?\s*[:：]?\s*/, '')
    return /^[0-9\u0660-\u0669]/.test(stripped) && /ثانية|ثواني|ث\b|sec/i.test(stripped)
  }
  // سطرCaption أو هاشتاج مش عنوان: لو النص بيبدأ بالمدة، اللي بعدها ممكن يبقى
  // «Caption» على طول (الجدول مش في السطور العادية)، وساعتها مفيش عنوان خالص.
  const tailLabel = (line: string) => /^(?:caption|كابشن|الكابشن|هاشتاج|الهاشتاج|hashtags?)\s*[:：]?\s*$/i.test(line) || /^#/.test(line)
  let title = ''
  let duration = ''
  if (plain.length && durationLike(plain[0])) {
    duration = plain.shift() as string
    if (plain.length && !tailLabel(plain[0])) title = plain.shift() || ''
  } else {
    title = plain.shift() || ''
    if (plain.length && durationLike(plain[0])) duration = plain.shift() as string
  }
  // صف العناوين اللي جاي من المحرك بيتشال: الجدول في الملف بيكتب عنوانه بنفسه.
  if (table.length && /الثواني|الكلام/.test(table[0].join(' '))) table.shift()
  const shots: Shot[] = table.map(cells => ({
    range: cells[0] || '',
    speech: cells[1] || '',
    screen: cells[2] || '',
    shot: cells[3] || '',
  }))
  // الرقم اللي بيتعرض هو المحسوب من اللقطات، مش جملة المحرك.
  return { title, duration, shots, tail: plain, totalSeconds: shotsTotalSeconds(shots) }
}

/** تعديل خلية واحدة في جدول المشاهد: «على الشاشة» أو «اللقطة» بس.
 *  بيرجّع النص كله زي ما هو — العنوان والمدة والـCaption والهاشتاجات في
 *  مكانهم، والصف اللي اتعدّل بس هو اللي بيتغيّر. */
export function setShotCell(text: string, shotIndex: number, column: 'screen' | 'shot', value: string): string {
  const cellIndex = column === 'screen' ? 2 : 3
  const lines = String(text || '').split('\n')
  let seen = -1
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim()
    if (!line.startsWith('|')) continue
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(part => part.trim())
    if (cells.every(part => /^:?-{2,}:?$/.test(part))) continue
    // صف العناوين بيتشال زي ما parseScript بيشيله: أول صف في الجدول وبس.
    if (seen < 0 && /الثواني|الكلام/.test(cells.join(' '))) continue
    seen += 1
    if (seen !== shotIndex) continue
    while (cells.length <= cellIndex) cells.push('')
    cells[cellIndex] = String(value || '').replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim()
    lines[i] = `| ${cells.join(' | ')} |`
    return lines.join('\n')
  }
  return String(text || '')
}

export async function buildScriptDocx(text: string, meta: { brand?: string; at?: Date } = {}): Promise<Blob> {
  const { default: JSZip } = await import('jszip')
  const { title, duration, shots, tail, totalSeconds } = parseScript(text)
  const body = [
    para(title || 'سكريبت ريل', { bold: true, size: 32 }),
    totalSeconds > 0 ? para(`المدة: ${clockOf(totalSeconds)}`, { size: 22 }) : duration ? para(`المدة: ${duration}`, { size: 22 }) : '',
    meta.brand ? para(`العلامة: ${meta.brand}`, { size: 20 }) : '',
    para(''),
    shots.length ? table(shots) : '',
    para(''),
    ...tail.map(line => para(line)),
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

export async function downloadScriptDocx(text: string, filename: string, meta: { brand?: string } = {}) {
  const blob = await buildScriptDocx(text, meta)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
