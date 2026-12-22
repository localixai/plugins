/**
 * The MCP server with no target, as the plugin starts it: every tool asks for `open` first, the
 * first `open` names the app, and from then on the session drives it and records the steps.
 */
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

import type { Shop } from './support/shop.ts'
import { startShop } from './support/shop.ts'

const MAIN = join(import.meta.dir, '..', 'src', 'main.ts')
let shop: Shop
let dir: string

beforeAll(async () => {
  shop = await startShop()
  dir = mkdtempSync(join(tmpdir(), 'ta-mcp-'))
})

afterAll(() => {
  shop.stop()
  rmSync(dir, { recursive: true, force: true })
})

type Answer = { content: { type: string; text?: string }[]; isError?: boolean }
const said = (answer: Answer): string => answer.content.map((part) => part.text ?? '').join('\n')

test('with no target, open names the app and the session records it', async () => {
  const client = new Client({ name: 'test', version: '0' })
  await client.connect(
    new StdioClientTransport({
      command: 'bun',
      args: [MAIN],
      stderr: 'ignore',
    }),
  )
  const early = (await client.callTool({ name: 'snapshot', arguments: {} })) as Answer
  expect(early.isError).toBe(true)
  expect(said(early)).toContain('call open with the app')
  const wrong = (await client.callTool({
    name: 'open',
    arguments: { url: 'shop', out: dir },
  })) as Answer
  expect(said(wrong)).toContain('not an app to test')
  const opened = (await client.callTool({
    name: 'open',
    arguments: { url: shop.url, as: 'agent', out: dir },
  })) as Answer
  expect(said(opened)).toContain('Buggy Shop')
  const { tools } = await client.listTools()
  const names = tools.map((one) => one.name)
  for (const name of ['detect', 'findings', 'wait_for', 'replay', 'matrix', 'devices'])
    expect(names).toContain(name)
  const devices = (await client.callTool({ name: 'devices', arguments: {} })) as Answer
  expect(said(devices)).toContain('iphone-17: 402×874')
  expect(said(devices)).toContain('edge-windows: no endpoint given')
  const came = (await client.callTool({
    name: 'wait_for',
    arguments: { text: 'Buggy Shop', timeout_ms: 2000 },
  })) as Answer
  expect(said(came)).toContain('shown')
  const detected = (await client.callTool({
    name: 'detect',
    arguments: { detectors: ['unnamed-control'] },
  })) as Answer
  expect(said(detected)).toContain('[unnamed-control]')
  const found = (await client.callTool({ name: 'findings', arguments: {} })) as Answer
  expect(said(found)).toContain('Reported: none')
  await client.callTool({ name: 'finish', arguments: { summary: 'looked' } })
  await client.close()
  const flow = JSON.parse(readFileSync(join(dir, 'agent', 'flow.json'), 'utf8')) as {
    steps: unknown[]
  }
  expect(flow.steps).toHaveLength(1)
}, 60_000)
