/**
 * The MCP server of the plugin, over stdin and stdout: it tells a client of the one tool, and hands its calls to the strategy of the
 * system it runs on. It ends as the client goes.
 */
import { appTool } from '@computer-use/tool'

import { lines } from './lines.ts'
import { mcp } from './mcp.ts'
import { strategyOf } from './strategies.ts'

/** The plugin's, put in as the bundle is built. */
declare const VERSION: string

const INSTRUCTIONS =
  'Works the apps of this computer as a person would, and asks the person in a small window of its own before what sends, pays or deletes.'

const known = strategyOf(process.platform)
const strategy = known?.begin()
const server = mcp(
  {
    tool: known === null ? null : appTool(known.system),
    call: (input, given) =>
      strategy?.call(input, given) ?? Promise.reject(new Error('no system to work')),
    version: VERSION,
    instructions:
      known === null
        ? `There is no tool here yet: this plugin does not work the apps of ${process.platform}.`
        : INSTRUCTIONS,
  },
  (line) => void process.stdout.write(`${line}\n`),
)

process.stdin.setEncoding('utf8')
process.stdin.on('data', lines(server.hears))
process.stdin.once('end', () => strategy?.ends())
// The client has gone without a word.
process.stdout.on('error', () => process.exit(0))
