/**
 * The plugin's MCP server (stdio, one JSON-RPC message a line): each tool is one CLI command run
 * through the launcher, so the tools and the command are the same primitives. A tool answers with
 * what the command printed, and the end of what it said on standard error; a failed command is a
 * tool error the agent can read and act on.
 */
import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

import type { Tool } from './tools.ts'
import { TOOLS, word } from './tools.ts'

const LAUNCH = join(dirname(fileURLToPath(import.meta.url)), 'launch.js')
const VERSION = '0.1.0'
/**
 * The project the agent works in, when the client says (Claude Code does). Agent Plugins starts
 * the server in the plugin's own folder, so without it a relative path would land there: then
 * paths must be absolute.
 */
const project = process.env['CLAUDE_PROJECT_DIR'] || undefined

type Id = string | number | null
interface Message {
  readonly id?: Id
  readonly method?: string
  readonly params?: Record<string, unknown>
}

const send = (message: object): void => {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
}

/** A path from the agent: absolute, or relative to the project when the client names one. */
const pathOf = (value: unknown): string => {
  const text = word(value)
  if (isAbsolute(text)) return text
  if (project === undefined) throw new Error(`give an absolute path, not ${text}`)
  return resolve(project, text)
}

/** The end of what a command said, enough to see why it failed without the whole log. */
const tail = (text: string, lines = 40): string =>
  text.trimEnd().split('\n').slice(-lines).join('\n')

/** Commands running now, each its own process group: stopping the server stops them whole. */
const running = new Set<ChildProcess>()

const stopAll = (): void => {
  for (const child of running) {
    if (child.pid === undefined) continue
    try {
      if (process.platform === 'win32') child.kill()
      else process.kill(-child.pid, 'SIGTERM')
    } catch {
      // It ended on its own between the check and the signal.
    }
  }
  process.exit(0)
}

const runCli = (args: readonly string[]): Promise<{ code: number; out: string; err: string }> =>
  new Promise((done) => {
    const child = spawn(process.execPath, [LAUNCH, ...args], {
      cwd: project ?? process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    })
    running.add(child)
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString('utf8')))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString('utf8')))
    child.on('error', (error) => done({ code: 1, out, err: `${err}${error.message}` }))
    child.on('close', (code) => {
      running.delete(child)
      done({ code: code ?? 1, out, err })
    })
  })

/** An edit given inline is written beside the take as `edit.json`, so the take keeps its edit. */
const writeEdit = (take: string, edit: unknown): string => {
  const path = join(take, 'edit.json')
  mkdirSync(take, { recursive: true })
  writeFileSync(path, `${JSON.stringify(edit, null, 2)}\n`)
  return path
}

const call = async (tool: Tool, input: Record<string, unknown>) => {
  let args: string[]
  try {
    args = tool.args(input, { path: pathOf, writeEdit })
  } catch (error) {
    // A bad argument is the agent's to fix: a tool error it reads, not a protocol error.
    return { content: [{ type: 'text', text: (error as Error).message }], isError: true }
  }
  const { code, out, err } = await runCli(args)
  const said = err.trim() ? `\n\nstderr (end):\n${tail(err)}` : ''
  const text = `${out.trim() || `exit ${code}`}${said}`
  return { content: [{ type: 'text', text }], isError: code !== 0 }
}

const HANDLERS: Readonly<Record<string, (params: Record<string, unknown>) => Promise<unknown>>> = {
  initialize: (params) =>
    Promise.resolve({
      protocolVersion: params['protocolVersion'] ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'demo-anything', version: VERSION },
    }),
  ping: () => Promise.resolve({}),
  'tools/list': () =>
    Promise.resolve({
      tools: Object.entries(TOOLS).map(([name, tool]) => ({
        name,
        description: tool.description,
        inputSchema: tool.schema,
      })),
    }),
  'tools/call': (params) => {
    const name = word(params['name'])
    const tool = TOOLS[name]
    if (!tool) return Promise.reject(new Error(`no tool named ${name}`))
    return call(tool, (params['arguments'] ?? {}) as Record<string, unknown>)
  },
}

const answer = async (message: Message): Promise<void> => {
  const handler = message.method ? HANDLERS[message.method] : undefined
  if (message.id === undefined) return
  if (!handler) {
    send({ id: message.id, error: { code: -32601, message: `unknown method ${message.method}` } })
    return
  }
  try {
    send({ id: message.id, result: await handler(message.params ?? {}) })
  } catch (error) {
    send({ id: message.id, error: { code: -32602, message: (error as Error).message } })
  }
}

process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)
const lines = createInterface({ input: process.stdin })
lines.on('close', stopAll)
lines.on('line', (line) => {
  if (!line.trim()) return
  let message: Message
  try {
    message = JSON.parse(line) as Message
  } catch {
    send({ id: null, error: { code: -32700, message: 'not JSON' } })
    return
  }
  void answer(message)
})
