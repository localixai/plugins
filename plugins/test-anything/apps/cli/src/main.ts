#!/usr/bin/env node
/**
 * The bundle the plugin runs: the MCP server over stdio, nothing else. The agent that loads the
 * plugin is the tester; every way of testing is a tool call (`mcp.ts`).
 */
import { serveMcp } from './mcp.ts'

try {
  await serveMcp()
} catch (error) {
  process.stderr.write(`test-anything: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}
