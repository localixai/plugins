// A CSV parser (RFC 4180 and the usual extras).
//
// parse(text, options) returns an array of rows, each an array of strings.
// - Fields are separated by `options.delimiter` (default ",").
// - Rows end at \n or \r\n; a final line ending adds no empty row.
// - A field in double quotes may hold the delimiter, line breaks, and "" for one quote.
// - `options.header: true` returns objects keyed by the first row instead.
// - `options.trim: true` trims spaces around unquoted fields.
// - An unterminated quote throws an Error whose message names the line it started on:
//   `unterminated quote on line 3`.

export function parse(text, options = {}) {
  throw new Error('not implemented')
}
