// Reading a market's glossary from a file, so a client with a hundred terms does
// not type them one by one. The file is read in the browser and nothing leaves
// it: CSV is parsed directly, and XLSX and DOCX are zip archives whose XML is
// inflated with the platform's own decompressor.
//
// One shape comes out of every format: a list of rows with a term, its local
// equivalent and an optional note. Rows that miss either required column are
// counted, not guessed at.

export interface GlossaryRow {
  term: string
  local: string
  note: string
}

export interface GlossaryRead {
  rows: GlossaryRow[]
  /** Rows found in the file that had no term or no local equivalent. */
  skipped: number
  /** The sheet or table that was read, for the note under the preview. */
  source: string
}

const TERM_HEAD = /^(المصطلح|مصطلح|term|source|word)$/i
const LOCAL_HEAD = /^(المقابل المحلي|المقابل|البديل|الترجمة|local|target|translation|equivalent)$/i
const NOTE_HEAD = /^(ملاحظة|الملاحظة|ملاحظات|note|notes|usage)$/i

const clean = (value: string) => value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()

// A header row is recognised, not assumed: the first row is a header only when
// one of its cells names the term and another names the local equivalent.
const columnsOf = (row: string[]) => {
  const cells = row.map(cell => clean(cell))
  const term = cells.findIndex(cell => TERM_HEAD.test(cell))
  const local = cells.findIndex(cell => LOCAL_HEAD.test(cell))
  if (term === -1 || local === -1) return null
  const note = cells.findIndex(cell => NOTE_HEAD.test(cell))
  return { term, local, note }
}

const rowsFromTable = (table: string[][]): GlossaryRead => {
  const cleaned = table.map(row => row.map(cell => clean(cell ?? '')))
  const firstFilled = cleaned.findIndex(row => row.some(cell => cell))
  if (firstFilled === -1) return { rows: [], skipped: 0, source: '' }
  const header = columnsOf(cleaned[firstFilled])
  const columns = header ?? { term: 0, local: 1, note: 2 }
  const body = cleaned.slice(header ? firstFilled + 1 : firstFilled)
  const rows: GlossaryRow[] = []
  let skipped = 0
  for (const row of body) {
    const term = clean(row[columns.term] ?? '')
    const local = clean(row[columns.local] ?? '')
    if (!term && !local) continue
    if (!term || !local) { skipped += 1; continue }
    rows.push({ term, local, note: columns.note >= 0 ? clean(row[columns.note] ?? '') : '' })
  }
  return { rows, skipped, source: '' }
}

// CSV. The delimiter is read from the header line so a semicolon file from a
// European Excel saves without a fight. Quoted cells may hold the delimiter, a
// newline or an escaped quote.
export const parseCsv = (text: string): string[][] => {
  const body = text.replace(/^\uFEFF/, '')
  const firstLine = body.split(/\r?\n/)[0] ?? ''
  const counts = [',', ';', '\t'].map(d => [d, firstLine.split(d).length - 1] as const)
  counts.sort((a, b) => b[1] - a[1])
  const delimiter = counts[0][1] > 0 ? counts[0][0] : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { cell += '"'; i += 1 } else quoted = false
      } else cell += ch
      continue
    }
    if (ch === '"') { quoted = true; continue }
    if (ch === delimiter) { row.push(cell); cell = ''; continue }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue }
    if (ch === '\r') continue
    cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

// --- zip -------------------------------------------------------------------
// XLSX and DOCX are zip archives. Only the stored and deflated methods exist in
// them, and the browser inflates deflate itself, so no library is needed.

const inflate = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const unzip = async (buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> => {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  const files = new Map<string, Uint8Array>()
  // End of central directory: scan back from the tail, the comment is short.
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  }
  if (eocd === -1) throw new Error('zip')
  const count = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break
    const method = view.getUint16(offset + 10, true)
    const compressed = view.getUint32(offset + 20, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength))
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const start = localOffset + 30 + localNameLength + localExtraLength
    const raw = bytes.slice(start, start + compressed)
    if (method === 0) files.set(name, raw)
    else if (method === 8) files.set(name, await inflate(raw))
    offset += 46 + nameLength + extraLength + commentLength
  }
  return files
}

const xml = (bytes?: Uint8Array) => (bytes ? new TextDecoder().decode(bytes) : '')
const doc = (text: string) => new DOMParser().parseFromString(text, 'application/xml')

const textOf = (node: Element) => clean(node.textContent ?? '')

// XLSX: shared strings hold most cells, the first worksheet holds the grid.
const readXlsx = async (buffer: ArrayBuffer): Promise<string[][]> => {
  const files = await unzip(buffer)
  const shared: string[] = []
  const sharedText = xml(files.get('xl/sharedStrings.xml'))
  if (sharedText) {
    for (const si of Array.from(doc(sharedText).getElementsByTagName('si'))) shared.push(textOf(si))
  }
  const sheetName = [...files.keys()].filter(name => /^xl\/worksheets\/.*\.xml$/.test(name)).sort()[0]
  if (!sheetName) throw new Error('sheet')
  const sheet = doc(xml(files.get(sheetName)))
  const table: string[][] = []
  for (const row of Array.from(sheet.getElementsByTagName('row'))) {
    const cells: string[] = []
    for (const cell of Array.from(row.getElementsByTagName('c'))) {
      const ref = cell.getAttribute('r') ?? ''
      const letters = ref.replace(/[0-9]/g, '')
      let index = 0
      for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64)
      index = Math.max(0, index - 1)
      const kind = cell.getAttribute('t')
      const value = cell.getElementsByTagName('v')[0]
      let text = ''
      if (kind === 's') text = shared[Number(value?.textContent ?? '')] ?? ''
      else if (kind === 'inlineStr') text = textOf(cell)
      else text = value?.textContent ?? ''
      while (cells.length < index) cells.push('')
      cells[index] = clean(text)
    }
    table.push(cells)
  }
  return table
}

// DOCX: the first table in the document body, row by row.
const readDocx = async (buffer: ArrayBuffer): Promise<string[][]> => {
  const files = await unzip(buffer)
  const body = xml(files.get('word/document.xml'))
  if (!body) throw new Error('document')
  const table = doc(body).getElementsByTagName('w:tbl')[0]
  if (!table) throw new Error('table')
  const rows: string[][] = []
  for (const tr of Array.from(table.getElementsByTagName('w:tr'))) {
    const cells: string[] = []
    for (const tc of Array.from(tr.getElementsByTagName('w:tc'))) {
      cells.push(Array.from(tc.getElementsByTagName('w:t')).map(node => node.textContent ?? '').join(''))
    }
    rows.push(cells)
  }
  return rows
}

export const readGlossaryFile = async (file: File): Promise<GlossaryRead> => {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') {
    const text = await file.text()
    const read = rowsFromTable(parseCsv(text))
    return { ...read, source: 'CSV' }
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) {
    const read = rowsFromTable(await readXlsx(await file.arrayBuffer()))
    return { ...read, source: 'XLSX' }
  }
  if (name.endsWith('.docx')) {
    const read = rowsFromTable(await readDocx(await file.arrayBuffer()))
    return { ...read, source: 'DOCX' }
  }
  throw new Error('format')
}

// The template the client fills: two named columns and one example row, written
// with a BOM so Excel opens the Arabic in the right encoding.
export const glossaryTemplateCsv = (): string => {
  const rows = [
    ['المصطلح', 'المقابل المحلي', 'ملاحظة'],
    ['إبريق', 'دلة', 'الكلمة المعتمدة في كل محتوى'],
    ['كوب', 'فنجان', 'يُستخدم «كوب» لأكواب التقطير فقط'],
  ]
  return '\uFEFF' + rows.map(row => row.map(cell => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(',')).join('\r\n')
}
