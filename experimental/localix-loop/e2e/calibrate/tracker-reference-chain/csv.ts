// CSV as the export writes it: a field with a comma, a quote or a line break is quoted, with quotes
// doubled. The parser reads the same back and keeps, for each record, the line it starts on, so an
// error can name it (a quoted line break makes one record span several lines).

export const csvField = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)

export type Row = { line: number; fields: string[] }

export class CsvError extends Error {
  constructor(public line: number, message: string) {
    super(message)
  }
}

/** The records of `text`; a line break at the very end ends the last record, it makes none. */
export function parseCsv(text: string): Row[] {
  const rows: Row[] = []
  let fields: string[] = []
  let field = ''
  let line = 1
  let start = 1
  let quoted = false
  let closed = false // just after a closing quote: only a comma or a line break may follow
  const endRecord = () => {
    fields.push(field)
    rows.push({ line: start, fields })
    fields = []
    field = ''
    closed = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++
      else if (c === '"') (quoted = false), (closed = true)
      else {
        if (c === '\n') line++
        field += c
      }
    } else if (c === ',') {
      fields.push(field)
      field = ''
      closed = false
    } else if (c === '\n' || (c === '\r' && text[i + 1] === '\n')) {
      if (c === '\r') i++
      endRecord()
      start = ++line
    } else if (closed) throw new CsvError(start, 'text after a closing quote')
    else if (c === '"') {
      if (field !== '') throw new CsvError(start, 'a quote inside an unquoted field')
      quoted = true
    } else field += c
  }
  if (quoted) throw new CsvError(start, 'a quoted field is not closed')
  if (field !== '' || fields.length || closed) endRecord()
  return rows
}
