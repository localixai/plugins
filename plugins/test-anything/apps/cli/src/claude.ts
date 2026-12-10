/**
 * One persona as a headless `claude -p` process: started in an empty temporary folder with user
 * settings left out (no plugins, hooks or project instructions load), no built-in tools, and only
 * this driver's MCP server, whose tools are allowed. Its stream is kept as `transcript.jsonl`; the
 * final `result` event gives the turns, time and cost.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { run as runProgram, writeText } from './sys.ts'

export interface ClaudeRun {
  readonly prompt: string
  readonly model: string
  readonly maxTurns: number
  /** The MCP server command, as `command` and `args`. */
  readonly server: { readonly command: string; readonly args: readonly string[] }
  readonly transcript: string
  readonly timeoutMs: number
}

export interface ClaudeResult {
  readonly turns: number
  readonly durationMs: number
  readonly costUsd: number
  readonly exitCode: number
  readonly error?: string
}

interface ResultEvent {
  readonly num_turns?: number
  readonly duration_ms?: number
  readonly total_cost_usd?: number
  readonly is_error?: boolean
  readonly subtype?: string
}

function lastResult(lines: readonly string[]): ResultEvent | undefined {
  for (const line of lines.toReversed()) {
    if (!line.includes('"type":"result"')) continue
    try {
      return JSON.parse(line) as ResultEvent
    } catch {
      return undefined
    }
  }
  return undefined
}

export async function runClaude(run: ClaudeRun): Promise<ClaudeResult> {
  const cwd = mkdtempSync(join(tmpdir(), 'test-anything-'))
  const config = join(cwd, 'mcp.json')
  await writeText(
    config,
    JSON.stringify({ mcpServers: { ta: { ...run.server, args: [...run.server.args] } } }),
  )
  const started = Date.now()
  const ran = await runProgram(
    [
      'claude',
      '-p',
      run.prompt,
      '--model',
      run.model,
      '--mcp-config',
      config,
      '--strict-mcp-config',
      '--setting-sources',
      'project',
      '--tools',
      '',
      '--allowedTools',
      'mcp__ta',
      '--max-turns',
      String(run.maxTurns),
      '--output-format',
      'stream-json',
      '--verbose',
      '--no-session-persistence',
    ],
    {
      cwd,
      timeoutMs: run.timeoutMs,
      env: { ...process.env, MCP_TIMEOUT: '180000', MCP_TOOL_TIMEOUT: '300000' },
    },
  )
  const { stdout: out, stderr: err, code: exitCode } = ran
  await writeText(run.transcript, out)
  rmSync(cwd, { recursive: true, force: true })
  const result = lastResult(out.split('\n'))
  const failed = exitCode !== 0 || result === undefined || result.is_error === true
  return {
    turns: result?.num_turns ?? 0,
    durationMs: result?.duration_ms ?? Date.now() - started,
    costUsd: result?.total_cost_usd ?? 0,
    exitCode,
    ...(failed ? { error: `${result?.subtype ?? 'no result'} ${err.slice(-400)}`.trim() } : {}),
  }
}
