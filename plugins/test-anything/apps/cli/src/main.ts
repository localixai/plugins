#!/usr/bin/env node
/**
 * The bundle the plugin runs: the MCP server over stdio, where the agent that loads the plugin is
 * the tester and every way of testing is a tool call (`mcp.ts`). With the word `matrix` it is the
 * device matrix from a terminal instead (`matrix/cli.ts`).
 */
import { matrixCommand } from './matrix/cli.ts'
import { serveMcp } from './mcp.ts'

try {
  const [command, ...rest] = process.argv.slice(2)
  if (command === 'matrix') await matrixCommand(rest)
  else await serveMcp()
} catch (error) {
  process.stderr.write(`test-anything: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}
