/**
 * The MCP server as a client sees it: it answers initialize with the client's protocol version,
 * lists one tool per CLI command, and turns an unknown tool into an error, not a crash.
 */
import { expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const SERVER = join(import.meta.dir, '..', 'src', 'mcp.ts')

const session = async (requests: readonly object[]): Promise<Record<string, unknown>[]> => {
  const child = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'inherit'] })
  const answers: Record<string, unknown>[] = []
  const lines = createInterface({ input: child.stdout })
  const done = new Promise<void>((resolve) =>
    lines.on('line', (line) => {
      answers.push(JSON.parse(line) as Record<string, unknown>)
      if (answers.length === requests.length) resolve()
    }),
  )
  for (const request of requests) child.stdin.write(`${JSON.stringify(request)}\n`)
  await done
  child.kill()
  return answers
}

const field = (answer: Record<string, unknown> | undefined, key: string): unknown =>
  (answer ?? {})[key]

test('initialize, list the tools, and refuse an unknown one', async () => {
  const [init, list, unknown] = await session(
    [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope', arguments: {} } },
    ].filter((r) => 'id' in r),
  )
  expect((field(init, 'result') as { protocolVersion: string }).protocolVersion).toBe('2025-06-18')
  const tools = (field(list, 'result') as { tools: { name: string }[] }).tools.map((t) => t.name)
  expect(tools).toEqual(['inspect', 'check', 'record', 'edit', 'render', 'frames', 'plan'])
  expect((field(unknown, 'error') as { message: string }).message).toContain('no tool named nope')
})
