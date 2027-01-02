/**
 * The line between the MCP server and the helper app: a message a line, in JSON, over a socket only this user can open. The server
 * says what an agent calls and what it gives up; the helper answers each call once. What comes from the other end is read here.
 */
import type { Decoder, ToolOutput } from '@computer-use/tool'
import { array, boolean, fields, literal, number, object, string, tagged } from '@computer-use/tool'

export type Input = Readonly<Record<string, unknown>>

export type FromServer =
  | { readonly kind: 'call'; readonly id: number; readonly input: Input }
  /** Nobody waits for that call any more. */
  | { readonly kind: 'cancel'; readonly id: number }

export type FromHelper = {
  readonly kind: 'done'
  readonly id: number
  readonly output: ToolOutput
}

const fromServer: Decoder<FromServer> = tagged<'kind', FromServer>('kind', {
  call: fields({ kind: literal('call'), id: number, input: object }),
  cancel: fields({ kind: literal('cancel'), id: number }),
})

const images = array(fields({ data: string, mimeType: string }))
const output: Decoder<ToolOutput> = (value) => {
  const read = fields({ text: string, isError: boolean })(value)
  const pictures = images(object(value)?.['images'])
  return read && { ...read, ...(pictures === null ? {} : { images: pictures }) }
}
const fromHelper: Decoder<FromHelper> = fields({ kind: literal('done'), id: number, output })

const parsed = (line: string): unknown => {
  try {
    return JSON.parse(line)
  } catch {
    return null
  }
}

/** A line of the other end's; null, it cannot be read. */
export const serverSaid = (line: string): FromServer | null => fromServer(parsed(line))
export const helperSaid = (line: string): FromHelper | null => fromHelper(parsed(line))
