#!/usr/bin/env bun
/**
 * The `test-anything` command: `run` (personas explore a target and report bugs; their paths are
 * recorded as flows), `replay` (flows run with no model), `report` (the page again from a run),
 * `mcp` (the driver as an MCP server for any agent) and `personas`.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Target } from '@test-anything/contracts'
import { PERSONAS } from '@test-anything/core'

import type { Args } from './args.ts'
import { castOf, detectorChoice, mergeChoice } from './choices.ts'
import { colorScheme, numberFlag, parseArgs, parseTarget } from './args.ts'
import { serveMcp } from './mcp.ts'
import { formatResults, replay } from './replay.ts'
import { rerender } from './report.ts'
import { run } from './run.ts'
import { VERSION } from './version.ts'

const HELP = `test-anything: AI testers for any app, and the tests they leave behind

  test-anything run <url|twin:NAME:APP> [testers] [--parallel 3] [--model sonnet] [--budget 40]
                    [--viewport 1280x800] [--color-scheme dark|light|no-preference]
                    [detectors] [merge] [--no-phone-pass] [--out runs/<time>] [--tests tests]
  test-anything replay [flow.json… | --tests tests] [--base URL] [--update] [--screenshots]
                       [--timeout 5000] [--color-scheme …] [detectors]
  test-anything report <run folder> [merge]
  test-anything mcp [url|twin:NAME:APP] [--persona id] [--out dir] [detectors]

  testers    --personas a,b (presets: test-anything personas), --persona-file f.json
             ({"id", "brief", "title"?, "viewport"?} or a list), --brief "who and what to try"
  detectors  --detectors a,b|none (all by default), --stuck-ms 10000
  merge      --merge-words 0.5, --merge-same-page 0.33 (shares of title words in common)
  test-anything version
  test-anything personas
`

const write = (text: string): void => void process.stdout.write(`${text}\n`)
const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

function target(args: Args): Target {
  const json = args.flags.get('target-json')
  return json === undefined ? parseTarget(args.positional[0], args) : (JSON.parse(json) as Target)
}

function flows(args: Args): string[] {
  if (args.positional.length > 0) return [...args.positional]
  const dir = args.flags.get('tests') ?? 'tests'
  return readdirSync(dir)
    .filter((file) => file.endsWith('.flow.json'))
    .toSorted()
    .map((file) => join(dir, file))
}

const COMMANDS: Record<string, (args: Args) => Promise<number>> = {
  run: async (args) => {
    const page = await run({
      target: target(args),
      personas: castOf(args),
      parallel: numberFlag(args, 'parallel', 3),
      model: args.flags.get('model') ?? 'sonnet',
      budget: numberFlag(args, 'budget', 40),
      out: args.flags.get('out') ?? join('runs', stamp()),
      tests: args.flags.get('tests') ?? 'tests',
      timeoutMs: numberFlag(args, 'timeout-min', 20) * 60_000,
      phonePass: !args.flags.has('no-phone-pass'),
      detectors: detectorChoice(args),
      bars: mergeChoice(args),
    })
    write(`report: ${page}`)
    return 0
  },
  replay: async (args) => {
    const base = args.flags.get('base')
    const scheme = colorScheme(args)
    const results = await replay({
      files: flows(args),
      ...(base === undefined ? {} : { base }),
      ...(scheme === undefined ? {} : { colorScheme: scheme }),
      detectors: detectorChoice(args),
      update: args.flags.has('update'),
      screenshots: args.flags.has('screenshots'),
      out: args.flags.get('out') ?? join('runs', `replay-${stamp()}`),
      timeoutMs: numberFlag(args, 'timeout', 5000),
    })
    write(formatResults(results))
    return results.every((result) => result.passed) ? 0 : 1
  },
  report: async (args) => {
    write(`report: ${await rerender(args.positional[0] ?? '.', mergeChoice(args))}`)
    return 0
  },
  mcp: async (args) => {
    const named = args.positional.length > 0 || args.flags.has('target-json')
    await serveMcp({
      ...(named ? { target: target(args) } : {}),
      toTarget: (raw) => parseTarget(raw, args),
      persona: args.flags.get('persona') ?? 'agent',
      out: args.flags.get('out') ?? join('runs', `mcp-${stamp()}`),
      detectors: detectorChoice(args),
    })
    return -1
  },
  version: () => {
    write(VERSION)
    return Promise.resolve(0)
  },
  personas: () => {
    for (const persona of Object.values(PERSONAS))
      write(`${persona.id.padEnd(12)} ${persona.title}`)
    return Promise.resolve(0)
  },
}

const [given = 'help', ...rest] = process.argv.slice(2)
const name = given === '--version' || given === '-v' ? 'version' : given
const command = COMMANDS[name]
if (command === undefined) {
  write(HELP)
  process.exit(name === 'help' || name === '--help' ? 0 : 2)
}
try {
  const code = await command(parseArgs(rest))
  if (code >= 0) process.exit(code)
} catch (error) {
  process.stderr.write(
    `test-anything ${name}: ${error instanceof Error ? error.message : String(error)}\n`,
  )
  process.exit(1)
}
