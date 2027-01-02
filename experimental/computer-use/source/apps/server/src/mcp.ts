/**
 * The Model Context Protocol as this server speaks it: a JSON message a line, one tool, and nothing else of the protocol. It holds no
 * platform: what comes in is a line, what goes out is a line, and the tool is carried out elsewhere.
 */
import type { ToolInfo, ToolOutput } from '@computer-use/tool'
import { object, string } from '@computer-use/tool'

type Fields = Readonly<Record<string, unknown>>

/** What carries the tool out. `given`: the call is given up by whoever made it. */
export interface Serves {
  /** null, this computer has no strategy: there is no tool, and the server says why. */
  readonly tool: ToolInfo | null
  readonly call: (input: Fields, given: AbortSignal) => Promise<ToolOutput>
  readonly version: string
  /** What is said to an agent of the server as a whole. */
  readonly instructions: string
}

/** The protocol's own versions this server is good for: a client is answered in its own, or is told the newest. */
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const

const NO_METHOD = -32601
const BAD_PARAMS = -32602
const NO_JSON = -32700

class Fault extends Error {
  constructor(
    readonly code: number,
    words: string,
  ) {
    super(words)
  }
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** The tool's answer as the protocol has it: its words, then its pictures. */
const contentOf = ({ text, isError, images = [] }: ToolOutput) => ({
  content: [{ type: 'text', text }, ...images.map((one) => ({ type: 'image', ...one }))],
  isError,
})

const isId = (id: unknown): id is string | number =>
  typeof id === 'string' || typeof id === 'number'

export function mcp(
  serves: Serves,
  says: (line: string) => void,
): { hears: (line: string) => void } {
  const under = new Map<string | number, AbortController>()
  const say = (message: Fields): void => says(JSON.stringify({ jsonrpc: '2.0', ...message }))
  const called = async (id: string | number, params: Fields) => {
    const { tool } = serves
    if (tool === null || params['name'] !== tool.name)
      throw new Fault(BAD_PARAMS, `there is no tool called ${String(params['name'])}`)
    const given = new AbortController()
    under.set(id, given)
    try {
      return contentOf(await serves.call(object(params['arguments']) ?? {}, given.signal))
    } catch (error) {
      // The agent is to read why, and a client may keep an error of the protocol's to itself.
      return contentOf({ text: messageOf(error), isError: true })
    } finally {
      under.delete(id)
    }
  }
  const METHODS: Readonly<Record<string, (params: Fields, id: string | number) => unknown>> = {
    initialize: (params) => {
      const asked = string(params['protocolVersion'])
      return {
        protocolVersion: VERSIONS.find((one) => one === asked) ?? VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'computer-use', version: serves.version },
        instructions: serves.instructions,
      }
    },
    ping: () => ({}),
    'tools/list': () => ({ tools: serves.tool === null ? [] : [serves.tool] }),
    'tools/call': (params, id) => called(id, params),
  }
  const NOTICES: Readonly<Record<string, (params: Fields) => void>> = {
    'notifications/cancelled': ({ requestId }) => {
      if (isId(requestId)) under.get(requestId)?.abort()
    },
  }
  const answers = async (id: string | number, method: string, params: Fields) => {
    try {
      const does = Object.hasOwn(METHODS, method) ? METHODS[method] : undefined
      if (does === undefined) throw new Fault(NO_METHOD, `there is no method ${method}`)
      say({ id, result: await does(params, id) })
    } catch (error) {
      const code = error instanceof Fault ? error.code : -32603
      say({ id, error: { code, message: messageOf(error) } })
    }
  }
  return {
    hears: (line) => {
      if (line.trim() === '') return
      let message: Fields | null = null
      try {
        message = object(JSON.parse(line))
      } catch {
        return say({ id: null, error: { code: NO_JSON, message: 'the line is no JSON' } })
      }
      const method = string(message?.['method'])
      // An answer is of something that was asked, and this server asks its client nothing.
      if (message === null || method === null) return
      const params = object(message['params']) ?? {}
      const { id } = message as { id?: unknown }
      if (isId(id)) void answers(id, method, params)
      else if (Object.hasOwn(NOTICES, method)) NOTICES[method]?.(params)
    },
  }
}
