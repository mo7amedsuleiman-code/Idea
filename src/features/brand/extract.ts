// Reading a brand document in the browser.
//
// The heavy readers (pdf.js, mammoth) are loaded only when a file of that kind
// is actually opened, so the app's first load stays as light as it was. A plain
// text file needs no library at all.

/** The kinds of file the discovery studio accepts. */
export const DOC_TYPES = '.pdf,.docx,.pptx,.txt,.md'

const MAX_CHARS = 40_000

const normalize = (raw: string) => raw.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

const decodeXml = (raw: string) => raw
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
  .replace(/&amp;/g, '&')

async function readPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  // The worker ships with the package; Vite resolves it to a real URL.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data, disableFontFace: true }).promise
  const pages: string[] = []
  for (let index = 1; index <= doc.numPages; index += 1) {
    const page = await doc.getPage(index)
    const content = await page.getTextContent()
    pages.push(content.items.map(item => ('str' in item ? item.str : '')).join(' '))
    if (pages.join(' ').length > MAX_CHARS) break
  }
  return pages.join('\n\n')
}

async function readDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value || ''
}

// عرض تقديمي: الشرائح زيب فيها XML، ونصها في وسوم <a:t>. بنقرا الشرايح بترتيب
// أرقامها (مش ترتيب الحروف، وإلا slide10 ييجي قبل slide2).
async function readPptx(file: File): Promise<string> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const slideNumber = (path: string) => Number((path.match(/slide(\d+)\.xml$/) || [])[1] || 0)
  const slides = Object.keys(zip.files)
    .filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((a, b) => slideNumber(a) - slideNumber(b))
  const parts: string[] = []
  for (const path of slides) {
    const xml = await zip.files[path].async('string')
    const lines = Array.from(xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)).map(match => decodeXml(match[1]))
    const text = normalize(lines.join(' '))
    if (text) parts.push(text)
  }
  return parts.join('\n\n')
}

/**
 * The text of a document, or a sentence saying why it could not be read.
 * Nothing is invented: a file with no readable text is a failure, not an empty
 * document that quietly becomes fields.
 */
export async function readDocument(file: File): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const name = file.name.toLowerCase()
  const ext = (name.split('.').pop() || '')
  try {
    let raw = ''
    if (name.endsWith('.pdf')) raw = await readPdf(file)
    else if (name.endsWith('.docx')) raw = await readDocx(file)
    else if (name.endsWith('.pptx')) raw = await readPptx(file)
    else if (name.endsWith('.txt') || name.endsWith('.md')) raw = await file.text()
    else if (ext === 'doc') return { ok: false, error: 'ملف وورد القديم (.doc) مش بيتقرأ هنا. افتحه في وورد واحفظه DOCX أو PDF، وارفعه تاني.' }
    else if (/^(png|jpe?g|heic|heif|webp|gif|tiff?)$/.test(ext)) return { ok: false, error: 'ده ملف صورة، والصورة مش بتتقرأ كلام. لو المستند صورة ممسوحة، ارفع نسخة PDF فيها نص أو DOCX.' }
    else return { ok: false, error: `نوع الملف (${ext ? ext.toUpperCase() : 'ده'}) مش مدعوم. المدعوم: PDF · DOCX · PPTX · TXT · MD.` }

    const text = normalize(raw)
    if (text.length < 40) return { ok: false, error: 'مفيش نص مقروء في الملف ده. لو المستند صورة ممسوحة، ارفع نسخة نصية.' }
    return { ok: true, text: text.slice(0, MAX_CHARS) }
  } catch (err) {
    return { ok: false, error: `تعذّرت قراءة الملف: ${err instanceof Error ? err.message : String(err)}` }
  }
}
