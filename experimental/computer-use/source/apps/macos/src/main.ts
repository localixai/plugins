/** The tool in the helper app's own JavaScript engine: one engine for each MCP server, which `host` joins to this Mac. */
import { giveGlobals } from './globals.ts'
import type { Host, Served } from './host.ts'
import { serve } from './served.ts'

declare global {
  var host: Host
  var served: Served
}

giveGlobals(globalThis.host)
globalThis.served = serve(globalThis.host)
