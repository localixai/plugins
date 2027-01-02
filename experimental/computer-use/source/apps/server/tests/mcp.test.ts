/** The protocol, a line in and a line out: the tool is listed and called, a call may be given up, and what is no message breaks nothing. */
import { expect, test } from 'bun:test'

import { lines } from '../src/lines.ts'
import { mcp } from '../src/mcp.ts'
import type { Serves } from '../src/mcp.ts'

const TOOL = { name: 'app', description: 'Apps.', inputSchema: { type: 'object' }, _meta: {} }

function server(more: Partial<Serves> = {}) {
  const said: Record<string, unknown>[] = []
  const { hears } = mcp(
    {
      tool: TOOL,
      call: async () => ({ text: 'done', isError: false }),
      version: '1.2.3',
      instructions: 'What it is.',
      ...more,
    },
    (line) => said.push(JSON.parse(line) as Record<string, unknown>),
  )
  const send = async (message: object) => {
    hears(JSON.stringify({ jsonrpc: '2.0', ...message }))
    await Bun.sleep(1)
  }
  return { said, hears, send }
}

const call = (id: number, name = 'app') => ({
  id,
  method: 'tools/call',
  params: { name, arguments: { program: '1' } },
})

test('a client is greeted in its own version, or told the newest', async () => {
  const { said, send } = server()
  for (const protocolVersion of ['2025-06-18', '1999-01-01'])
    await send({ id: 1, method: 'initialize', params: { protocolVersion } })
  await send({ method: 'notifications/initialized' })
  expect(said.map(({ result }) => (result as { protocolVersion: string }).protocolVersion)).toEqual(
    ['2025-06-18', '2025-11-25'],
  )
})

test('the one tool is listed, and none where there is no strategy', async () => {
  const [one, other] = [server(), server({ tool: null })]
  for (const at of [one, other]) await at.send({ id: 'a', method: 'tools/list' })
  expect(one.said).toEqual([{ jsonrpc: '2.0', id: 'a', result: { tools: [TOOL] } }])
  expect(other.said).toEqual([{ jsonrpc: '2.0', id: 'a', result: { tools: [] } }])
})

test('a call is answered with its words, then its pictures', async () => {
  const images = [{ data: 'AA==', mimeType: 'image/jpeg' }]
  const { said, send } = server({ call: async () => ({ text: 'seen', isError: false, images }) })
  await send(call(1))
  expect(said[0]?.['result']).toEqual({
    content: [
      { type: 'text', text: 'seen' },
      { type: 'image', data: 'AA==', mimeType: 'image/jpeg' },
    ],
    isError: false,
  })
})

test('a call that is given up is told so to whoever carries it out', async () => {
  let given: AbortSignal | undefined
  const { said, send } = server({
    call: (_input, signal) =>
      new Promise((done) => {
        given = signal
        signal.addEventListener('abort', () => done({ text: 'stopped', isError: true }))
      }),
  })
  await send(call(7))
  expect([given?.aborted, said]).toEqual([false, []])
  await send({ method: 'notifications/cancelled', params: { requestId: 7 } })
  expect([given?.aborted, said.length]).toEqual([true, 1])
})

test('a call that could not be carried out is the agent’s to read', async () => {
  const { said, send } = server({ call: () => Promise.reject(new Error('it did not start')) })
  await send(call(1))
  expect(said[0]?.['result']).toEqual({
    content: [{ type: 'text', text: 'it did not start' }],
    isError: true,
  })
})

test('what it does not know is an error of its own, and what is no message breaks nothing', async () => {
  const { said, hears, send } = server()
  await send({ id: 1, method: 'toString' })
  await send(call(2, 'other'))
  hears('not json')
  hears('[]')
  await send({ id: 3, method: 'ping' })
  const codes = said.map(({ error }) => (error as { code: number } | undefined)?.code)
  expect(codes).toEqual([-32601, -32602, -32700, undefined])
})

test('lines come whole however they were cut', () => {
  const heard: string[] = []
  const hears = lines((line) => heard.push(line))
  for (const part of ['a', 'b\nc', '', '\n\nd']) hears(part)
  expect(heard).toEqual(['ab', 'c', ''])
})
